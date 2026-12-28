const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { parseMedia, saveLeadAttachments } = require("./media");
const registerHubRoutes = require("./features");

function loadEnvironment() {
  let source;
  try {
    source = fs.readFileSync(path.join(__dirname, ".env"), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      return;
    }
    throw error;
  }
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (match && !(match[1] in process.env)) {
      process.env[match[1]] = match[2];
    }
  }
}
loadEnvironment();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const SECURE_COOKIES = process.env.COOKIE_SECURE === "1";
const SITE_URL = process.env.SITE_URL || "http://localhost:" + PORT;
const DATA_DIRECTORY = path.join(__dirname, "data");
const UPLOAD_DIRECTORY = path.join(DATA_DIRECTORY, "uploads");
fs.mkdirSync(UPLOAD_DIRECTORY, {
  recursive: true,
});

const dataPath = (filename) => path.join(DATA_DIRECTORY, filename);

function readJson(filename, fallback) {
  try {
    return JSON.parse(fs.readFileSync(dataPath(filename), "utf8"));
  } catch (error) {
    /* Chỉ tạo dữ liệu mặc định khi tệp chưa tồn tại. Tệp hỏng phải được giữ lại để phục hồi. */
    if (error.code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

function writeJson(filename, value) {
  const temporaryPath = dataPath(filename) + ".tmp";
  fs.writeFileSync(temporaryPath, JSON.stringify(value, null, 1));
  fs.renameSync(temporaryPath, dataPath(filename));
}

// Chỉ khởi tạo nội dung công khai còn thiếu, giữ lại các chỉnh sửa từ trang quản trị.
function seedPublicContent() {
  const seed = path.join(__dirname, "site-seed");
  for (const name of ["branding.json", "hero-media.json", "products.json", "content.json"]) {
    const source = path.join(seed, name);
    if (fs.existsSync(dataPath(name)) || !fs.existsSync(source)) {
      continue;
    }
    const value = JSON.parse(fs.readFileSync(source, "utf8"));
    let files = [];
    if (name === "branding.json") {
      files = [value.logo, value.intro];
    } else if (Array.isArray(value)) {
      files = value.map((item) => item.file);
    }
    for (const file of files.filter(Boolean)) {
      if (!/^[\w-]+\.(jpg|png|webp|mp4|webm|mov)$/.test(file)) {
        throw Error("Invalid seed media name");
      }
      const dest = path.join(UPLOAD_DIRECTORY, file);
      if (!fs.existsSync(dest)) {
        fs.copyFileSync(path.join(seed, file), dest);
      }
    }
    writeJson(name, value);
  }
}
seedPublicContent();

const writeAudit = (type, details) =>
  fs.appendFileSync(
    dataPath("audit.log"),
    JSON.stringify({
      t: Date.now(),
      type,
      ...details,
    }) + "\n",
  );

// ---- users (scrypt + salt riêng, vai trò admin/staff)
const hashPassword = (password, salt) => crypto.scryptSync(String(password), salt, 32);

function createAccount(username, password, role, requirePasswordChange) {
  const salt = crypto.randomBytes(16);
  return {
    u: username,
    s: salt.toString("hex"),
    h: hashPassword(password, salt).toString("hex"),
    role,
    must: Boolean(requirePasswordChange),
  };
}
let users = readJson("users.json", undefined);
if (
  users !== undefined &&
  (!Array.isArray(users) ||
    !users.every(
      (account) =>
        account &&
        typeof account.u === "string" &&
        typeof account.h === "string" &&
        typeof account.s === "string",
    ))
) {
  throw new Error("Dữ liệu tài khoản không hợp lệ");
}
if (users === undefined) {
  const password = process.env.ADMIN_PASS || crypto.randomBytes(16).toString("base64url");
  users = [createAccount(process.env.ADMIN_USER || "admin", password, "admin", true)];
  writeJson("users.json", users);
  if (!process.env.ADMIN_PASS) {
    /* Cấp mật khẩu tạm một lần cho bản cài chưa cấu hình ADMIN_PASS. */
    console.log(
      "Tài khoản admin: " +
        users[0].u +
        " / " +
        password +
        "  (hãy đổi ngay sau khi đăng nhập)",
    );
  }
}

function verifyCredentials(username, password) {
  const account = users.find((user) => user.u === username);
  const salt = Buffer.from(account ? account.s : "00".repeat(16), "hex");
  const digest = hashPassword(password, salt);
  if (!account) {
    return null;
  }
  const storedHash = Buffer.from(account.h, "hex");
  if (storedHash.length !== digest.length) {
    return null;
  }
  return crypto.timingSafeEqual(digest, storedHash) ? account : null;
}

// ---- phiên, giới hạn, CSRF
const hashSessionToken = (token) =>
  crypto.createHash("sha256").update(String(token)).digest("hex");
class Sessions extends Map {
  get(token) {
    return super.get(hashSessionToken(token));
  }
  set(token, session) {
    super.set(hashSessionToken(token), {
      ...session,
      seen: Date.now(),
    });
    this.save();
    return this;
  }
  delete(token) {
    const deleted = super.delete(hashSessionToken(token));
    if (deleted) {
      this.save();
    }
    return deleted;
  }
  save() {
    writeJson("sessions.json", [...this]);
  }
  revoke(username) {
    [...this].forEach(([k, v]) => (!username || v.u === username) && super.delete(k));
    this.save();
  }
}
const sessions = new Sessions();
const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000;
readJson("sessions.json", []).forEach(([k, v]) => Map.prototype.set.call(sessions, k, v));
const loginAttempts = new Map();
const leadAttempts = new Map();
const trackingAttempts = new Map();

const parseCookies = (request) =>
  Object.fromEntries(
    (request.headers.cookie || "")
      .split(";")
      .map((c) => c.trim().split("="))
      .filter((c) => c[0]),
  );

const getSession = (request) => {
  const token = parseCookies(request).sid;
  const session = sessions.get(token);
  if (session && session.exp > Date.now() && Date.now() - session.seen < IDLE_TIMEOUT_MS) {
    // Các lần tự tải lại bảng đơn hàng không được kéo dài phiên nhàn rỗi.
    if (!request.path.startsWith("/api/hub") || request.method !== "GET") {
      session.seen = Date.now();
    }
    return session;
  }
  sessions.delete(token);
  return null;
};

const exceedsLimit = (attempts, key, max, windowMs) => {
  const now = Date.now();
  const recent = (attempts.get(key) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  attempts.set(key, recent);
  return recent.length > max;
};

const requireRole =
  (...roles) =>
  (request, response, next) => {
    const session = getSession(request);
    if (!session) {
      return response.status(401).json({
        error: "Chưa đăng nhập",
      });
    }
    if (roles.length && !roles.includes(session.role)) {
      return response.status(403).json({
        error: "Không đủ quyền",
      });
    }
    if (request.method !== "GET" && request.get("x-csrf") !== session.csrf) {
      return response.status(403).json({
        error: "CSRF không hợp lệ",
      });
    }
    request.user = session;
    next();
  };
// ---- phân quyền nhân viên (admin luôn có toàn quyền)
const ALL_PERMISSIONS = [
  "orders_edit",
  "orders_delete",
  "export",
  "content",
  "media",
  "branding",
];

function permissionsFor(username) {
  const account = users.find((user) => user.u === username);
  if (!account || account.role === "user") {
    return [];
  }
  if (account.role === "admin") {
    return ALL_PERMISSIONS;
  }
  return Array.isArray(account.perms) ? account.perms : ["orders_edit"];
}

const requirePermission = (permission) => [
  requireRole("admin", "staff"),
  (request, response, next) =>
    permissionsFor(request.user.u).includes(permission)
      ? next()
      : response.status(403).json({
          error: "Tài khoản chưa được cấp quyền này",
        }),
];
const app = express();

app.disable("x-powered-by");

app.set("trust proxy", process.env.TRUST_PROXY === "1");

app.use(
  express.json({
    limit: "60mb",
  }),
);

app.use((request, response, next) => {
  response.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
    "Content-Security-Policy":
      "default-src 'self'; img-src 'self' data: blob: https:; media-src 'self' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; frame-src https://www.youtube.com",
  });
  if (SECURE_COOKIES) {
    response.set("Strict-Transport-Security", "max-age=31536000");
  }
  const origin = request.get("origin");
  if (request.method !== "GET" && origin) {
    let originHost;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = null;
    }
    if (!originHost || originHost !== request.get("host")) {
      return response.status(403).json({
        error: "Origin không hợp lệ",
      });
    }
  }
  next();
});

function createSession(account, response) {
  const token = crypto.randomBytes(32).toString("hex");
  const session = {
    u: account.u,
    role: account.role,
    csrf: crypto.randomBytes(16).toString("hex"),
    exp: Date.now() + 8 * 3600000,
  };
  sessions.set(token, session);
  response.set(
    "Set-Cookie",
    "sid=" +
      token +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800" +
      (SECURE_COOKIES ? "; Secure" : ""),
  );
  return session;
}

app.post("/api/login", (request, response) => {
  if (exceedsLimit(loginAttempts, request.ip, 5, 6e5)) {
    return response.status(429).json({
      error: "Sai quá nhiều lần, thử lại sau 10 phút",
    });
  }
  const { username = "", password = "" } = request.body || {};
  const account = verifyCredentials(String(username), String(password));
  if (!account) {
    writeAudit("login_fail", {
      ip: request.ip,
      u: String(username).slice(0, 40),
    });
    return response.status(401).json({
      error: "Sai tên đăng nhập hoặc mật khẩu",
    });
  }
  loginAttempts.delete(request.ip);
  const session = createSession(account, response);
  writeAudit("login", {
    u: account.u,
    ip: request.ip,
  });
  response.json({
    ok: true,
    csrf: session.csrf,
    role: account.role,
    must: account.must,
  });
});

app.post("/api/logout", (request, response) => {
  sessions.delete(parseCookies(request).sid);
  response.set("Set-Cookie", "sid=; Max-Age=0; Path=/");
  response.json({
    ok: true,
  });
});

app.get("/api/me", (request, response) => {
  const session = getSession(request);
  const account = session && users.find((value) => value.u === session.u);
  if (!session || !account) {
    return response.json({
      admin: false,
      logged: false,
    });
  }
  response.json({
    perms: permissionsFor(account.u),
    logged: true,
    admin: account.role !== "user",
    u: account.u,
    role: account.role,
    csrf: session.csrf,
    name: account.name || "",
    phone: account.phone || "",
    email: account.email || "",
    must: !!account.must,
  });
});
const registrationAttempts = new Map();

app.post("/api/register", (request, response) => {
  if (exceedsLimit(registrationAttempts, request.ip, 5, 36e5)) {
    return response.status(429).json({
      error: "Đăng ký quá nhiều lần, thử lại sau",
    });
  }
  const body = request.body || {};
  const username = limitText(body.u, 30).trim();
  const password = String(body.pw || "");
  const name = limitText(body.name, 100).trim();
  const phone = limitText(body.phone, 30).trim();
  const email = limitText(body.email, 120).trim();
  if (!/^[\w.-]{3,30}$/.test(username)) {
    return response.status(400).json({
      error: "Tên đăng nhập 3–30 ký tự (chữ, số, . _ -)",
    });
  }
  if (users.some((x) => x.u.toLowerCase() === username.toLowerCase())) {
    return response.status(400).json({
      error: "Tên đăng nhập đã tồn tại",
    });
  }
  if (password.length < 10 || !/\d/.test(password) || !/[a-zA-Z]/.test(password)) {
    return response.status(400).json({
      error: "Mật khẩu tối thiểu 10 ký tự, gồm chữ và số",
    });
  }
  if (!name) {
    return response.status(400).json({
      error: "Vui lòng nhập họ tên",
    });
  }
  if (phone && (phone.replace(/\D/g, "").length < 9 || !/^[\d\s+().-]+$/.test(phone))) {
    return response.status(400).json({
      error: "Số điện thoại không hợp lệ",
    });
  }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return response.status(400).json({
      error: "Email không hợp lệ",
    });
  }
  const account = Object.assign(createAccount(username, password, "user", false), {
    name,
    phone,
    email,
    created: Date.now(),
  });
  users.push(account);
  writeJson("users.json", users);
  writeAudit("register", {
    u: username,
    ip: request.ip,
  });
  const session = createSession(account, response);
  response.json({
    ok: true,
    csrf: session.csrf,
    role: "user",
  });
});

