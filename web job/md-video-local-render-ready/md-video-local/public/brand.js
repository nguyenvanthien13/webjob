/* Thương hiệu động: logo website + cấu hình intro, lấy từ /api/branding (admin đổi được). */
(function () {
  var defaults = {
    logo: "/assets/logo.webp",
    intro: {
      type: "video",
      src: "/assets/logo-intro.mp4",
    },
    introEnabled: true,
    introOnce: false,
    introSeconds: 3,
    siteName: "Hoaky STUDIO",
    v: 0,
  };
  var cacheKey = "md-brand";
  var branding = { data: defaults };
  window.MD_BRAND = branding;
  var originalTitle = null;

  function applySiteName(settings) {
    var siteName = (settings.siteName || defaults.siteName).trim();
    var uppercaseName = siteName.toLocaleUpperCase("vi");
    var words = siteName.split(/\s+/);
    if (originalTitle === null && document.title) {
      originalTitle = document.title;
    }
    if (originalTitle) {
      document.title = originalTitle.replace(/Hoaky STUDIO/g, siteName);
    }
    var og = document.querySelector('meta[property="og:title"]');
    if (og) {
      if (!og.dataset.t0) {
        og.dataset.t0 = og.content;
      }
      og.content = og.dataset.t0.replace(/Hoaky STUDIO/g, siteName);
    }
    var elements = document.querySelectorAll("[data-site-name]");
    for (var i = 0; i < elements.length; i++) {
      var e = elements[i];
      var m = e.getAttribute("data-site-name");
      if (m === "upper") {
        e.textContent = uppercaseName;
      } else if (m === "first") {
        e.textContent = words[0].toLocaleUpperCase("vi");
      } else if (m === "split") {
        e.textContent = "";
        var b = document.createElement("b");
        b.textContent = words[0].toLocaleUpperCase("vi");
        e.appendChild(b);
        if (words.length > 1) {
          e.appendChild(
            document.createTextNode(" " + words.slice(1).join(" ").toLocaleUpperCase("vi")),
          );
        }
      } else {
        e.textContent = siteName;
      }
    }
  }

  function applyBranding(settings) {
    var images = document.querySelectorAll("img[data-logo]");
    for (var i = 0; i < images.length; i++) {
      if (images[i].getAttribute("src") !== settings.logo) {
        images[i].src = settings.logo;
      }
    }
    if (!document.head) {
      return;
    }
    applySiteName(settings);
    var l = document.querySelector('link[rel~="icon"]');
    if (!l) {
      l = document.createElement("link");
      l.rel = "icon";
      document.head.appendChild(l);
    }
    l.removeAttribute("type");
    if (l.getAttribute("href") !== settings.logo) {
      l.href = settings.logo;
    }
  }

  function cached() {
    try {
      return JSON.parse(localStorage.getItem(cacheKey));
    } catch (e) {
      return null;
    }
  }

  function load() {
    return fetch("/api/branding", {
      cache: "no-store",
    })
      .then(function (r) {
        if (!r.ok) {
          throw 0;
        }
        return r.json();
      })
      .then(function (settings) {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(settings));
        } catch (error) {
          console.debug("Không lưu được bộ nhớ đệm thương hiệu", error?.name);
        }
        return settings;
      })
      .catch(function () {
        return cached() || defaults;
      })
      .then(function (settings) {
        branding.data = settings;
        applyBranding(settings);
        return settings;
      });
  }
  branding.refresh = function () {
    branding.ready = load();
    return branding.ready;
  };
  branding.paint = applyBranding;
  // Khung logo cố định: ảnh tỉ lệ nào cũng lấp đầy khung vuông bo góc.
  const logoStyles = document.createElement("style");
  logoStyles.textContent = `
    html body img[data-logo] {
      width: 44px !important;
      height: 44px !important;
      object-fit: cover !important;
      border-radius: 12px !important;
      flex: none;
    }

    html body .sb .lg img[data-logo] {
      width: 72px !important;
      height: 72px !important;
      border-radius: 18px !important;
    }

    html body #intro .ib img[data-logo] {
      width: 200px !important;
      height: 200px !important;
      border-radius: 36px !important;
    }
  `;
  document.head.appendChild(logoStyles);
  branding.ready = load();

  function applyCachedBranding() {
    var c = cached();
    if (c) {
      applyBranding(c);
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      applyCachedBranding();
      applyBranding(branding.data);
    });
  } else {
    applyCachedBranding();
    applyBranding(branding.data);
  }
})();
