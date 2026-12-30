/* Thanh thông báo (toast) dùng chung. MD_FLASH.show({k,title,msg,ms,redirect:{url,sec},actions:[{t,href}]})
   Có thể hẹn hiển thị ở trang kế tiếp bằng sessionStorage["md-flash"]. */
(function () {
  var css = /* CSS */ `
    .mdf {
      position: fixed;
      left: 50%;
      top: max(14px, env(safe-area-inset-top));
      z-index: 400;
      width: min(92vw, 470px);
      transform: translate(-50%, -140%);
      opacity: 0;
      display: flex;
      gap: 12px;
      align-items: flex-start;
      padding: 14px 14px 18px 16px;
      border-radius: 16px;
      background: #fffaf0;
      color: #2e281e;
      border: 1px solid #f0e3cb;
      box-shadow: 0 18px 50px rgba(46, 40, 30, 0.22);
      font:
        500 14px/1.45 "Be Vietnam Pro",
        system-ui,
        sans-serif;
      transition:
        transform 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2),
        opacity 0.35s;
      overflow: hidden;
      box-sizing: border-box;
    }
    .mdf * {
      box-sizing: border-box;
    }
    .mdf.mdf-in {
      transform: translate(-50%, 0);
      opacity: 1;
    }
    .mdf.mdf-out {
      transform: translate(-50%, -140%);
      opacity: 0;
    }
    .mdf::before {
      content: "";
      position: absolute;
      left: 0;
      top: 0;
      bottom: 0;
      width: 5px;
      background: var(--fc, #22c55e);
    }
    .mdf.er {
      --fc: #ef4444;
    }
    .mdf .mdf-fi {
      flex: none;
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--fc, #22c55e);
      color: #ffffff;
      animation: mdf-pop 0.5s 0.15s both;
    }
    .mdf .mdf-fi svg {
      width: 20px;
      height: 20px;
      fill: none;
      stroke: currentColor;
      stroke-width: 3;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .mdf .mdf-fb {
      flex: 1;
      min-width: 0;
    }
    .mdf .mdf-fb b {
      display: block;
      font-size: 15px;
    }
    .mdf .mdf-fm {
      color: #726040;
      margin-top: 2px;
      word-break: break-word;
    }
    .mdf .mdf-fc {
      color: #91680e;
      font-weight: 600;
      margin-top: 4px;
    }
    .mdf .mdf-fa {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-top: 10px;
    }
    .mdf .mdf-fa a,
    .mdf .mdf-fa button {
      font: inherit;
      font-weight: 700;
      font-size: 13px;
      padding: 7px 13px;
      border-radius: 99px;
      border: 0;
      cursor: pointer;
      text-decoration: none;
      background: #91680e;
      color: #ffffff;
    }
    .mdf .mdf-fa .o {
      background: #f4ead8;
      color: #91680e;
    }
    .mdf .mdf-fa a,
    .mdf .mdf-fa button {
      width: auto !important;
      margin: 0 !important;
      box-shadow: none !important;
      transform: none !important;
      border-radius: 99px !important;
      background: #91680e !important;
      color: #ffffff !important;
      border: 0 !important;
      padding: 7px 13px !important;
      line-height: 1.3 !important;
    }
    .mdf .mdf-fa .o {
      background: #f4ead8 !important;
      color: #91680e !important;
    }
    .mdf .mdf-fa a:hover,
    .mdf .mdf-fa button:hover {
      background: #815c0d !important;
      box-shadow: none !important;
    }
    .mdf .mdf-fa .o:hover {
      background: #eddfc2 !important;
    }
    .mdf .mdf-fx {
      flex: none;
      width: auto !important;
      height: auto !important;
      margin: 0 !important;
      background: none !important;
      border: 0 !important;
      box-shadow: none !important;
      transform: none !important;
      border-radius: 6px !important;
      color: #a3895b !important;
      font-size: 20px;
      line-height: 1;
      cursor: pointer;
      padding: 2px 6px !important;
    }
    .mdf .mdf-fx:hover {
      background: #f4ead8 !important;
      color: #2e281e !important;
      box-shadow: none !important;
    }
    .mdf .mdf-fp {
      position: absolute;
      left: 5px;
      right: 0;
      bottom: 0;
      height: 4px;
      background: #f4ead8;
    }
    .mdf .mdf-fp i {
      display: block;
      height: 100%;
      width: 100%;
      background: var(--fc, #22c55e);
      transform-origin: left;
      animation: mdf-bar linear forwards;
    }
    @keyframes mdf-bar {
      to {
        transform: scaleX(0);
      }
    }
    @keyframes mdf-pop {
      0% {
        transform: scale(0);
      }
      70% {
        transform: scale(1.2);
      }
      100% {
        transform: scale(1);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .mdf,
      .mdf .mdf-fi {
        transition: none;
        animation: none;
      }
      .mdf .mdf-fp i {
        animation: none;
      }
    }
  `;

  function installStyles() {
    if (document.getElementById("mdf-css")) {
      return;
    }
    var stylesheet = document.createElement("style");
    stylesheet.id = "mdf-css";
    stylesheet.textContent = css;
    document.head.appendChild(stylesheet);
  }

  function createElement(t, c, p, x) {
    var e = document.createElement(t);
    if (c) {
      e.className = c;
    }
    if (x != null) {
      e.textContent = x;
    }
    if (p) {
      p.appendChild(e);
    }
    return e;
  }

  function show(o) {
    installStyles();
    o = o || {};
    var d = createElement("div", "mdf" + (o.k === "er" ? " er" : ""), document.body);
    d.setAttribute("role", o.k === "er" ? "alert" : "status");
    var fi = createElement("span", "mdf-fi", d);
    fi.innerHTML =
      o.k === "er"
        ? '<svg viewBox="0 0 24 24"><path d="M12 7v6M12 17h.01"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    var fb = createElement("div", "mdf-fb", d);
    createElement("b", "", fb, o.title || "Thành công");
    if (o.msg) {
      createElement("div", "mdf-fm", fb, o.msg);
    }
    var timer = 0;
    var closed = false;

    function close() {
      if (closed) {
        return;
      }
      closed = true;
      clearInterval(timer);
      d.classList.remove("mdf-in");
      d.classList.add("mdf-out");
      setTimeout(function () {
        d.remove();
      }, 500);
    }
    var total = o.redirect ? o.redirect.sec || 4 : Math.round((o.ms || 6000) / 1000);
    var left = total;
    if (o.redirect) {
      var fc = createElement("div", "mdf-fc", fb, "");

      var say = function () {
        fc.textContent = "Tự động về trang chủ sau " + left + " giây…";
      };
      say();

      var go = function () {
        clearInterval(timer);
        location.href = o.redirect.url || "/";
      };
      var fa = createElement("div", "mdf-fa", fb);
      var b = createElement("button", "", fa, "Về trang chủ ngay");
      b.type = "button";
      b.onclick = go;
      timer = setInterval(function () {
        left--;
        if (left <= 0) {
          go();
        } else {
          say();
        }
      }, 1000);
    } else if (o.actions && o.actions.length) {
      var fa2 = createElement("div", "mdf-fa", fb);
      o.actions.forEach(function (a, i) {
        var l = createElement("a", i ? "o" : "", fa2, a.t);
        l.href = a.href;
      });
    }
    if (!o.redirect) {
      timer = setTimeout(close, total * 1000);
    }
    var x = createElement("button", "mdf-fx", d, "×");
    x.type = "button";
    x.setAttribute("aria-label", "Đóng");
    x.onclick = function () {
      if (o.redirect) {
        clearInterval(timer);
      }
      close();
    };
    var p = createElement("div", "mdf-fp", d);
    var i = createElement("i", "", p);
    i.style.animationDuration = total + "s";
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        d.classList.add("mdf-in");
      });
    });
    return {
      close: close,
    };
  }
  window.MD_FLASH = {
    show: show,
  };
  try {
    var f = sessionStorage.getItem("md-flash");
    if (f) {
      sessionStorage.removeItem("md-flash");

      var go = function () {
        show(JSON.parse(f));
      };
      if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", go);
      } else {
        setTimeout(go, 400);
      }
    }
  } catch (error) {
    console.debug("Không khôi phục được thông báo sau chuyển trang", error?.name);
  }
})();