app.get("/api/my-leads", requireRole(), (request, response) =>
  response.json(
    readJson("leads.json", [])
      .filter((lead) => lead.owner === request.user.u)
      .map((lead) => ({
        code: lead.code,
        pkg: lead.pkg,
        service: lead.service,
        status: lead.status,
        createdAt: lead.createdAt,
        history: lead.history.map((h) => ({
          t: h.t,
          a: h.a,
        })),
      })),
  ),
);

app.post("/api/password", requireRole(), (request, response) => {
  const { old = "", pw: password = "" } = request.body || {};
  const account = users.find((value) => value.u === request.user.u);
  if (!verifyCredentials(account.u, String(old))) {
    return response.status(401).json({
      error: "Mật khẩu cũ sai",
    });
  }
  if (
    String(password).length < 10 ||
    !/\d/.test(password) ||
    !/[a-zA-Z]/.test(password) ||
    password === old
  ) {
    return response.status(400).json({
      error: "Mật khẩu mới tối thiểu 10 ký tự, gồm chữ và số",
    });
  }
  Object.assign(account, createAccount(account.u, password, account.role, false));
  writeJson("users.json", users);
  writeAudit("password", {
    u: account.u,
  });
  sessions.revoke(account.u);
  response.json({
    ok: true,
  });
});

