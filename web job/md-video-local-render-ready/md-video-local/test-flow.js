const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { spawn } = require("node:child_process");
const { once } = require("node:events");
const assert = require("node:assert/strict");

const testPassword = "Test1" + randomUUID();

// Bản sao chỉ gồm mã nguồn và nội dung công khai. Không đọc thư mục data thật.
function startServer(directory) {
  for (const entry of ["server.js", "features.js", "media.js", "public", "site-seed"]) {
    fs.cpSync(path.join(__dirname, entry), path.join(directory, entry), { recursive: true });
  }

  return spawn(process.execPath, [path.join(directory, "server.js")], {
    cwd: directory,
    windowsHide: true,
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: "0",
      SITE_URL: "",
      ADMIN_USER: "admin",
      ADMIN_PASS: testPassword,
      COOKIE_SECURE: "0",
      NODE_PATH: path.join(__dirname, "node_modules"),
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
}

// Chờ máy chủ công bố cổng thực tế thay vì phụ thuộc tốc độ khởi động.
function waitForServer(server) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("Máy chủ thử nghiệm khởi động quá lâu")),
      15000,
    );
    let output = "";
    server.once("error", (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    server.once("exit", (code) => {
      clearTimeout(timeout);
      reject(new Error("Máy chủ dừng khi khởi động, mã " + code));
    });
    server.stdout.on("data", (chunk) => {
      output += chunk.toString();
      const match = output.match(/Website: http:\/\/localhost:(\d+)\r?\n/);
      if (match) {
        clearTimeout(timeout);
        resolve("http://127.0.0.1:" + match[1]);
      }
    });
  });
}

const createClient = (baseUrl) => {
  let cookie = "";
  let csrfToken = "";
  return async (url, payload, method, expectedStatus = 200) => {
    const defaultMethod = payload ? "POST" : "GET";
    const response = await fetch(baseUrl + url, {
      method: method || defaultMethod,
      headers: {
        "content-type": "application/json",
        cookie: cookie,
        "x-csrf": csrfToken,
      },
      body: payload && JSON.stringify(payload),
    });
    const result = await response.json();
    assert.equal(
      response.status,
      expectedStatus,
      url + " " + (result.error || response.status),
    );
    const setCookie = response.headers.get("set-cookie");
    if (setCookie) {
      cookie = setCookie.split(";")[0];
    }
    if (result.csrf) {
      csrfToken = result.csrf;
    }
    return result;
  };
};

async function signIn(admin, staff, customer) {
  await admin("/api/login", {
    username: "admin",
    password: testPassword,
  });
  await admin("/api/users", {
    u: "nhanvien",
    pw: testPassword,
    role: "staff",
  });
  await staff("/api/login", {
    username: "nhanvien",
    password: testPassword,
  });
  await customer("/api/register", {
    u: "khach",
    pw: testPassword,
    name: "Khách",
    phone: "0901234567",
  });
}

async function checkBranding(admin, staff) {
  const before = await admin("/api/branding");
  const seed = require("./site-seed/branding.json");
  assert.equal(before.siteName, seed.siteName);
  assert.equal(before.logo, "/media/" + seed.logo);
  assert.deepEqual(await admin("/api/products"), require("./site-seed/products.json"));
  assert.deepEqual(await admin("/api/hero-media"), require("./site-seed/hero-media.json"));

  const contact = { phone: "0901234567", floating: false };
  await staff("/api/branding", { siteName: "Test" }, "PUT", 403);
  await staff("/api/content", { contact }, "PUT", 403);
  await admin("/api/branding", { introSeconds: 9 }, "PUT", 400);
  await admin("/api/branding", { siteName: "  " }, "PUT", 400);
  assert.deepEqual(await admin("/api/branding"), before);

  await admin("/api/content", { contact }, "PUT");
  const content = await admin("/api/content");
  assert.equal(content.contact.phone, contact.phone);
  assert.equal(content.contact.floating, false);
  assert(!("coupons" in content));
}

async function checkMedia(admin) {
  const image = fs.readFileSync(path.join(__dirname, "public/assets/logo.webp"));
  const data = "data:image/webp;base64," + image.toString("base64");
  const invalid = data.replace("webp", "png");

  await admin("/api/products", { data: invalid }, "POST", 400);
  await admin("/api/hero-media", { data: invalid }, "POST", 400);
  await admin("/api/branding", { logoData: invalid }, "PUT", 400);
  const branding = await admin(
    "/api/branding",
    { logoData: data, siteName: "Studio test" },
    "PUT",
  );
  assert.equal(branding.siteName, "Studio test");
  assert.match(branding.logo, /^\/media\/brand-logo-.*\.webp$/);

  const product = await admin("/api/products", { data, title: "Ảnh thử", pkg: 1 });
  assert.equal(product.type, "image");
  assert.equal(product.pkg, 1);
  await admin("/api/products/" + product.id, null, "DELETE");

  const slide = await admin("/api/hero-media", { data });
  assert.equal(slide.type, "image");
  await admin("/api/hero-media/" + slide.id, null, "DELETE");
}

async function checkOrderFlow(admin, staff, customer) {
  const { code } = await customer("/api/leads", {
    rec: {
      name: "Khách",
      phone: "0901234567",
      service: "Dựng video",
    },
  });
  const id = (await admin("/api/hub")).orders[0].id;
  const orderUrl = "/api/hub/orders/" + id;
  await staff(
    orderUrl,
    {
      progress: 10,
    },
    "PUT",
    403,
  );
  await admin(
    orderUrl,
    {
      assignee: "nhanvien",
      price: 800000,
      due: "2099-01-01",
    },
    "PUT",
  );
  await admin(orderUrl + "/pay", {
    amount: 400000,
  });
  await staff(
    orderUrl + "/pay",
    {
      amount: 1,
    },
    "POST",
    403,
  );
  await customer(orderUrl + "/msg", {
    text: "Chào",
  });
  await customer(
    orderUrl + "/review",
    {
      stars: 5,
    },
    "POST",
    400,
  );
  await staff(
    orderUrl,
    {
      status: "done",
    },
    "PUT",
  );
  await customer(orderUrl + "/review", {
    stars: 5,
  });
  const order = (await customer("/api/hub")).orders[0];
  assert(order.progress === 100 && order.review && !("adminNote" in order));
  assert(!("price" in (await staff("/api/hub")).orders[0]));
  await customer("/api/track", {
    code,
    phone: "0901234567",
  });
  await customer("/api/hub/tickets", {
    subject: "Hỏi",
    text: "Nội dung",
  });

  return code;
}

async function checkRestore(admin, code) {
  const file = await admin("/api/hub/backup", {
    pw: testPassword,
  });
  await admin("/api/hub/restore", {
    pw: testPassword,
    file,
  });
  await admin("/api/hub", null, "GET", 401);
  await admin("/api/login", {
    username: "admin",
    password: testPassword,
  });
  assert.equal((await admin("/api/hub")).orders[0].code, code);
}

async function runTests() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "md-test-"));
  let server;
  try {
    server = startServer(directory);
    const baseUrl = await waitForServer(server);
    const admin = createClient(baseUrl);
    const staff = createClient(baseUrl);
    const customer = createClient(baseUrl);
    await signIn(admin, staff, customer);
    await checkBranding(admin, staff);
    await checkMedia(admin);
    const code = await checkOrderFlow(admin, staff, customer);
    await checkRestore(admin, code);
    console.log("✔ Toàn bộ quy trình đạt");
  } finally {
    if (server?.pid && server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, "exit");
      server.kill();
      await stopped;
    }
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}

runTests().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
