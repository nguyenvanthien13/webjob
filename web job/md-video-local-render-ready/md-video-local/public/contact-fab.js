/* Icon liên hệ nổi (Facebook, Messenger, Zalo, Gọi điện) – dữ liệu lấy từ admin (/api/content → contact). */
(function () {
  if (window.__mdFab) {
    return;
  }
  window.__mdFab = 1;
  var storageKey = "md-fab-off";
  var last = 0;
  var root = null;
  var icons = {
    facebook:
      '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M24 12.07C24 5.45 18.63.07 12 .07S0 5.45 0 12.07c0 5.99 4.39 10.95 10.13 11.85v-8.39H7.08v-3.46h3.05V9.43c0-3.01 1.79-4.67 4.53-4.67 1.31 0 2.69.24 2.69.24v2.95h-1.52c-1.49 0-1.96.93-1.96 1.87v2.25h3.33l-.53 3.46h-2.8v8.39C19.61 23.03 24 18.06 24 12.07z"/></svg>',
    messenger:
      '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C6.48 2 2 6.15 2 11.28c0 2.9 1.43 5.48 3.67 7.18V22l3.36-1.84c.9.25 1.86.39 2.97.39 5.52 0 10-4.15 10-9.27S17.52 2 12 2zm1.03 12.43-2.55-2.72-4.97 2.72 5.47-5.8 2.61 2.72 4.91-2.72-5.47 5.8z"/></svg>',
    zalo: '<svg viewBox="0 0 48 24"><text x="24" y="17" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="15" fill="currentColor">Zalo</text></svg>',
    phone:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 01-2.18 2 19.8 19.8 0 01-8.63-3.07 19.5 19.5 0 01-6-6A19.8 19.8 0 012.12 4.18 2 2 0 014.11 2h3a2 2 0 012 1.72c.13.96.36 1.9.7 2.81a2 2 0 01-.45 2.11L8.09 9.91a16 16 0 006 6l1.27-1.27a2 2 0 012.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0122 16.92z"/></svg>',
    chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 01-9 8.4 8.6 8.6 0 01-3.7-.8L3 21l1.9-5.1A8.4 8.4 0 1121 11.5z"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  };
  var CSS = /* CSS */ `
    .mdc {
      position: fixed;
      right: max(16px, env(safe-area-inset-right));
      bottom: max(16px, env(safe-area-inset-bottom));
      z-index: 150;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 14px;
      font:
        700 13px/1 "Be Vietnam Pro",
        system-ui,
        sans-serif;
    }
    .mdc-i {
      display: flex;
      align-items: center;
      gap: 10px;
      text-decoration: none;
      opacity: 0;
      transform: translateY(16px) scale(0.7);
      animation: mdc-in 0.55s cubic-bezier(0.2, 0.9, 0.3, 1.4) forwards;
      animation-delay: calc(var(--n) * 90ms + 200ms);
    }
    .mdc-i b {
      background: #fffaf0;
      color: #2e281e;
      padding: 8px 12px;
      border-radius: 99px;
      box-shadow: 0 6px 18px rgba(46, 40, 30, 0.18);
      opacity: 0;
      transform: translateX(10px);
      transition: 0.22s;
      pointer-events: none;
      white-space: nowrap;
    }
    .mdc-i:hover b,
    .mdc-i:focus-visible b {
      opacity: 1;
      transform: none;
    }
    .mdc-i .mdc-c {
      position: relative;
      isolation: isolate;
      width: 52px;
      height: 52px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      color: #ffffff;
      background: var(--c);
      box-shadow: 0 8px 22px rgba(0, 0, 0, 0.25);
      transition: transform 0.22s;
    }
    .mdc-i .mdc-c svg {
      width: 26px;
      height: 26px;
    }
    .mdc-i.zalo .ic svg {
      width: 34px;
    }
    .mdc-i .mdc-c::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: 50%;
      background: var(--c);
      z-index: -1;
      opacity: 0.5;
      animation: mdc-ping 2.4s ease-out infinite;
      animation-delay: calc(var(--n) * 0.45s);
    }
    .mdc-i:hover .mdc-c,
    .mdc-i:focus-visible .mdc-c {
      transform: scale(1.12) rotate(-6deg);
    }
    .mdc-i.facebook .ic svg {
      animation: mdc-wig 7s ease-in-out infinite;
    }
    .mdc-t {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 0;
      cursor: pointer;
      display: grid;
      place-items: center;
      color: #91680e;
      background: #fffaf0;
      box-shadow: 0 6px 18px rgba(46, 40, 30, 0.22);
      transition: transform 0.25s;
    }
    .mdc-t:hover {
      transform: scale(1.08);
    }
    .mdc-t svg {
      width: 21px;
      height: 21px;
    }
    .mdc.off .mdc-i {
      display: none;
    }
    .mdc.off .mdc-t {
      background: #91680e;
      color: #ffffff;
      width: 54px;
      height: 54px;
      animation: mdc-ping2 2.6s infinite;
    }
    @keyframes mdc-in {
      to {
        opacity: 1;
        transform: none;
      }
    }
    @keyframes mdc-ping {
      0% {
        transform: scale(1);
        opacity: 0.5;
      }
      80%,
      100% {
        transform: scale(1.75);
        opacity: 0;
      }
    }
    @keyframes mdc-ping2 {
      0% {
        box-shadow: 0 0 0 0 rgba(145, 104, 14, 0.5);
      }
      80%,
      100% {
        box-shadow: 0 0 0 18px rgba(145, 104, 14, 0);
      }
    }
    @keyframes mdc-wig {
      0%,
      88%,
      100% {
        transform: none;
      }
      90% {
        transform: rotate(-14deg) scale(1.12);
      }
      93% {
        transform: rotate(12deg) scale(1.12);
      }
      96% {
        transform: rotate(-8deg);
      }
    }
    @media (max-width: 640px) {
      .mdc {
        gap: 11px;
      }
      .mdc-i .mdc-c {
        width: 46px;
        height: 46px;
      }
      .mdc-i b {
        display: none;
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .mdc-i {
        animation: none !important;
        opacity: 1 !important;
        transform: none !important;
      }
      .mdc-i .mdc-c::after,
      .mdc-i .mdc-c svg,
      .mdc-t {
        animation: none !important;
      }
    }
  `;

  function safeUrl(url) {
    return typeof url === "string" && /^(https?:\/\/|tel:)/i.test(url) ? url : "";
  }

  function contactLinks(contact) {
    return [
      {
        id: "facebook",
        label: "Nhắn Facebook",
        href: safeUrl(contact.facebook),
        c: "#1877f2",
      },
      {
        id: "messenger",
        label: "Messenger",
        href: safeUrl(contact.messenger),
        c: "linear-gradient(135deg,#00b2ff,#a033ff 60%,#ff5280)",
      },
      {
        id: "zalo",
        label: "Chat Zalo",
        href: safeUrl(contact.zalo),
        c: "#0068ff",
      },
      {
        id: "phone",
        label: "Gọi ngay",
        href: contact.phone ? "tel:" + String(contact.phone).replace(/[^\d+]/g, "") : "",
        c: "#16a34a",
      },
    ].filter(function (i) {
      return i.href;
    });
  }

  function renderContacts(c) {
    var k = (c && c.contact) || {};
    var items = contactLinks(k);
    if (!document.getElementById("mdc-css")) {
      var s = document.createElement("style");
      s.id = "mdc-css";
      s.textContent = CSS;
      document.head.appendChild(s);
    }
    if (root) {
      root.remove();
      root = null;
    }
    if (k.floating === false || !items.length) {
      return;
    }
    var off = false;
    try {
      off = localStorage.getItem(storageKey) === "1";
    } catch (error) {
      console.debug("Không đọc được tùy chọn liên hệ", error?.name);
    }
    root = document.createElement("div");
    root.className = "mdc" + (off ? " off" : "");
    root.setAttribute("aria-label", "Liên hệ nhanh");
    items.forEach(function (i, n) {
      var a = document.createElement("a");
      a.className = "mdc-i " + i.id;
      a.href = i.href;
      a.style.setProperty("--n", n);
      a.setAttribute("aria-label", i.label);
      if (i.id !== "phone") {
        a.target = "_blank";
        a.rel = "noopener";
      }
      var l = document.createElement("b");
      l.textContent = i.label;
      var ic = document.createElement("span");
      ic.className = "mdc-c";
      ic.style.setProperty("--c", i.c);
      ic.style.background = i.c;
      ic.innerHTML = icons[i.id];
      a.appendChild(l);
      a.appendChild(ic);
      root.appendChild(a);
    });
    var t = document.createElement("button");
    t.type = "button";
    t.className = "mdc-t";

    function paint() {
      var o = root.classList.contains("off");
      t.innerHTML = o ? icons.chat : icons.x;
      t.setAttribute("aria-label", o ? "Mở liên hệ nhanh" : "Thu gọn liên hệ nhanh");
      t.setAttribute("aria-expanded", o ? "false" : "true");
    }
    t.onclick = function () {
      root.classList.toggle("off");
      try {
        localStorage.setItem(storageKey, root.classList.contains("off") ? "1" : "0");
      } catch (error) {
        console.debug("Không lưu được tùy chọn liên hệ", error?.name);
      }
      paint();
    };
    paint();
    root.appendChild(t);
    document.body.appendChild(root);
  }

  function load() {
    last = Date.now();
    fetch("/api/content", {
      cache: "no-store",
    })
      .then(function (r) {
        return r.json();
      })
      .then(renderContacts)
      .catch((error) => {
        console.debug("Không tải được liên kết liên hệ", error?.name);
      });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", load);
  } else {
    load();
  }
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden && Date.now() - last > 60000) {
      load();
    }
  });
})();
