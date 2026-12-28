// Phân công, tiến độ, deadline, trao đổi, thanh toán, đánh giá, hỗ trợ, sao lưu
module.exports = (
  app,
  {
    auth: requireRole,
    rd: readJson,
    wr: writeJson,
    log: writeAudit,
    getUsers,
    setUsers,
    check: verifyCredentials,
    content: getContent,
    revokeAll,
    hit: exceedsLimit,
    ST: ORDER_STATUSES,
    permsOf: permissionsFor,
  },
) => {
  const requireAdmin = requireRole("admin");
  const requireSession = requireRole();

  const trimText = (value, maxLength = 1000) =>
    String(value || "")
      .trim()
      .slice(0, maxLength);
  const attempts = new Map();

  const sendError = (response, message, status = 400) =>
    response.status(status).json({
      error: message,
    });

  const userRole = (request) => request.user.role;

  const isTeamMember = (request) => userRole(request) !== "user";

  // Giới hạn dữ liệu theo vai trò trước khi trả đơn hàng về trình duyệt.
  const serializeOrder = (lead, request) => {
    const orderView = {
      ...lead,
      msgs: lead.msgs || [],
      payments: lead.payments || [],
      history: lead.history,
    };
    if (userRole(request) === "user") {
      delete orderView.adminNote;
      delete orderView.owner;
      delete orderView.assignee;
      orderView.history = lead.history.map((h) => ({
        t: h.t,
        a: h.a,
      }));
    }
    if (userRole(request) === "staff") {
      delete orderView.price;
      delete orderView.payments;
      delete orderView.budget;
    }
    return orderView;
  };

  app.get("/api/hub", requireSession, (request, response) => {
    const me = request.user.u;

    const mine = (x) => isTeamMember(request) || x.owner === me;
    response.json({
      me,
      role: userRole(request),
      orders: readJson("leads.json", [])
        .filter(mine)
        .map((lead) => serializeOrder(lead, request)),
      tickets: readJson("tickets.json", []).filter(mine),
      faq: getContent().faq,
      staff:
        userRole(request) === "admin"
          ? getUsers()
              .filter((account) => account.role !== "user")
              .map((account) => account.u)
          : [],
    });
  });

  // Chỉ ghi lịch sử và lưu khi thao tác đã được kiểm tra và tạo ra thay đổi.
  const updateOrder = (request, response, applyChange) => {
    const orders = readJson("leads.json", []);
    const lead = orders.find((x) => x.id === request.params.id);
    if (!lead || (!isTeamMember(request) && lead.owner !== request.user.u)) {
      return sendError(response, "Không tìm thấy đơn", 404);
    }
    const note = applyChange(lead);
    if (!note) {
      return;
    }
    lead.history.push({
      t: Date.now(),
      by: request.user.u,
      a: note,
    });
    writeJson("leads.json", orders);
    writeAudit("lead_update", {
      by: request.user.u,
      code: lead.code,
      ch: [note],
    });
    response.json({
      ok: true,
    });
  };

  app.put("/api/hub/orders/:id", requireRole("admin", "staff"), (request, response) =>
    updateOrder(request, response, (lead) => {
      const body = request.body || {};
      const isAdmin = userRole(request) === "admin";
      const changes = [];
      if (!permissionsFor(request.user.u).includes("orders_edit")) {
        return void sendError(response, "Tài khoản chưa được cấp quyền sửa đơn", 403);
      }
      if (!isAdmin && lead.assignee !== request.user.u) {
        return void sendError(response, "Đơn này không được giao cho bạn", 403);
      }
      if (isAdmin && "assignee" in body && body.assignee !== (lead.assignee || "")) {
        if (
          body.assignee &&
          !getUsers().some(
            (account) => account.u === body.assignee && account.role !== "user",
          )
        ) {
          return void sendError(response, "Nhân viên không tồn tại");
        }
        lead.assignee = body.assignee;
        changes.push("Phân công nhân viên");
      }
      if ("due" in body && body.due !== (lead.due || "")) {
        if (body.due && !/^\d{4}-\d\d-\d\d$/.test(body.due)) {
          return void sendError(response, "Ngày không hợp lệ");
        }
        lead.due = body.due;
        changes.push("Deadline: " + (body.due || "bỏ"));
      }
      const progress = Number(body.progress);
      if (
        "progress" in body &&
        progress >= 0 &&
        progress <= 100 &&
        progress !== (lead.progress || 0)
      ) {
        lead.progress = progress;
        changes.push("Tiến độ " + progress + "%");
      }
      if (ORDER_STATUSES.includes(body.status) && body.status !== lead.status) {
        changes.push("Trạng thái: " + lead.status + " → " + body.status);
        lead.status = body.status;
        lead.doneAt = body.status === "done" ? Date.now() : 0;
        if (body.status === "done") {
          lead.progress = 100;
        }
      }
      if (isAdmin && "price" in body) {
        const v = Number(body.price);
        if (!(v >= 0 && v < 1e10)) {
          return void sendError(response, "Giá không hợp lệ");
        }
        if (v !== (lead.price || 0)) {
          lead.price = v;
          changes.push("Cập nhật giá");
        }
      }
      if (!changes.length) {
        return void response.json({
          ok: true,
        });
      }
      return changes.join("; ");
    }),
  );

  app.post("/api/hub/orders/:id/msg", requireSession, (request, response) =>
    updateOrder(request, response, (lead) => {
      const text = trimText(request.body.text);
      if (!text) {
        return void sendError(response, "Nội dung trống");
      }
      if ((lead.msgs ||= []).length >= 500) {
        return void sendError(response, "Đã đạt giới hạn tin nhắn");
      }
      lead.msgs.push({
        t: Date.now(),
        by: request.user.u,
        staff: isTeamMember(request),
        text: text,
      });
      return "Trao đổi mới";
    }),
  );

  app.post("/api/hub/orders/:id/pay", requireAdmin, (request, response) =>
    updateOrder(request, response, (lead) => {
      const v = Number(request.body.amount);
      if (!v || Math.abs(v) >= 1e10) {
        return void sendError(response, "Số tiền không hợp lệ");
      }
      (lead.payments ||= []).push({
        t: Date.now(),
        amount: v,
        note: trimText(request.body.note, 200),
        by: request.user.u,
      });
      return "Ghi nhận thanh toán " + v.toLocaleString("vi-VN") + "đ";
    }),
  );

  app.post("/api/hub/orders/:id/review", requireRole("user"), (request, response) =>
    updateOrder(request, response, (lead) => {
      const n = Number(request.body.stars);
      if (lead.status !== "done" || lead.review || ![1, 2, 3, 4, 5].includes(n)) {
        return void sendError(
          response,
          "Chỉ đánh giá một lần cho đơn đã hoàn thành (1–5 sao)",
        );
      }
      lead.review = {
        stars: n,
        text: trimText(request.body.text, 500),
        t: Date.now(),
      };
      return "Khách đánh giá " + n + " sao";
    }),
  );

  app.post("/api/hub/tickets", requireRole("user"), (request, response) => {
    const subject = trimText(request.body.subject, 120);
    const text = trimText(request.body.text);
    if (!subject || !text) {
      return sendError(response, "Nhập tiêu đề và nội dung");
    }
    if (exceedsLimit(attempts, "tk" + request.user.u, 5, 36e5)) {
      return sendError(response, "Gửi quá nhiều, thử lại sau", 429);
    }
    const tickets = readJson("tickets.json", []);
    tickets.unshift({
      id: Date.now().toString(36),
      owner: request.user.u,
      subject,
      closed: false,
      msgs: [
        {
          t: Date.now(),
          by: request.user.u,
          text: text,
        },
      ],
    });
    writeJson("tickets.json", tickets);
    response.json({
      ok: true,
    });
  });

  app.post("/api/hub/tickets/:id", requireSession, (request, response) => {
    const tickets = readJson("tickets.json", []);
    const ticket = tickets.find((x) => x.id === request.params.id);
    if (!ticket || (!isTeamMember(request) && ticket.owner !== request.user.u)) {
      return sendError(response, "Không tìm thấy", 404);
    }
    const text = trimText(request.body.text);
    if (text && ticket.msgs.length < 200) {
      ticket.msgs.push({
        t: Date.now(),
        by: request.user.u,
        staff: isTeamMember(request),
        text: text,
      });
      ticket.closed = false;
    }
    if (request.body.closed) {
      ticket.closed = true;
    }
    writeJson("tickets.json", tickets);
    response.json({
      ok: true,
    });
  });
  const BACKUP_FILES = [
    "leads",
    "users",
    "content",
    "tickets",
    "meta",
    "products",
    "hero-media",
    "branding",
  ];

  const snapshot = () =>
    Object.fromEntries(
      BACKUP_FILES.map((n) => [n, readJson(n + ".json", null)]).filter((x) => x[1] !== null),
    );

  const confirmPassword = (request, response) => {
    if (exceedsLimit(attempts, request.user.u, 10, 6e5)) {
      return void sendError(response, "Thử quá nhiều lần", 429);
    }
    if (!verifyCredentials(request.user.u, String(request.body.pw || ""))) {
      return void sendError(response, "Sai mật khẩu", 401);
    }
    return true;
  };

  app.post("/api/hub/backup", requireAdmin, (request, response) => {
    if (!confirmPassword(request, response)) {
      return;
    }
    writeAudit("backup_download", {
      by: request.user.u,
    });
    response.json({
      app: "md-video",
      at: new Date().toISOString(),
      data: snapshot(),
    });
  });

  app.post("/api/hub/restore", requireAdmin, (request, response) => {
    if (!confirmPassword(request, response)) {
      return;
    }
    const backupData = request.body.file?.data;
    if (
      request.body.file?.app !== "md-video" ||
      !Array.isArray(backupData?.leads) ||
      !backupData.leads.every(
        (lead) =>
          lead && lead.id && Array.isArray(lead.history) && Array.isArray(lead.images),
      ) ||
      !Array.isArray(backupData.users) ||
      !backupData.users.some(
        (account) =>
          account.role === "admin" &&
          account.u &&
          account.s &&
          /^[0-9a-f]{64}$/.test(account.h),
      )
    ) {
      return sendError(response, "File sao lưu không hợp lệ");
    }
    writeJson("pre-restore-" + Date.now() + ".json", {
      app: "md-video",
      data: snapshot(),
    });
    BACKUP_FILES.forEach((n) => n in backupData && writeJson(n + ".json", backupData[n]));
    setUsers(backupData.users);
    writeAudit("restore", {
      by: request.user.u,
    });
    revokeAll();
    response.json({
      ok: true,
    });
  });
};