app.get("/api/users", requireRole("admin"), (request, response) =>
  response.json(
    users.map(({ u: username, role, name, phone, email, created, must }) => ({
      u: username,
      role,
      name,
      phone,
      email,
      created,
      must: !!must,
      perms: permissionsFor(username),
    })),
  ),
);

app.patch("/api/users/:u", requireRole("admin"), (request, response) => {
  const account = users.find((value) => value.u === request.params.u);
  const body = request.body || {};

  const invalidInput = (m) =>
    response.status(400).json({
      error: m,
    });
  if (!account) {
    return response.status(404).json({
      error: "Không tìm thấy tài khoản",
    });
  }
  const role = "role" in body ? body.role : account.role;
  if (role !== account.role) {
    if (account.role === "user" || !["admin", "staff"].includes(role)) {
      return invalidInput("Vai trò không hợp lệ");
    }
    if (account.u === request.user.u) {
      return invalidInput("Không thể tự đổi vai trò của mình");
    }
    if (
      account.role === "admin" &&
      users.filter((value) => value.role === "admin").length < 2
    ) {
      return invalidInput("Phải còn ít nhất 1 admin");
    }
  }
  if (
    "perms" in body &&
    !(Array.isArray(body.perms) && body.perms.every((p) => ALL_PERMISSIONS.includes(p)))
  ) {
    return invalidInput("Quyền không hợp lệ");
  }
  const email =
    "email" in body
      ? String(body.email || "")
          .trim()
          .slice(0, 120)
      : account.email;
  const phone =
    "phone" in body
      ? String(body.phone || "")
          .trim()
          .slice(0, 30)
      : account.phone;
  if (email && email !== account.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return invalidInput("Email không hợp lệ");
  }
  if (phone && phone !== account.phone && !/^[\d\s+().-]{9,}$/.test(phone)) {
    return invalidInput("Số điện thoại không hợp lệ");
  }
  const changed = role !== account.role;
  if ("name" in body) {
    account.name = String(body.name || "")
      .trim()
      .slice(0, 100);
  }
  account.email = email;
  account.phone = phone;
  account.role = role;
  if ("perms" in body && role === "staff") {
    account.perms = [...new Set(body.perms)];
  }
  writeJson("users.json", users);
  if (changed) {
    sessions.revoke(account.u);
  }
  writeAudit("user_update", {
    by: request.user.u,
    u: account.u,
    role,
    perms: account.perms,
  });
  response.json({
    ok: true,
  });
});

app.delete("/api/users/:u", requireRole("admin"), (request, response) => {
  const account = users.find((value) => value.u === request.params.u);
  if (!account) {
    return response.status(404).json({
      error: "Không tìm thấy tài khoản",
    });
  }
  if (account.u === request.user.u) {
    return response.status(400).json({
      error: "Không thể tự xóa tài khoản đang dùng",
    });
  }
  if (
    account.role === "admin" &&
    users.filter((value) => value.role === "admin").length < 2
  ) {
    return response.status(400).json({
      error: "Phải còn ít nhất 1 admin",
    });
  }
  users = users.filter((value) => value !== account);
  writeJson("users.json", users);
  sessions.revoke(account.u);
  writeAudit("user_delete", {
    by: request.user.u,
    u: account.u,
  });
  response.json({
    ok: true,
  });
});

app.post("/api/users/:u/reset", requireRole("admin"), (request, response) => {
  const account = users.find((value) => value.u === request.params.u);
  const password = String((request.body || {}).pw || "");
  if (!account) {
    return response.status(404).json({
      error: "Không tìm thấy tài khoản",
    });
  }
  if (password.length < 10 || !/\d/.test(password) || !/[a-zA-Z]/.test(password)) {
    return response.status(400).json({
      error: "Mật khẩu tối thiểu 10 ký tự, gồm chữ và số",
    });
  }
  Object.assign(
    account,
    createAccount(account.u, password, account.role, account.role !== "user"),
  );
  writeJson("users.json", users);
  sessions.revoke(account.u);
  writeAudit("user_reset", {
    by: request.user.u,
    u: account.u,
  });
  response.json({
    ok: true,
  });
});

app.post("/api/users", requireRole("admin"), (request, response) => {
  const { u: username = "", pw: password = "", role = "staff" } = request.body || {};
  if (
    !/^[\w.-]{3,30}$/.test(username) ||
    users.some((account) => account.u === username) ||
    password.length < 10 ||
    !["admin", "staff"].includes(role)
  ) {
    return response.status(400).json({
      error: "Dữ liệu không hợp lệ hoặc tên đã tồn tại",
    });
  }
  users.push(
    Object.assign(createAccount(username, password, role, true), {
      created: Date.now(),
    }),
  );
  writeJson("users.json", users);
  writeAudit("user_add", {
    by: request.user.u,
    u: username,
    role,
  });
  response.json({
    ok: true,
  });
});
// ---- nội dung (bảng giá, portfolio, FAQ, chính sách) quản lý từ admin
const DEFAULT_CONTENT = {
  contact: {
    facebook: "",
    messenger: "",
    zalo: "",
    phone: "",
    floating: true,
  },
  promo: "",
  pricing: [
    {
      name: "Basic",
      price: "Từ 300.000đ",
      items: ["Cắt ghép cơ bản", "Nhạc nền", "1 lần chỉnh sửa"],
    },
    {
      name: "Standard",
      price: "Từ 800.000đ",
      items: ["Hiệu ứng, phụ đề", "Chỉnh màu", "2 lần chỉnh sửa"],
    },
    {
      name: "Premium",
      price: "Liên hệ",
      items: ["Motion graphics", "Kịch bản + dựng", "3 lần chỉnh sửa"],
    },
  ],
  portfolio: [],
  faq: [
    {
      q: "Bao lâu hoàn thành?",
      a: "Thường 2–5 ngày tùy độ phức tạp.",
    },
  ],
  policy: {
    revision: "Mỗi gói có số lần chỉnh sửa riêng; chỉnh sửa thêm tính phí.",
    payment:
      "Đặt cọc 50%, thanh toán phần còn lại khi bàn giao. Hoàn cọc nếu chưa bắt đầu dựng.",
  },
  coupons: [],
};

