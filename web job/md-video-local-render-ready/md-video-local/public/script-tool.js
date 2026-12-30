/* Công cụ sáng tạo kịch bản — chạy hoàn toàn trên trình duyệt, không gọi AI bên ngoài.
   API: MDScript.GOALS / STYLES / AUDS / make(opts) / html(res) / text(res) */
(function () {
  var randomItem = function (a) {
    return a[Math.floor(Math.random() * a.length)];
  };

  var shuffle = function (a) {
    return a
      .map(function (v) {
        return [Math.random(), v];
      })
      .sort(function (x, y) {
        return x[0] - y[0];
      })
      .map(function (x) {
        return x[1];
      });
  };

  var pick = function (a, n) {
    return shuffle(a).slice(0, n);
  };

  var fill = function (s, c) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return c[k] != null ? c[k] : m;
    });
  };

  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      }[c];
    });
  };

  var slug = function (s) {
    return String(s)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "");
  };

  /* ---------- Mục tiêu: hook + 5 phân cảnh giữa ([tên, hình ảnh, lời thoại]) ---------- */
  var GOALS = {
 "brand": {
  "l": "Giới thiệu cặp đôi",
  "tag": [
   "codauchure",
   "thiepmoivideo"
  ],
  "hooks": [
   "Xin giới thiệu: {x}, hai nhân vật chính của ngày vui.",
   "Trước khi mời cưới, {x} muốn kể bạn nghe đôi điều.",
   "Một cái tên, hai con người: {x}."
  ],
  "mid": [
   [
    "Bối cảnh",
    "Toàn cảnh nơi hai người hay hẹn hò",
    "Mọi chuyện của {x} bắt đầu ở đây."
   ],
   [
    "Giới thiệu",
    "Cô dâu chú rể nhìn vào máy, mỉm cười",
    "Chào mọi người, tụi mình là {x}."
   ],
   [
    "Cô dâu",
    "Cận cảnh cô dâu, ánh sáng mềm",
    "Anh ấy là người … (một câu thật lòng)"
   ],
   [
    "Chú rể",
    "Cận cảnh chú rể, nhìn về phía cô dâu",
    "Cô ấy là người … (một câu thật lòng)"
   ],
   [
    "Chung đôi",
    "Hai người nắm tay, quay chậm",
    "Chữ nổi: ngày và nơi tổ chức"
   ]
  ],
  "list": [
   "Chốt ngày, giờ, địa điểm cần hiện trong video",
   "Chuẩn bị hai bộ trang phục đồng điệu",
   "Mỗi người nghĩ sẵn một câu về người kia"
  ]
 },
 "promo": {
  "l": "Ưu đãi mùa cưới",
  "tag": [
   "uudaicuoi",
   "muacuoi"
  ],
  "hooks": [
   "Mùa cưới này, Hoaky STUDIO gửi đến hai bạn {offer}.",
   "Đang chọn ekip quay cưới? Đừng bỏ lỡ {offer}."
  ],
  "mid": [
   [
    "Bối cảnh",
    "Cặp đôi đang lên kế hoạch cưới",
    "Chuẩn bị cưới có quá nhiều thứ phải lo?"
   ],
   [
    "Ưu đãi",
    "Khung ưu đãi rõ ràng giữa màn hình",
    "{offer}, áp dụng đến ngày …"
   ],
   [
    "Đi kèm",
    "Cận cảnh sản phẩm bàn giao",
    "Gói gồm những hạng mục …"
   ],
   [
    "Tham khảo",
    "Trích đoạn phim cưới đã thực hiện (được cho phép)",
    "Xem thử thước phim tụi mình đã dựng"
   ],
   [
    "Hạn đăng ký",
    "Lịch đánh dấu ngày hết hạn",
    "Nhận đến hết ngày …"
   ]
  ],
  "list": [
   "Chốt nội dung, hạn và điều kiện ưu đãi",
   "Chỉ dùng phim đã được cặp đôi cho phép"
  ]
 },
 "product": {
  "l": "Teaser phim cưới",
  "tag": [
   "phimcuoi",
   "weddingteaser"
  ],
  "hooks": [
   "30 giây của ngày {x} chờ đợi bấy lâu.",
   "Khoảnh khắc {x} nhìn thấy nhau lần đầu trong ngày cưới.",
   "Xem trước thước phim cưới của {x}."
  ],
  "mid": [
   [
    "Chuẩn bị",
    "Váy cưới, vest, nhẫn, hoa cưới",
    "Sáng hôm ấy, mọi thứ đã sẵn sàng."
   ],
   [
    "First look",
    "Chú rể quay lại nhìn cô dâu",
    "Giữ âm thanh thật, không lời bình"
   ],
   [
    "Nghi lễ",
    "Trao nhẫn, lễ gia tiên",
    "Câu hứa của hai người"
   ],
   [
    "Gia đình",
    "Ánh mắt cha mẹ, cái ôm",
    "Một câu chúc từ gia đình"
   ],
   [
    "Tiệc vui",
    "Nâng ly, tung hoa, cười lớn",
    "Chữ nổi: {x}"
   ]
  ],
  "list": [
   "Lập danh sách khoảnh khắc không thể bỏ lỡ",
   "Thu âm lời hứa bằng micro cài áo"
  ]
 },
 "tips": {
  "l": "Mẹo chuẩn bị cưới",
  "tag": [
   "meocuoi",
   "chuanbicuoi"
  ],
  "hooks": [
   "3 điều cô dâu chú rể hay quên trước ngày cưới.",
   "Đừng để ngày cưới rối chỉ vì thiếu bước này."
  ],
  "mid": [
   [
    "Vấn đề",
    "Bàn đầy giấy tờ, danh sách việc",
    "Càng gần ngày cưới càng dễ quên."
   ],
   [
    "Mẹo 1",
    "Số “1” lớn, lịch trình",
    "Chốt timeline sớm"
   ],
   [
    "Mẹo 2",
    "Danh sách người phụ trách",
    "Giao việc cho người thân"
   ],
   [
    "Mẹo 3",
    "Túi đồ dự phòng",
    "Chuẩn bị bộ cứu nguy"
   ],
   [
    "Tổng kết",
    "Checklist ba mẹo",
    "Lưu lại để làm theo nhé!"
   ]
  ],
  "list": [
   "Viết sẵn ba mẹo ngắn",
   "Chuẩn bị đạo cụ cho từng mẹo"
  ]
 },
 "review": {
  "l": "Cảm nhận sau ngày cưới",
  "tag": [
   "camnhancodau",
   "kyniemcuoi"
  ],
  "hooks": [
   "{x} nói gì khi xem lại phim cưới lần đầu?",
   "Lần đầu xem lại, {x} đã lặng đi một lúc."
  ],
  "mid": [
   [
    "Mở máy",
    "Cặp đôi ngồi cạnh nhau, mở phim",
    "Hai bạn hồi hộp không?"
   ],
   [
    "Phản ứng",
    "Cận gương mặt khi xem",
    "Giữ nguyên tiếng cười, tiếng nấc"
   ],
   [
    "Kỷ niệm",
    "Cảnh phim được nhắc đến",
    "Bạn thích khoảnh khắc nào nhất?"
   ],
   [
    "Trích lời",
    "Chữ lớn câu nói thật của cặp đôi",
    "Câu nói nổi bật"
   ],
   [
    "Lời kết",
    "Hai người nhìn vào máy",
    "Muốn nhắn gì cho ngày hôm đó?"
   ]
  ],
  "list": [
   "Xin phép cặp đôi trước khi đăng",
   "Không dựng sẵn câu trả lời"
  ]
 },
 "bts": {
  "l": "Hậu trường ngày cưới",
  "tag": [
   "hautruongcuoi",
   "behindthescenes"
  ],
  "hooks": [
   "Trước khi {x} bước ra, hậu trường bận rộn thế này.",
   "Những phút chưa ai thấy trong ngày cưới của {x}."
  ],
  "mid": [
   [
    "Sáng sớm",
    "Time-lapse nhà trai, nhà gái",
    "Một ngày dài bắt đầu."
   ],
   [
    "Trang điểm",
    "Cận tay chuyên viên, gương mặt cô dâu",
    "Sắp xong rồi nè"
   ],
   [
    "Trang trí",
    "Hoa, cổng cưới, bàn gia tiên",
    "Từng chi tiết được đặt vào chỗ"
   ],
   [
    "Khoảnh khắc vui",
    "Bạn bè đùa nghịch",
    "Không thiếu những phút cười bò"
   ],
   [
    "Sẵn sàng",
    "Cửa mở, cô dâu bước ra",
    "Đến giờ đẹp rồi!"
   ]
  ],
  "list": [
   "Xin phép người xuất hiện trong video",
   "Quay thêm chi tiết tay, hoa, nhẫn"
  ]
 },
 "beforeafter": {
  "l": "Trước – sau cô dâu",
  "tag": [
   "makeupcodau",
   "truocvasau"
  ],
  "hooks": [
   "Từ mặt mộc đến cô dâu của {x}.",
   "Một buổi sáng, một diện mạo cô dâu."
  ],
  "mid": [
   [
    "Trước",
    "Mặt mộc, góc máy cố định",
    "Buổi sáng của cô dâu"
   ],
   [
    "Trang điểm",
    "Time-lapse makeup và làm tóc",
    "Từng bước một"
   ],
   [
    "Chuyển cảnh",
    "Che ống kính bằng khăn voan",
    "Và…"
   ],
   [
    "Sau",
    "Cùng góc máy, váy cưới hoàn chỉnh",
    "Cô dâu đã sẵn sàng"
   ],
   [
    "Chú rể",
    "Phản ứng khi nhìn thấy",
    "Giữ nguyên âm thanh thật"
   ]
  ],
  "list": [
   "Giữ cùng góc và ánh sáng cho trước và sau",
   "Được cô dâu đồng ý trước khi quay mặt mộc"
  ]
 },
 "story": {
  "l": "Câu chuyện tình yêu",
  "tag": [
   "chuyentinhyeu",
   "lovestory"
  ],
  "hooks": [
   "Chuyện của {x} bắt đầu từ một ngày rất bình thường.",
   "{x} đã gặp nhau như thế nào?"
  ],
  "mid": [
   [
    "Lần đầu",
    "Ảnh cũ, địa điểm gặp nhau",
    "Lần đầu gặp, mình nghĩ …"
   ],
   [
    "Hẹn hò",
    "Video điện thoại cũ",
    "Những ngày đầu tiên"
   ],
   [
    "Thử thách",
    "Cảnh trầm, cận mặt người kể",
    "Có lúc tụi mình …"
   ],
   [
    "Cầu hôn",
    "Nhẫn, cái gật đầu",
    "Câu hỏi quan trọng nhất"
   ],
   [
    "Về chung nhà",
    "Hai người trong trang phục cưới",
    "Điều muốn nói với nhau: …"
   ]
  ],
  "list": [
   "Chuẩn bị ảnh, video cũ",
   "Mỗi người kể riêng rồi dựng xen kẽ"
  ]
 }
};

  /* ---------- Phong cách ---------- */
  var STYLES = {
    fun: {
      l: "Vui nhộn, bắt trend",
      hook: "Cắt nhanh, zoom bất ngờ, mặt hoặc vật thể áp sát camera",
      music: "Nhạc xu hướng nhịp nhanh 110–128 BPM, thêm hiệu ứng âm thanh hài",
      pace: "Cắt mỗi 1–2 giây, chữ pop-up, sticker vừa phải",
      cap: ["{x} chính thức “chốt đơn” nhau rồi nha!", "Cưới thôi! Mời cả nhà hóng ngày vui của {x}."],
    },
    lux: {
      l: "Sang trọng, tối giản",
      hook: "Cảnh tĩnh, bố cục đối xứng, ánh sáng mềm",
      music: "Piano, lo-fi hoặc cinematic nhẹ 70–90 BPM",
      pace: "Cắt chậm 3–4 giây, chuyển cảnh mượt, tông màu trầm ấm",
      cap: ["{x}. Một lời hứa, một đời bên nhau.", "Giữ trọn khoảnh khắc, kể mãi chuyện đôi mình."],
    },
    emo: {
      l: "Cảm xúc, kể chuyện",
      hook: "Cận cảnh ánh mắt hoặc chi tiết nhỏ, nhịp chậm",
      music: "Acoustic hoặc piano cảm xúc 60–80 BPM",
      pace: "Cắt theo câu nói, chừa khoảng lặng, màu phim ấm",
      cap: ["Cảm ơn vì đã đi cùng nhau đến hôm nay. {x}", "Ngày về chung một nhà của {x}."],
    },
    pro: {
      l: "Chuyên gia, đáng tin",
      hook: "Người nói nhìn thẳng camera, tiêu đề chữ rõ ràng",
      music: "Nhạc nền corporate nhẹ, âm lượng thấp để nghe rõ lời",
      pace: "Cắt 2–3 giây, chữ rõ ràng, số liệu hiển thị bằng đồ họa",
      cap: ["Kinh nghiệm chuẩn bị cưới từ Hoaky STUDIO.", "Chuẩn bị kỹ để ngày cưới trọn vẹn."],
    },
    dyn: {
      l: "Năng động, dồn dập",
      hook: "Chuỗi cắt 0,3 giây, chuyển động camera mạnh",
      music: "Electronic hoặc trap 125–140 BPM, có đoạn drop",
      pace: "Cắt 0,5–1,5 giây theo beat, zoom punch-in, rung nhẹ",
      cap: ["Đếm ngược đến ngày cưới của {x}!", "{x} lên xe hoa, quẩy thôi!"],
    },
  };
  var AUDS = {"young": "bạn bè", "office": "đồng nghiệp", "parent": "gia đình hai bên", "owner": "họ hàng", "all": "khách mời"};
  var platforms = {
    TikTok: {
      r: "9:16 dọc · 1080×1920",
      v: true,
      tag: ["fyp", "xuhuong", "tiktokvietnam"],
      tips: [
        "Đặt chữ trong vùng an toàn, tránh nút bấm bên phải và phía dưới",
        "Phụ đề động, tối đa 2 dòng, 3–5 từ mỗi lần hiện",
        "Mở bằng cảnh đẹp nhất, không dùng intro logo dài",
        "Xuất 1080×1920, 30 fps, bitrate cao",
      ],
      list: "Quay dọc 9:16, chừa khoảng 15% mép trên và dưới cho giao diện ứng dụng",
    },
    Reels: {
      r: "9:16 dọc · 1080×1920",
      v: true,
      tag: ["reels", "reelsvietnam", "viral"],
      tips: [
        "Đặt chữ trong vùng an toàn, tránh nút bấm bên phải và phía dưới",
        "Phụ đề động, tối đa 2 dòng, 3–5 từ mỗi lần hiện",
        "Mở bằng cảnh đẹp nhất, không dùng intro logo dài",
        "Xuất 1080×1920, 30 fps",
      ],
      list: "Quay dọc 9:16, chừa khoảng 15% mép trên và dưới cho giao diện ứng dụng",
    },
    "YouTube Shorts": {
      r: "9:16 dọc · 1080×1920",
      v: true,
      tag: ["shorts", "youtubeshorts"],
      tips: [
        "Hook trong 2 giây đầu để giữ người xem",
        "Làm video lặp mượt: cuối nối liền về đầu",
        "Phụ đề rõ ràng vì nhiều người xem tắt tiếng",
        "Xuất 1080×1920, 30 fps",
      ],
      list: "Quay dọc 9:16, giữ chủ thể ở giữa khung hình",
    },
    YouTube: {
      r: "16:9 ngang · 1920×1080",
      v: false,
      tag: ["youtube", "videomarketing"],
      tips: [
        "Mở đầu không quá 15 giây, nêu rõ lợi ích của video",
        "Thêm chương (mốc thời gian) trong phần mô tả",
        "Thumbnail: khuôn mặt + 3–4 chữ lớn, tương phản cao",
        "Xuất 1920×1080, 30 fps",
      ],
      list: "Quay ngang 16:9, chuẩn bị ý tưởng thumbnail từ trước",
    },
    Facebook: {
      r: "4:5 hoặc 1:1 · 1080×1350",
      v: false,
      tag: ["facebookreels", "videomarketing"],
      tips: [
        "Bắt buộc có phụ đề vì phần lớn người xem tắt tiếng",
        "3 giây đầu phải có chuyển động rõ",
        "Xuất 4:5 hoặc 1:1 để chiếm nhiều diện tích bảng tin",
        "Gắn link đặt dịch vụ vào phần mô tả",
      ],
      list: "Chừa vùng an toàn cho chữ và thêm phụ đề cho mọi lời thoại",
    },
  };
  var CTAS = ["Mời bạn đến chung vui cùng {x}!", "Gửi một lời chúc cho {x} nhé.", "Lưu video này cho ngày cưới của bạn.", "Nhắn Zalo Hoaky STUDIO để được tư vấn."];
  var BEAT_AUDIO = [
    "Âm “whoosh” + nhạc vào nhịp ngay giây đầu",
    "Giảm nhạc 30% để nghe rõ lời",
    "Nhạc dâng dần, thêm hiệu ứng chuyển cảnh",
    "Cắt theo nhịp nhạc (beat)",
    "Nhạc lên cao trào, nhấn hiệu ứng chữ",
    "Giảm nhạc, nhấn câu chốt",
    "Âm báo “ting” + kết nhạc gọn",
  ];
  var WEIGHTS = [3, 5, 7, 7, 7, 6, 4];
  var SUBSET = {
    4: [0, 2, 5, 6],
    5: [0, 1, 3, 5, 6],
    7: [0, 1, 2, 3, 4, 5, 6],
  };
  var DUR = {
    15: {
      s: 15,
      k: 4,
      l: "15 giây",
    },
    30: {
      s: 30,
      k: 5,
      l: "30 giây",
    },
    60: {
      s: 60,
      k: 7,
      l: "60 giây",
    },
    long: {
      s: 240,
      k: 7,
      l: "3–5 phút",
    },
  };

  function formatDuration(t) {
    var m = Math.floor(t / 60);
    var s = t % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function timeline(duration, indices) {
    var weights = indices.map(function (i) {
      return WEIGHTS[i];
    });
    var sum = weights.reduce(function (a, b) {
      return a + b;
    }, 0);
    var step = duration.s > 60 ? 5 : 1;
    var elapsed = 0;
    var ranges = [];
    weights.forEach(function (w, n) {
      var end =
        n === weights.length - 1
          ? duration.s
          : Math.max(
              elapsed + step,
              Math.round((duration.s * (elapsed / duration.s + w / sum)) / step) * step,
            );
      if (end > duration.s) {
        end = duration.s;
      }
      ranges.push(
        duration.s > 60
          ? formatDuration(elapsed) + " – " + formatDuration(end)
          : elapsed + "–" + end + " giây",
      );
      elapsed = end;
    });
    return ranges;
  }

  function make(options) {
    options = options || {};
    var goal = GOALS[options.goal] || GOALS.brand;
    var style = STYLES[options.style] || STYLES.fun;
    var platform = platforms[options.platform] || platforms.TikTok;
    var duration = DUR[options.dur] || DUR["30"];
    var subject = (options.brand || "").trim() || "cô dâu & chú rể";
    var offer = (options.offer || "").trim() || "ưu đãi hiện có";
    var audience = AUDS[options.aud] || AUDS.all;
    var context = {
      x: subject,
      offer: offer,
      aud: audience,
    };
    var hooks = pick(goal.hooks, 3).map(function (h) {
      return fill(h, context);
    });
    var ctas = pick(CTAS, 3).map(function (h) {
      return fill(h, context);
    });
    var indices = SUBSET[duration.k];
    var middle = goal.mid.map(function (m) {
      return m.map(function (v) {
        return fill(v, context);
      });
    });
    var beats = [["Mở đầu", style.hook, "Chữ lớn trong 3 giây đầu: “" + hooks[0] + "”"]]
      .concat(middle)
      .concat([
        [
          "Kêu gọi hành động",
          "Logo + thông tin liên hệ (Zalo / SĐT), mũi tên hoặc nút chỉ vào",
          "“" + ctas[0] + "”",
        ],
      ]);
    var times = timeline(duration, indices);
    var scenes = indices.map(function (i, n) {
      return {
        no: n + 1,
        t: times[n],
        name: beats[i][0],
        v: beats[i][1],
        l: beats[i][2],
        a: BEAT_AUDIO[i],
      };
    });
    var tags = ["#" + slug(subject === "cô dâu & chú rể" ? goal.l : subject)]
      .concat(
        goal.tag.map(function (t) {
          return "#" + t;
        }),
        platform.tag.map(function (t) {
          return "#" + t;
        }),
      )
      .filter(function (v, i, a) {
        return v.length > 1 && a.indexOf(v) === i;
      });
    var warn = "";
    if (platform.v && options.dur === "long") {
      warn =
        "Nền tảng video dọc nên giữ dưới 60 giây. Với kịch bản dài, hãy cắt thành series 3–5 video ngắn, mỗi video một ý chính.";
    } else if (options.platform === "YouTube" && duration.s <= 30) {
      warn =
        "YouTube dài phù hợp với video từ 3 phút. Với video ngắn, hãy chọn YouTube Shorts.";
    }
    return {
      title: goal.l + " · " + subject,
      specs: [options.platform || "TikTok", platform.r, duration.l, style.l],
      warn: warn,
      hooks: hooks,
      scenes: scenes,
      caption: fill(randomItem(style.cap), context),
      tags: tags.slice(0, 8),
      ctas: ctas,
      music: style.music,
      pace: style.pace,
      list: goal.list.concat([
        platform.list,
        "Dùng micro cài áo hoặc quay nơi yên tĩnh để âm thanh sạch",
      ]),
      tips: platform.tips,
      note:
        "Mục tiêu: " +
        goal.l +
        " · Nền tảng: " +
        (options.platform || "TikTok") +
        " · Thời lượng: " +
        duration.l +
        " · Phong cách: " +
        style.l +
        " · Hook: " +
        hooks[0],
    };
  }

  function html(r) {
    var li = function (a) {
      return (
        "<ul>" +
        a
          .map(function (v) {
            return "<li>" + esc(v) + "</li>";
          })
          .join("") +
        "</ul>"
      );
    };

    var sec = function (t, b) {
      return '<section class="sc"><h4>' + t + "</h4>" + b + "</section>";
    };
    return (
      '<div class="sc-head"><h3>' +
      esc(r.title) +
      '</h3><div class="sc-chips">' +
      r.specs
        .map(function (s) {
          return "<span>" + esc(s) + "</span>";
        })
        .join("") +
      "</div>" +
      (r.warn ? '<p class="sc-warn">' + esc(r.warn) + "</p>" : "") +
      "</div>" +
      sec(
        "Hook (3 giây đầu) — chọn 1 trong 3",
        '<ol class="sc-hooks">' +
          r.hooks
            .map(function (h) {
              return "<li>" + esc(h) + "</li>";
            })
            .join("") +
          "</ol>",
      ) +
      sec(
        "Kịch bản phân cảnh",
        '<div class="sc-tw"><table class="sc-t"><thead><tr><th>Cảnh</th><th>Thời gian</th><th>Hình ảnh / góc quay</th><th>Lời thoại / chữ trên màn hình</th><th>Âm thanh</th></tr></thead><tbody>' +
          r.scenes
            .map(function (s) {
              return (
                '<tr><td data-l="Cảnh"><b>' +
                s.no +
                "</b><small>" +
                esc(s.name) +
                '</small></td><td data-l="Thời gian">' +
                esc(s.t) +
                '</td><td data-l="Hình ảnh">' +
                esc(s.v) +
                '</td><td data-l="Lời thoại">' +
                esc(s.l) +
                '</td><td data-l="Âm thanh">' +
                esc(s.a) +
                "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table></div>",
      ) +
      '<div class="sc-2">' +
      sec(
        "Caption đăng bài",
        "<p>" + esc(r.caption) + '</p><p class="sc-tags">' + esc(r.tags.join(" ")) + "</p>",
      ) +
      sec("Gợi ý lời kêu gọi (CTA)", li(r.ctas)) +
      "</div>" +
      '<div class="sc-2">' +
      sec(
        "Nhạc & nhịp dựng",
        "<p><b>Nhạc:</b> " +
          esc(r.music) +
          "</p><p><b>Nhịp dựng:</b> " +
          esc(r.pace) +
          "</p>",
      ) +
      sec("Checklist chuẩn bị quay", li(r.list)) +
      "</div>" +
      sec("Mẹo dựng theo nền tảng", li(r.tips))
    );
  }

  function text(r) {
    var L = [r.title, r.specs.join(" · "), ""];
    if (r.warn) {
      L.push("Lưu ý: " + r.warn, "");
    }
    L.push("HOOK (chọn 1):");
    r.hooks.forEach(function (h, i) {
      L.push(" " + (i + 1) + ". " + h);
    });
    L.push("", "PHÂN CẢNH:");
    r.scenes.forEach(function (s) {
      L.push(
        s.no + ". [" + s.t + "] " + s.name,
        "   Hình ảnh: " + s.v,
        "   Lời thoại: " + s.l,
        "   Âm thanh: " + s.a,
      );
    });
    L.push("", "CAPTION: " + r.caption, "HASHTAG: " + r.tags.join(" "), "", "CTA:");
    r.ctas.forEach(function (h) {
      L.push(" - " + h);
    });
    L.push("", "NHẠC: " + r.music, "NHỊP DỰNG: " + r.pace, "", "CHECKLIST QUAY:");
    r.list.forEach(function (h) {
      L.push(" - " + h);
    });
    L.push("", "MẸO DỰNG:");
    r.tips.forEach(function (h) {
      L.push(" - " + h);
    });
    return L.join("\n");
  }
  window.MDScript = {
    GOALS: GOALS,
    STYLES: STYLES,
    AUDS: AUDS,
    PLATFORMS: Object.keys(platforms),
    DUR: DUR,
    make: make,
    html: html,
    text: text,
  };
})();
