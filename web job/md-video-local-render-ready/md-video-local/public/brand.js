/* Thương hiệu động: logo website + cấu hình intro, lấy từ /api/branding (admin đổi được). */
(function () {
  var DEF = { logo: "/assets/logo.webp", intro: { type: "video", src: "/assets/logo-intro.mp4" }, introEnabled: true, introOnce: false, introSeconds: 3, siteName: "Hoaky STUDIO", v: 0 };
  var KEY = "md-brand", B = window.MD_BRAND = { data: DEF };

  var T0 = null;
  function name(d) {
    var n = (d.siteName || DEF.siteName).trim(), up = n.toLocaleUpperCase("vi"), w = n.split(/\s+/);
    if (T0 === null && document.title) T0 = document.title;
    if (T0) document.title = T0.replace(/Hoaky STUDIO/g, n);
    var og = document.querySelector('meta[property="og:title"]');
    if (og) { if (!og.dataset.t0) og.dataset.t0 = og.content; og.content = og.dataset.t0.replace(/Hoaky STUDIO/g, n); }
    var els = document.querySelectorAll("[data-site-name]");
    for (var i = 0; i < els.length; i++) {
      var e = els[i], m = e.getAttribute("data-site-name");
      if (m === "upper") e.textContent = up;
      else if (m === "first") e.textContent = w[0].toLocaleUpperCase("vi");
      else if (m === "split") { e.textContent = ""; var b = document.createElement("b"); b.textContent = w[0].toLocaleUpperCase("vi"); e.appendChild(b); if (w.length > 1) e.appendChild(document.createTextNode(" " + w.slice(1).join(" ").toLocaleUpperCase("vi"))); }
      else e.textContent = n;
    }
  }
  function paint(d) {
    var imgs = document.querySelectorAll("img[data-logo]");
    for (var i = 0; i < imgs.length; i++) if (imgs[i].getAttribute("src") !== d.logo) imgs[i].src = d.logo;
    if (!document.head) return;
    name(d);
    var l = document.querySelector('link[rel~="icon"]');
    if (!l) { l = document.createElement("link"); l.rel = "icon"; document.head.appendChild(l); }
    l.removeAttribute("type");
    if (l.getAttribute("href") !== d.logo) l.href = d.logo;
  }
  function cached() { try { return JSON.parse(localStorage.getItem(KEY)) } catch (e) { return null } }
  function load() {
    return fetch("/api/branding", { cache: "no-store" })
      .then(function (r) { if (!r.ok) throw 0; return r.json() })
      .then(function (d) { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch (e) {} return d })
      .catch(function () { return cached() || DEF })
      .then(function (d) { B.data = d; paint(d); return d });
  }
  B.refresh = function () { B.ready = load(); return B.ready };
  B.paint = paint;
  // Khung logo cố định: ảnh tỉ lệ nào cũng lấp đầy khung vuông bo góc.
  var st = document.createElement("style");
  st.textContent = "html body img[data-logo]{width:44px!important;height:44px!important;object-fit:cover!important;border-radius:12px!important;flex:none}html body .sb .lg img[data-logo]{width:72px!important;height:72px!important;border-radius:18px!important}html body #intro .ib img[data-logo]{width:200px!important;height:200px!important;border-radius:36px!important}";
  document.head.appendChild(st);
  B.ready = load();
  function early() { var c = cached(); if (c) paint(c) }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { early(); paint(B.data) });
  else { early(); paint(B.data) }
})();