const cleanLink = (input, base, hosts) => {
  input = String(input || "")
    .trim()
    .slice(0, 300);
  if (!input) {
    return "";
  }
  if (/^https?:\/\//i.test(input)) {
    try {
      const u = new URL(input);
      return /^https?:$/.test(u.protocol) ? u.href : "";
    } catch {
      return "";
    }
  }
  if (hosts.test(input)) {
    return "https://" + input.replace(/^\/+/, "");
  }
  return /^[\w.\-]{2,100}$/.test(input) ? base + input : "";
};

const cleanContact = (contact) => {
  contact = contact && typeof contact === "object" ? contact : {};
  const zaloNumber = String(contact.zalo || "")
    .trim()
    .replace(/[\s.\-]/g, "");
  return {
    facebook: cleanLink(
      contact.facebook,
      "https://facebook.com/",
      /^(www\.|m\.)?(facebook|fb)\.com\//i,
    ),
    messenger: cleanLink(contact.messenger, "https://m.me/", /^(m\.me|messenger\.com)\//i),
    zalo: /^\+?\d{8,15}$/.test(zaloNumber)
      ? "https://zalo.me/" + zaloNumber.replace("+", "")
      : cleanLink(contact.zalo, "https://zalo.me/", /^zalo\.me\//i),
    phone: String(contact.phone || "")
      .replace(/[^\d+]/g, "")
      .slice(0, 20),
    floating: contact.floating !== false,
  };
};

const getContent = () => ({
  ...DEFAULT_CONTENT,
  ...readJson("content.json", {}),
});

app.get("/api/content", (request, response) => {
  const siteContent = getContent();
  response.json({
    ...siteContent,
    coupons: undefined,
  });
});

app.put("/api/content", requirePermission("content"), (request, response) => {
  const body = request.body || {};
  if (typeof body !== "object" || JSON.stringify(body).length > 2e5) {
    return response.status(400).json({
      error: "Dữ liệu quá lớn",
    });
  }
  const siteContent = {
    ...getContent(),
  };
  ["contact", "promo", "pricing", "portfolio", "faq", "policy", "coupons"].forEach((k) => {
    if (k in body) {
      siteContent[k] = k === "contact" ? cleanContact(body[k]) : body[k];
    }
  });
  writeJson("content.json", siteContent);
  writeAudit("content", {
    by: request.user.u,
  });
  response.json({
    ok: true,
  });
});

// ---- sản phẩm / media công khai trên trang chủ
function removeUpload(filename) {
  if (!filename) {
    return;
  }
  try {
    fs.unlinkSync(path.join(UPLOAD_DIRECTORY, path.basename(filename)));
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn("Không thể xóa tệp media", error.code);
    }
  }
}

const parsePackageIndex = (value) => {
  const index = Number(value);
  return value !== null && value !== "" && value !== undefined && [0, 1, 2].includes(index)
    ? index
    : null;
};

const disableCache = (request, response, next) => {
  response.set("Cache-Control", "no-store");
  next();
};

app.get("/api/products", disableCache, (request, response) =>
  response.json(readJson("products.json", [])),
);

app.post("/api/products", requirePermission("media"), (request, response) => {
  const body = request.body || {};
  const media = parseMedia(body.data);
  if (media.error) {
    return response.status(400).json({
      error: media.error,
    });
  }
  const { buf, video, ext } = media;
  const id = Date.now().toString(36) + crypto.randomBytes(4).toString("hex");
  const file = id + "." + ext;
  fs.writeFileSync(path.join(UPLOAD_DIRECTORY, file), buf);
  const products = readJson("products.json", []);
  const item = {
    id,
    title: limitText(body.title, 120).trim() || "Sản phẩm mới",
    description: limitText(body.description, 500),
    pkg: parsePackageIndex(body.pkg),
    type: video ? "video" : "image",
    file,
    createdAt: Date.now(),
  };
  products.unshift(item);
  writeJson("products.json", products);
  writeAudit("product_add", {
    by: request.user.u,
    id,
  });
  response.json(item);
});

app.put("/api/products/:id", requirePermission("media"), (request, response) => {
  const products = readJson("products.json", []);
  const product = products.find((value) => value.id === request.params.id);
  if (!product) {
    return response.status(404).json({
      error: "Không tìm thấy sản phẩm",
    });
  }
  const body = request.body || {};
  let previousFile;
  if (body.data) {
    const replacement = parseMedia(body.data);
    if (replacement.error) {
      return response.status(400).json({
        error: replacement.error,
      });
    }
    const newFilename = product.id + "_" + Date.now().toString(36) + "." + replacement.ext;
    fs.writeFileSync(path.join(UPLOAD_DIRECTORY, newFilename), replacement.buf);
    previousFile = product.file;
    product.file = newFilename;
    product.type = replacement.video ? "video" : "image";
  }
  if ("title" in body) {
    product.title = limitText(body.title, 120).trim() || product.title;
  }
  if ("description" in body) {
    product.description = limitText(body.description, 500);
  }
  if ("pkg" in body) {
    product.pkg = parsePackageIndex(body.pkg);
  }
  writeJson("products.json", products);
  removeUpload(previousFile);
  writeAudit("product_update", {
    by: request.user.u,
    id: product.id,
  });
  response.json(product);
});

app.delete("/api/products/:id", requirePermission("media"), (request, response) => {
  const products = readJson("products.json", []);
  const item = products.find((product) => product.id === request.params.id);
  if (!item) {
    return response.status(404).json({
      error: "Không tìm thấy sản phẩm",
    });
  }
  writeJson(
    "products.json",
    products.filter((product) => product.id !== item.id),
  );
  removeUpload(item.file);
  writeAudit("product_delete", {
    by: request.user.u,
    id: item.id,
  });
  response.json({
    ok: true,
  });
});

app.get("/media/:f", (request, response) => {
  const filename = path.basename(request.params.f);
  if (!/^[\w-]+\.(jpg|png|webp|mp4|webm|mov)$/.test(filename)) {
    return response.sendStatus(400);
  }
  const filePath = path.join(UPLOAD_DIRECTORY, filename);
  if (!fs.existsSync(filePath)) {
    return response.sendStatus(404);
  }
  response.set("Cache-Control", "public, max-age=86400");
  response.sendFile(filePath);
});

// ---- thương hiệu: logo website + logo intro (chạy vài giây khi vào trang chủ)
const DEFAULT_BRANDING = {
  logo: "",
  intro: "",
  introType: "video",
  introEnabled: true,
  introOnce: false,
  introSeconds: 3,
  siteName: "Hoaky STUDIO",
  v: 0,
};

const getBranding = () => ({
  ...DEFAULT_BRANDING,
  ...readJson("branding.json", {}),
});

const serializeBranding = (settings) => {
  const mediaUrl = (f) => "/media/" + encodeURIComponent(f);
  const introType = settings.introType === "image" ? "image" : "video";
  return {
    logo: settings.logo ? mediaUrl(settings.logo) : "/assets/logo.webp",
    intro: settings.intro
      ? {
          type: introType,
          src: mediaUrl(settings.intro),
        }
      : {
          type: "video",
          src: "/assets/logo-intro.mp4",
        },
    introEnabled: settings.introEnabled !== false,
    introOnce: settings.introOnce === true,
    siteName: String(settings.siteName || "").trim() || "Hoaky STUDIO",
    introSeconds: Math.max(1, Math.min(8, Number(settings.introSeconds) || 3)),
    custom: {
      logo: !!settings.logo,
      intro: !!settings.intro,
    },
    v: settings.v || 0,
  };
};

const prepareBrandMedia = (data, kind) => {
  const media = parseMedia(data);
  if (media.error) {
    return media;
  }
  const sizeMb = media.buf.length / 1048576;
  if (kind === "logo") {
    if (media.video) {
      return {
        error: "Logo website chỉ nhận ảnh JPG, PNG hoặc WebP",
      };
    }
    if (sizeMb > 3) {
      return {
        error: "Logo website tối đa 3 MB",
      };
    }
  } else {
    if (media.video && !["mp4", "webm"].includes(media.ext)) {
      return {
        error: "Video intro chỉ nhận MP4 hoặc WebM",
      };
    }
    if (sizeMb > (media.video ? 15 : 5)) {
      return {
        error: media.video ? "Video intro tối đa 15 MB" : "Ảnh intro tối đa 5 MB",
      };
    }
  }
  return {
    ...media,
    commit() {
      const file =
        "brand-" +
        kind +
        "-" +
        Date.now().toString(36) +
        crypto.randomBytes(2).toString("hex") +
        "." +
        media.ext;
      fs.writeFileSync(path.join(UPLOAD_DIRECTORY, file), media.buf);
      return {
        file,
        type: media.video ? "video" : "image",
      };
    },
  };
};

app.get("/api/branding", disableCache, (request, response) =>
  response.json(serializeBranding(getBranding())),
);

function prepareBrandUpdate(body, current) {
  const updated = { ...current };
  let logo = null;
  let intro = null;
  if (body.logoData) {
    logo = prepareBrandMedia(body.logoData, "logo");
    if (logo.error) {
      return {
        error: logo.error,
      };
    }
  }
  if (body.introData) {
    intro = prepareBrandMedia(body.introData, "intro");
    if (intro.error) {
      return {
        error: intro.error,
      };
    }
  }
  if ("introEnabled" in body) {
    if (typeof body.introEnabled !== "boolean") {
      return {
        error: "Giá trị bật/tắt intro không hợp lệ",
      };
    }
    updated.introEnabled = body.introEnabled;
  }
  if ("introOnce" in body) {
    if (typeof body.introOnce !== "boolean") {
      return {
        error: "Giá trị chế độ phát intro không hợp lệ",
      };
    }
    updated.introOnce = body.introOnce;
  }
  if ("siteName" in body) {
    const siteName = String(body.siteName || "")
      .replace(/[\u0000-\u001f<>]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
    if (!siteName) {
      return {
        error: "Tên website không được để trống",
      };
    }
    updated.siteName = siteName;
  }
  if ("introSeconds" in body) {
    const seconds = Number(body.introSeconds);
    if (!(seconds >= 1 && seconds <= 8)) {
      return {
        error: "Thời gian intro từ 1 đến 8 giây",
      };
    }
    updated.introSeconds = Math.round(seconds * 2) / 2;
  }
  return { updated, logo, intro };
}

app.put("/api/branding", requirePermission("branding"), (request, response) => {
  const body = request.body || {};
  const current = getBranding();
  // Kiểm tra cả hai tệp trước khi ghi thay đổi thương hiệu.
  const result = prepareBrandUpdate(body, current);
  if (result.error) {
    return response.status(400).json(result);
  }
  const { updated, logo, intro } = result;
  const obsoleteFiles = [];
  if (logo) {
    if (current.logo) {
      obsoleteFiles.push(current.logo);
    }
    updated.logo = logo.commit().file;
  } else if (body.resetLogo === true) {
    if (current.logo) {
      obsoleteFiles.push(current.logo);
    }
    updated.logo = "";
  }
  if (intro) {
    if (current.intro) {
      obsoleteFiles.push(current.intro);
    }
    const savedIntro = intro.commit();
    updated.intro = savedIntro.file;
    updated.introType = savedIntro.type;
  } else if (body.resetIntro === true) {
    if (current.intro) {
      obsoleteFiles.push(current.intro);
    }
    updated.intro = "";
    updated.introType = "video";
  }
  updated.v = Date.now();
  writeJson("branding.json", updated);
  obsoleteFiles.forEach(removeUpload);
  writeAudit("branding_update", {
    by: request.user.u,
    logo: !!logo || body.resetLogo === true,
    intro: !!intro || body.resetIntro === true,
  });
  response.json(serializeBranding(updated));
});

app.get("/api/hero-media", disableCache, (request, response) =>
  response.json(readJson("hero-media.json", [])),
);

app.post("/api/hero-media", requirePermission("media"), (request, response) => {
  const body = request.body || {};
  const media = parseMedia(body.data);
  if (media.error) {
    return response.status(400).json({
      error: media.error,
    });
  }
  const { buf, video, ext } = media;
  const id = Date.now().toString(36) + crypto.randomBytes(4).toString("hex");
  const file = id + "." + ext;
  fs.writeFileSync(path.join(UPLOAD_DIRECTORY, file), buf);
  const slides = readJson("hero-media.json", []);
  const item = {
    id,
    type: video ? "video" : "image",
    file,
    createdAt: Date.now(),
  };
  slides.unshift(item);
  writeJson("hero-media.json", slides);
  writeAudit("hero_media_add", {
    by: request.user.u,
    id,
  });
  response.json(item);
});

app.delete("/api/hero-media/:id", requirePermission("media"), (request, response) => {
  const slides = readJson("hero-media.json", []);
  const item = slides.find((x) => x.id === request.params.id);
  if (!item) {
    return response.status(404).json({
      error: "Không tìm thấy media",
    });
  }
  writeJson(
    "hero-media.json",
    slides.filter((x) => x.id !== item.id),
  );
  removeUpload(item.file);
  writeAudit("hero_media_delete", {
    by: request.user.u,
    id: item.id,
  });
  response.json({
    ok: true,
  });
});

app.get("/api/coupon/:c", (request, response) => {
  const coupon = (getContent().coupons || []).find(
    (value) => String(value.code).toUpperCase() === request.params.c.toUpperCase(),
  );
  response.json(
    coupon
      ? {
          ok: true,
          label: coupon.label || "",
        }
      : {
          ok: false,
        },
  );
});
// ---- yêu cầu khách hàng
const ORDER_STATUSES = ["new", "consulting", "doing", "revising", "done"];
const PLATFORMS = ["TikTok", "YouTube", "Facebook", "Instagram", "Khác"];

const limitText = (value, maxLength) => String(value || "").slice(0, maxLength);

const nextLeadCode = () => {
  const metadata = readJson("meta.json", {
    n: 0,
  });
  const year = new Date().getFullYear();
  metadata.n++;
  writeJson("meta.json", metadata);
  return "MD-" + year + "-" + String(metadata.n).padStart(4, "0");
};

function validateLead(record, body) {
  const name = limitText(record.name, 100).trim();
  const phone = limitText(record.phone, 30);
  const email = limitText(record.email, 120).trim();
  if (!name) {
    return {
      error: "Vui lòng nhập họ tên",
    };
  }
  if (phone.replace(/\D/g, "").length < 9 || !/^[\d\s+().-]+$/.test(phone)) {
    return {
      error: "Số điện thoại không hợp lệ",
    };
  }
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return {
      error: "Email không hợp lệ",
    };
  }
  const isOrder = record.form === "order";
  const attachments = Array.isArray(body.imgs) ? body.imgs : [];
  if (
    isOrder &&
    (attachments.length < 6 ||
      attachments.length > 12 ||
      !attachments.every((d) =>
        /^data:(image\/(jpeg|png|webp)|video\/(mp4|webm|quicktime));base64,/.test(d || ""),
      ))
  ) {
    return {
      error: "Vui lòng tải lên từ 6 đến 12 tệp ảnh/video (JPG, PNG, WEBP, MP4, WEBM, MOV)",
    };
  }
  return { isOrder, attachments, name, phone, email };
}

function buildLead(record, contact, id, files, session) {
  const { name, phone, email } = contact;
  const couponCode = (getContent().coupons || []).some(
    (value) =>
      String(value.code).toUpperCase() === limitText(record.coupon, 30).toUpperCase(),
  )
    ? limitText(record.coupon, 30).toUpperCase()
    : "";
  return {
    owner: session ? session.u : "",
    id,
    code: nextLeadCode(),
    name,
    phone,
    email,
    pkg: limitText(record.pkg, 120),
    service: limitText(record.service, 120),
    platform: PLATFORMS.includes(record.platform) ? record.platform : "Khác",
    scriptName: limitText(record.scriptName, 150).trim(),
    deadline: limitText(record.deadline, 20),
    budget: limitText(record.budget, 60),
    videoLink: /^https?:\/\//.test(record.videoLink || "")
      ? limitText(record.videoLink, 500)
      : "",
    coupon: couponCode,
    note: limitText(record.note, 2000),
    images: files,
    status: "new",
    adminNote: "",
    createdAt: Date.now(),
    history: [
      {
        t: Date.now(),
        by: "khách",
        a: "Tiếp nhận yêu cầu",
      },
    ],
  };
}

app.post("/api/leads", (request, response) => {
  if (exceedsLimit(leadAttempts, request.ip, 20, 36e5)) {
    return response.status(429).json({
      error: "Gửi quá nhiều, thử lại sau",
    });
  }
  const body = request.body || {};
  const record = body.rec || {};
  if (body.website) {
    return response.json({
      ok: true,
    });
  }
  if (body.t && Date.now() - body.t < 2500) {
    return response.status(429).json({
      error: "Bạn gửi hơi nhanh, vui lòng chờ vài giây rồi bấm Gửi lại.",
    });
  }
  const contact = validateLead(record, body);
  if (contact.error) {
    return response.status(400).json(contact);
  }
  const { isOrder, attachments } = contact;
  const id = Date.now().toString(36) + crypto.randomBytes(3).toString("hex");
  const files = saveLeadAttachments(UPLOAD_DIRECTORY, id, attachments);
  if (isOrder && files.length !== attachments.length) {
    files.forEach(removeUpload);
    return response.status(400).json({
      error: "Có tệp bị lỗi hoặc quá dung lượng (ảnh ≤ 5MB, video ≤ 25MB, tổng ≤ 40MB)",
    });
  }
  const lead = buildLead(record, contact, id, files, getSession(request));
  const leads = readJson("leads.json", []);
  leads.unshift(lead);
  writeJson("leads.json", leads);
  writeAudit("lead_new", {
    code: lead.code,
  });
  response.json({
    ok: true,
    code: lead.code,
  });
});

app.post("/api/track", (request, response) => {
  if (exceedsLimit(trackingAttempts, request.ip, 15, 6e5)) {
    return response.status(429).json({
      error: "Thử quá nhiều lần",
    });
  }
  const { code = "", phone = "" } = request.body || {};

  const d = (s) => String(s).replace(/\D/g, "");
  const l = readJson("leads.json", []).find(
    (x) => x.code === String(code).trim().toUpperCase() && d(x.phone) === d(phone),
  );
  if (!l) {
    return response.status(404).json({
      error: "Không tìm thấy yêu cầu (kiểm tra mã và số điện thoại)",
    });
  }
  response.json({
    code: l.code,
    status: l.status,
    history: l.history.map((h) => ({
      t: h.t,
      a: h.a,
    })),
  });
});
const requireTeamMember = requireRole("admin", "staff");

app.get("/api/leads", requireTeamMember, (request, response) => {
  const { q: k = "", status = "", pkg = "", from = "", to = "" } = request.query;
  const keyword = String(k).toLowerCase();
  response.json(
    readJson("leads.json", [])
      .map((lead) =>
        request.user.role === "admin"
          ? lead
          : {
              ...lead,
              price: undefined,
              payments: undefined,
            },
      )
      .filter(
        (lead) =>
          (!keyword ||
            [lead.name, lead.phone, lead.email, lead.code].some((value) =>
              String(value || "")
                .toLowerCase()
                .includes(keyword),
            )) &&
          (!status || lead.status === status) &&
          (!pkg || lead.pkg === pkg) &&
          (!from || lead.createdAt >= Date.parse(from)) &&
          (!to || lead.createdAt <= Date.parse(to) + 864e5),
      ),
  );
});

app.get("/api/stats", requireTeamMember, (request, response) => {
  const leads = readJson("leads.json", []);

  const by = (x) => leads.filter((lead) => lead.status === x).length;
  response.json({
    total: leads.length,
    new: by("new"),
    consulting: by("consulting"),
    doing: by("doing"),
    revising: by("revising"),
    done: by("done"),
    customers: new Set(leads.map((lead) => lead.phone.replace(/\D/g, ""))).size,
  });
});

app.patch("/api/leads/:id", requirePermission("orders_edit"), (request, response) => {
  const leads = readJson("leads.json", []);
  const lead = leads.find((x) => x.id === request.params.id);
  if (!lead) {
    return response.status(404).json({
      error: "Không thấy",
    });
  }
  const body = request.body || {};
  const changes = [];
  if (body.status && body.status !== lead.status && ORDER_STATUSES.includes(body.status)) {
    changes.push("Trạng thái: " + lead.status + " → " + body.status);
    lead.status = body.status;
    lead.doneAt = body.status === "done" ? Date.now() : 0;
  }
  if ("adminNote" in body && body.adminNote !== lead.adminNote) {
    lead.adminNote = limitText(body.adminNote, 2000);
    changes.push("Sửa ghi chú");
  }
  ["name", "phone", "email", "pkg"].forEach((k) => {
    if (k in body && body[k] !== lead[k]) {
      lead[k] = limitText(body[k], 120);
      changes.push("Sửa " + k);
    }
  });
  if (changes.length) {
    lead.history.push({
      t: Date.now(),
      by: request.user.u,
      a: changes.join("; "),
    });
    writeJson("leads.json", leads);
    writeAudit("lead_update", {
      by: request.user.u,
      code: lead.code,
      ch: changes,
    });
  }
  response.json(
    request.user.role === "admin"
      ? lead
      : {
          ...lead,
          price: undefined,
          payments: undefined,
        },
  );
});

app.delete("/api/leads/:id", requirePermission("orders_delete"), (request, response) => {
  const leads = readJson("leads.json", []);
  const lead = leads.find((x) => x.id === request.params.id);
  if (!lead) {
    return response.status(404).json({
      error: "Không thấy",
    });
  }
  writeJson(
    "leads.json",
    leads.filter((x) => x !== lead),
  );
  lead.images.forEach(removeUpload);
  writeAudit("lead_delete", {
    by: request.user.u,
    code: lead.code,
  });
  response.json({
    ok: true,
  });
});
// ---- xuất CSV: tiêu đề tiếng Việt, giờ VN, SĐT giữ số 0, tiền là số, mở thẳng bằng Excel/Google Sheets (có BOM, CRLF)
const STATUS_LABELS = {
  new: "Mới tiếp nhận",
  consulting: "Đang tư vấn",
  doing: "Đang thực hiện",
  revising: "Chờ chỉnh sửa",
  done: "Hoàn thành",
};
const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const formatDateTime = (timestamp) => {
  const date = new Date(timestamp);
  if (!timestamp || isNaN(date)) {
    return "";
  }
  const parts = Object.fromEntries(
    dateFormatter.formatToParts(date).map((x) => [x.type, x.value]),
  );
  return (
    parts.day + "/" + parts.month + "/" + parts.year + " " + parts.hour + ":" + parts.minute
  );
};

const formatDate = (value) =>
  /^\d{4}-\d\d-\d\d$/.test(String(value || ""))
    ? String(value).split("-").reverse().join("/")
    : String(value || "");

const formatPhone = (value) => {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("84") && digits.length >= 11) {
    digits = "0" + digits.slice(2);
  }
  return digits.length === 10
    ? digits.slice(0, 4) + " " + digits.slice(4, 7) + " " + digits.slice(7)
    : digits;
};

const formatAmount = (value) => {
  const text = String(value ?? "").trim();
  if (!text) {
    return "";
  }
  return /^[\d.,\s]+$/.test(text) ? Number(text.replace(/\D/g, "")) : text;
};
const CSV_COLUMNS = [
  ["Mã phiếu", (lead) => lead.code],
  ["Ngày tạo", (lead) => formatDateTime(lead.createdAt)],
  ["Khách hàng", (lead) => lead.name],
  ["Số điện thoại", (lead) => formatPhone(lead.phone)],
  ["Email", (lead) => lead.email],
  ["Gói dịch vụ", (lead) => [lead.pkg, lead.service].filter(Boolean).join(" – ")],
  ["Nền tảng", (lead) => lead.platform],
  ["Tên kịch bản", (lead) => lead.scriptName],
  ["Giá chốt (VNĐ)", (lead) => (lead.price > 0 ? lead.price : "")],
  [
    "Đã thanh toán (VNĐ)",
    (lead) =>
      (lead.payments || []).length ? lead.payments.reduce((a, p) => a + p.amount, 0) : "",
  ],
  [
    "Còn lại (VNĐ)",
    (lead) =>
      lead.price > 0
        ? lead.price - (lead.payments || []).reduce((a, p) => a + p.amount, 0)
        : "",
  ],
  ["Trạng thái", (lead) => STATUS_LABELS[lead.status] || lead.status],
  ["Tiến độ (%)", (lead) => lead.progress || 0],
  ["Nhân viên phụ trách", (lead) => lead.assignee],
  ["Deadline nội bộ", (lead) => formatDate(lead.due)],
  ["Mã giảm giá", (lead) => lead.coupon],
  ["Yêu cầu của khách", (lead) => lead.note],
  ["Số tệp đính kèm", (lead) => (lead.images || []).length],
  ["Đánh giá (sao)", (lead) => (lead.review ? lead.review.stars : "")],
  ["Ghi chú nội bộ", (lead) => lead.adminNote],
  [
    "Cập nhật gần nhất",
    (lead) => formatDateTime((lead.history || []).slice(-1)[0]?.t || lead.createdAt),
  ],
  ["Tài khoản khách", (lead) => lead.owner],
];

app.get("/api/export.csv", requirePermission("export"), (request, response) => {
  const { q: k = "", status = "", pkg = "", from = "", to = "" } = request.query;
  const keyword = String(k).toLowerCase();

  const cell = (value) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      return String(value);
    }
    value = String(value ?? "").replace(/\r\n?/g, "\n");
    if (/^[=+\-@\t]/.test(value)) {
      value = "'" + value;
    }
    return '"' + value.replace(/"/g, '""') + '"';
  };
  const rows = readJson("leads.json", []).filter(
    (lead) =>
      (!keyword ||
        [lead.name, lead.phone, lead.email, lead.code].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(keyword),
        )) &&
      (!status || lead.status === status) &&
      (!pkg || lead.pkg === pkg) &&
      (!from || lead.createdAt >= Date.parse(from)) &&
      (!to || lead.createdAt <= Date.parse(to) + 864e5),
  );
  writeAudit("export", {
    by: request.user.u,
    rows: rows.length,
  });
  response.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition":
      'attachment; filename="md-video_phieu-yeu-cau_' +
      new Date().toISOString().slice(0, 10) +
      '.csv"',
  });
  response.send(
    "\ufeff" +
      [
        CSV_COLUMNS.map((c) => cell(c[0])).join(","),
        ...rows.map((lead) =>
          CSV_COLUMNS.map((c) =>
            cell(
              c[1](
                request.user.role === "admin"
                  ? lead
                  : {
                      ...lead,
                      price: undefined,
                      payments: undefined,
                    },
              ),
            ),
          ).join(","),
        ),
      ].join("\r\n") +
      "\r\n",
  );
});

app.get("/api/audit", requireRole("admin"), (request, response) => {
  try {
    response.json(
      fs
        .readFileSync(dataPath("audit.log"), "utf8")
        .trim()
        .split("\n")
        .slice(-200)
        .reverse()
        .map(JSON.parse),
    );
  } catch {
    response.json([]);
  }
});

app.get("/api/img/:f", requireTeamMember, (request, response) => {
  const filename = path.basename(request.params.f);
  if (!/^[\w]+\.(jpg|png|webp|mp4|webm|mov)$/.test(filename)) {
    return response.sendStatus(400);
  }
  const filePath = path.join(UPLOAD_DIRECTORY, filename);
  fs.existsSync(filePath) ? response.sendFile(filePath) : response.sendStatus(404);
});

// ---- SEO, sức khỏe, backup
app.get("/robots.txt", (request, response) =>
  response
    .type("text")
    .send(
      "User-agent: *\nDisallow: /admin.html\nDisallow: /api/\nSitemap: " +
        SITE_URL +
        "/sitemap.xml\n",
    ),
);

app.get("/sitemap.xml", (request, response) =>
  response
    .type("xml")
    .send(
      '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        ["/", "/order.html"]
          .map((p) => "<url><loc>" + SITE_URL + p + "</loc></url>")
          .join("") +
        "</urlset>",
    ),
);

app.get("/healthz", (request, response) =>
  response.json({
    ok: true,
    uptime: process.uptime(),
    leads: readJson("leads.json", []).length,
  }),
);
// ---- thống kê & hoạt động công khai cho trang người dùng (không lộ thông tin khách)
const recentVisits = new Map();

app.get("/api/public-stats", (request, response) => {
  const visits = readJson("visits.json", {
    total: 0,
    days: {},
  });
  const day = new Date().toISOString().slice(0, 10);
  if (request.query.count === "1" && !(recentVisits.get(request.ip) > Date.now() - 18e5)) {
    recentVisits.set(request.ip, Date.now());
    visits.total++;
    visits.days[day] = (visits.days[day] || 0) + 1;
    const k = Object.keys(visits.days).sort().slice(-60);
    visits.days = Object.fromEntries(k.map((product) => [product, visits.days[product]]));
    writeJson("visits.json", visits);
  }
  const products = readJson("products.json", []);
  const leads = readJson("leads.json", []);
  response.json({
    videos: products.filter((product) => product.type === "video").length,
    media: products.length,
    orders: leads.length,
    done: leads.filter((product) => product.status === "done").length,
    visits: visits.total,
    today: visits.days[day] || 0,
  });
});

app.get("/api/activity", disableCache, (request, response) => {
  try {
    const p = readJson("products.json", []);
    response.json(
      fs
        .readFileSync(dataPath("audit.log"), "utf8")
        .trim()
        .split("\n")
        .slice(-400)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean)
        .flatMap((event) => {
          if (event.type === "product_add") {
            const x = p.find((i) => i.id === event.id);
            if (!x) {
              return [];
            }
            return [
              {
                t: event.t,
                k: "media",
                id: x.id,
                type: x.type,
                x: (x.type === "video" ? "Video mới: " : "Ảnh mới: ") + x.title,
              },
            ];
          }
          if (event.type === "hero_media_add") {
            return [
              {
                t: event.t,
                k: "media",
                x: "Đã cập nhật ảnh/video trình chiếu trang chủ",
              },
            ];
          }
          if (event.type === "lead_new") {
            return [
              {
                t: event.t,
                k: "order",
                x: "Có yêu cầu dịch vụ mới",
              },
            ];
          }
          if (
            event.type === "lead_update" &&
            (event.ch || []).some((z) => /→ done/.test(z))
          ) {
            return [
              {
                t: event.t,
                k: "done",
                x: "Một dự án vừa được bàn giao",
              },
            ];
          }
          return [];
        })
        .reverse()
        .slice(0, 8),
    );
  } catch {
    response.json([]);
  }
});

registerHubRoutes(app, {
  auth: requireRole,
  rd: readJson,
  wr: writeJson,
  log: writeAudit,
  hit: exceedsLimit,
  check: verifyCredentials,
  content: getContent,
  ST: ORDER_STATUSES,
  getUsers: () => users,
  permsOf: permissionsFor,
  setUsers: (value) => {
    users = value;
  },
  revokeAll: () => sessions.revoke(),
});

app.use(express.static(path.join(__dirname, "public")));

app.use((error, request, response, next) => {
  if (response.headersSent) {
    return next(error);
  }
  if (error.type === "entity.parse.failed") {
    return response.status(400).json({
      error: "JSON không hợp lệ",
    });
  }
  if (error.type === "entity.too.large") {
    return response.status(413).json({
      error: "Dữ liệu quá lớn",
    });
  }
  try {
    writeAudit("error", { m: error.code || error.name, url: request.path });
  } catch (auditError) {
    console.error("Không thể ghi nhật ký", auditError.code);
  }
  response.status(500).json({
    error: "Lỗi hệ thống",
  });
});

const backupData = () => {
  try {
    const backupDirectory = dataPath("backup");
    fs.mkdirSync(backupDirectory, {
      recursive: true,
    });
    [
      "leads.json",
      "users.json",
      "content.json",
      "tickets.json",
      "meta.json",
      "products.json",
      "branding.json",
    ].forEach(
      (n) =>
        fs.existsSync(dataPath(n)) &&
        fs.copyFileSync(
          dataPath(n),
          path.join(backupDirectory, new Date().toISOString().slice(0, 10) + "_" + n),
        ),
    );
  } catch (e) {
    writeAudit("error", {
      m: "backup " + e.message,
    });
  }
};
backupData();
setInterval(backupData, 864e5).unref();

const server = app.listen(PORT, HOST, () => {
  const address = server.address();
  const url = process.env.SITE_URL || "http://localhost:" + address.port;
  console.log("Website: " + url + "\nQuản lý: " + url + "/admin.html");
});
