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
    brand: {
      l: "Giới thiệu thương hiệu",
      tag: ["thuonghieu", "gioithieu"],
      hooks: [
        "Bạn có biết {x} đang làm điều này khác biệt?",
        "Đây là lý do khách quay lại {x} mỗi tuần.",
        "30 giây để hiểu {x} là ai và làm gì.",
        "Không phải nơi nào cũng làm được điều này như {x}…",
      ],
      mid: [
        [
          "Bối cảnh",
          "Toàn cảnh không gian, khách đang trải nghiệm",
          "{x} ra đời vì một lý do rất đơn giản…",
        ],
        [
          "Giới thiệu",
          "Chủ hoặc đại diện nói trực diện vào camera",
          "Xin chào, bọn mình là {x}, chuyên giúp {aud} …",
        ],
        [
          "Giá trị 1",
          "Cận cảnh quy trình làm việc, tay thao tác",
          "Giá trị 1: chất lượng — nêu một con số hoặc chi tiết cụ thể",
        ],
        [
          "Giá trị 2",
          "Đội ngũ làm việc, hậu trường gọn đẹp",
          "Giá trị 2: dịch vụ tận tâm — kể một câu chuyện nhỏ",
        ],
        [
          "Khoảnh khắc đỉnh",
          "Khách hài lòng hoặc thành phẩm, quay chậm",
          "Chữ nổi: lý do khách chọn {x}",
        ],
      ],
      list: [
        "Chuẩn bị logo/biển hiệu sạch đẹp để quay cận",
        "Dọn gọn không gian, ánh sáng đều",
        "Chọn người đại diện nói trước ống kính 10–15 giây",
      ],
    },
    promo: {
      l: "Quảng bá ưu đãi",
      tag: ["khuyenmai", "uudai", "sale"],
      hooks: [
        "Chỉ tuần này: {offer} dành riêng cho khách của {x}!",
        "Đừng bỏ lỡ: {offer} — số lượng có hạn.",
        "Mình vừa tìm ra cách tiết kiệm khi dùng dịch vụ của {x}.",
        "Còn đúng vài ngày để nhận {offer}.",
      ],
      mid: [
        [
          "Bối cảnh",
          "Cảnh đời thường: {aud} đang cần một giải pháp",
          "Bạn đang cần … nhưng ngại tốn kém?",
        ],
        [
          "Ưu đãi",
          "Khung ưu đãi lớn giữa màn hình, số % thật nổi",
          "{offer} — áp dụng đến hết ngày …",
        ],
        [
          "Giá trị kèm theo",
          "Cận cảnh sản phẩm hoặc dịch vụ được tặng thêm",
          "Còn được tặng thêm … (nêu quà hoặc combo)",
        ],
        [
          "Bằng chứng",
          "Ghép nhanh 3 khách thật đang dùng",
          "Đã có hơn … khách trải nghiệm và hài lòng",
        ],
        [
          "Hạn chót",
          "Đồng hồ đếm ngược, hiệu ứng nhấp nháy nhẹ",
          "Chỉ còn … suất, hết hạn ngày …",
        ],
      ],
      list: [
        "Chốt nội dung ưu đãi, hạn chót và điều kiện áp dụng",
        "Chuẩn bị quà hoặc dịch vụ tặng kèm để quay cận",
        "Thiết kế sẵn khung giá / số % nếu có",
      ],
    },
    product: {
      l: "Khoe sản phẩm / dịch vụ",
      tag: ["sanpham", "dichvu"],
      hooks: [
        "Xem {x} làm ra kết quả này trong 30 giây!",
        "Cận cảnh từng chi tiết ở {x} — mê không lối thoát.",
        "Bạn sẽ không tin đây là sản phẩm của {x}.",
        "Một ngày làm việc ở {x} trông như thế này.",
      ],
      mid: [
        [
          "Tổng quan",
          "Quay 360° hoặc lia ngang toàn bộ sản phẩm",
          "Giới thiệu nhanh: đây là … của {x}",
        ],
        ["Chi tiết 1", "Macro cận chất liệu và đường nét", "Điểm 1: chất liệu / kỹ thuật …"],
        ["Sử dụng", "Quay tay thao tác, tua nhanh (timelapse)", "Chỉ cần … bước là xong"],
        [
          "Chi tiết 2",
          "So sánh với hàng thông thường (không nêu tên ai)",
          "Điểm khác biệt nằm ở …",
        ],
        [
          "Kết quả",
          "Thành phẩm hoàn chỉnh, ánh sáng đẹp, quay chậm",
          "Chữ nổi: kết quả cuối cùng",
        ],
      ],
      list: [
        "Lau sạch sản phẩm, chọn nền gọn",
        "Quay 3 cỡ cảnh: toàn cảnh, trung cảnh, macro",
        "Quay thêm thao tác sử dụng thật",
      ],
    },
    tips: {
      l: "Chia sẻ mẹo",
      tag: ["meohay", "kienthuc"],
      hooks: [
        "3 mẹo về {x} mà ít người biết",
        "Sai lầm số 1 khi chọn {x} (ai cũng mắc)",
        "Làm đúng 3 bước này, {aud} sẽ khác ngay.",
        "Người trong nghề {x} bật mí: đừng làm điều này!",
      ],
      mid: [
        [
          "Vấn đề",
          "Cảnh minh họa sai lầm phổ biến",
          "Hầu hết mọi người đang làm sai ở chỗ …",
        ],
        [
          "Mẹo 1",
          "Một cảnh riêng, số “1” thật lớn, thao tác rõ",
          "Mẹo 1: … (một câu, dưới 8 từ)",
        ],
        ["Mẹo 2", "Cảnh thứ hai, chuyển bằng cắt nhanh", "Mẹo 2: …"],
        [
          "Mẹo 3",
          "Cảnh thứ ba, thêm biểu tượng hoặc hiệu ứng nhấn",
          "Mẹo 3 (đắt giá nhất): …",
        ],
        ["Tổng kết", "Màn hình tóm tắt 3 mẹo dạng checklist", "Lưu lại để làm theo nhé!"],
      ],
      list: [
        "Viết sẵn 3 mẹo, mỗi mẹo không quá 8 từ",
        "Chuẩn bị đạo cụ minh họa cho từng mẹo",
        "Quay mỗi mẹo thành một cảnh riêng",
      ],
    },
    review: {
      l: "Review & phản hồi khách hàng",
      tag: ["review", "phanhoikhachhang"],
      hooks: [
        "Khách nói gì sau khi dùng {x}?",
        "Nghe khách kể về lần đầu đến {x}.",
        "Từng nghi ngờ… nhưng kết quả khiến chị ấy bất ngờ.",
        "{x} qua lời kể của chính khách hàng.",
      ],
      mid: [
        [
          "Giới thiệu khách",
          "Khách tự giới thiệu ngắn (đã xin phép)",
          "Trước khi dùng, bạn từng lo điều gì?",
        ],
        [
          "Trải nghiệm",
          "Cảnh khách đang trải nghiệm, cười tự nhiên",
          "Cảm nhận đầu tiên của bạn là gì?",
        ],
        [
          "Kết quả",
          "Cận cảnh kết quả, khách nhìn vào gương hoặc sản phẩm",
          "Điều làm bạn hài lòng nhất?",
        ],
        [
          "Trích dẫn",
          "Chữ lớn trích câu hay nhất + ảnh chụp tin nhắn phản hồi",
          "Câu nói nổi bật của khách (hiện thành chữ)",
        ],
        ["Khuyến nghị", "Khách nhìn thẳng camera, nền mờ", "Bạn sẽ giới thiệu {x} cho ai?"],
      ],
      list: [
        "Xin phép khách bằng tin nhắn trước khi đăng",
        "Chọn góc quay yên tĩnh, tránh tiếng ồn",
        "Chuẩn bị 3 câu hỏi gợi mở, không dẫn đáp án",
      ],
    },
    bts: {
      l: "Hậu trường",
      tag: ["hautruong", "behindthescenes"],
      hooks: [
        "Hậu trường ở {x} mà khách ít khi được thấy.",
        "Một ngày bận rộn của đội {x}.",
        "Chuyện gì xảy ra sau cánh cửa của {x}?",
        "Từ nguyên liệu đến thành phẩm tại {x}.",
      ],
      mid: [
        [
          "Mở cửa",
          "Cảnh mở cửa hoặc chuẩn bị đầu ngày, timelapse",
          "Sáng sớm, {x} bắt đầu một ngày mới.",
        ],
        [
          "Chuẩn bị",
          "Cận cảnh dụng cụ, nguyên liệu, tay thao tác",
          "Mọi thứ được chuẩn bị kỹ trước khi đón khách",
        ],
        [
          "Con người",
          "Đội ngũ làm việc, vài khoảnh khắc đời thường vui vẻ",
          "Gặp những người đứng sau {x}",
        ],
        [
          "Khoảnh khắc vui",
          "Cảnh hài hước, NG, bất ngờ nhỏ",
          "Đôi khi cũng có chút hỗn loạn!",
        ],
        ["Hoàn thiện", "Thành phẩm cuối ngày, ánh đèn ấm", "Và đây là thành quả của cả ngày"],
      ],
      list: [
        "Quay tự nhiên, không cần dàn dựng quá nhiều",
        "Quay thêm B-roll: tay, dụng cụ, biển hiệu",
        "Xin phép nhân viên xuất hiện trong video",
      ],
    },
    beforeafter: {
      l: "Trước – sau",
      tag: ["truocvasau", "beforeafter"],
      hooks: [
        "Trước và sau khi đến {x}: khác biệt không tưởng!",
        "Thay đổi chỉ sau một buổi tại {x}.",
        "Bạn đoán xem đây có phải cùng một người, cùng một nơi?",
        "Kết quả sau … ngày dùng {x}.",
      ],
      mid: [
        ["Trước", "Cảnh “trước” rõ ràng, góc máy cố định", "Đây là hiện trạng ban đầu"],
        ["Quá trình", "Timelapse quá trình xử lý, thực hiện", "{x} bắt tay vào làm"],
        [
          "Chuyển cảnh",
          "Chuyển bằng hiệu ứng vuốt hoặc che tay (match cut)",
          "Chữ: Và kết quả là…",
        ],
        [
          "Sau",
          "Cùng góc máy với cảnh “trước”, ánh sáng đẹp",
          "Chữ nổi: Sau khi làm tại {x}",
        ],
        [
          "So sánh",
          "Màn hình chia đôi: trước | sau",
          "Nhìn lại sự khác biệt — bạn thấy sao?",
        ],
      ],
      list: [
        "Cố định chân máy, cùng góc và ánh sáng cho trước/sau",
        "Quay đủ cảnh “trước” trước khi bắt đầu",
        "Chụp thêm ảnh tĩnh làm khung so sánh",
      ],
    },
    story: {
      l: "Kể chuyện thương hiệu",
      tag: ["cauchuyen", "storytelling"],
      hooks: [
        "Câu chuyện đằng sau {x} bắt đầu từ một ngày rất bình thường.",
        "Mình suýt bỏ cuộc trước khi có {x}.",
        "Vì sao {x} ra đời?",
        "Một lần khách nói với {x} điều này, và mọi thứ thay đổi.",
      ],
      mid: [
        ["Khởi đầu", "Ảnh hoặc video cũ, màu hoài niệm", "Ngày đầu tiên, mọi thứ chỉ có …"],
        [
          "Khó khăn",
          "Cảnh trầm, nhạc chậm, cận mặt người kể",
          "Có lúc tưởng chừng bỏ cuộc vì …",
        ],
        ["Bước ngoặt", "Ánh sáng sáng dần, nhịp nhạc chuyển", "Cho đến khi …"],
        ["Hiện tại", "Cảnh {x} hôm nay, khách đông, nụ cười", "Hôm nay, {x} đã …"],
        [
          "Thông điệp",
          "Người kể nhìn thẳng camera, nền mờ",
          "Điều mình muốn nhắn gửi {aud}: …",
        ],
      ],
      list: [
        "Chuẩn bị ảnh hoặc video cũ có ý nghĩa",
        "Viết sẵn lời kể 6–8 câu ngắn",
        "Quay lời kể nhiều lần, chọn bản tự nhiên nhất",
      ],
    },
  };

  /* ---------- Phong cách ---------- */
  var STYLES = {
    fun: {
      l: "Vui nhộn, bắt trend",
      hook: "Cắt nhanh, zoom bất ngờ, mặt hoặc vật thể áp sát camera",
      music: "Nhạc xu hướng nhịp nhanh 110–128 BPM, thêm hiệu ứng âm thanh hài",
      pace: "Cắt mỗi 1–2 giây, chữ pop-up, sticker vừa phải",
      cap: [
        "{x} vừa làm điều này và cả team “đứng hình”! Xem hết video để biết nhé.",
        "Ai cũng hỏi: “{x} làm sao được vậy?” — Đây, bí quyết đây!",
        "Không xem hơi phí! {x} + {offer} = đáng thử.",
      ],
    },
    lux: {
      l: "Sang trọng, tối giản",
      hook: "Cảnh tĩnh, bố cục đối xứng, ánh sáng mềm",
      music: "Piano, lo-fi hoặc cinematic nhẹ 70–90 BPM",
      pace: "Cắt chậm 3–4 giây, chuyển cảnh mượt, tông màu trầm ấm",
      cap: [
        "{x} — tinh tế trong từng chi tiết.",
        "Chất lượng nói lên tất cả. Trải nghiệm {x} hôm nay.",
        "Một khoảnh khắc nhỏ, một chuẩn mực lớn tại {x}.",
      ],
    },
    emo: {
      l: "Cảm xúc, kể chuyện",
      hook: "Cận cảnh ánh mắt hoặc chi tiết nhỏ, nhịp chậm",
      music: "Acoustic hoặc piano cảm xúc 60–80 BPM",
      pace: "Cắt theo câu nói, chừa khoảng lặng, màu phim ấm",
      cap: [
        "Có những điều chỉ khi trải qua mới hiểu. Cảm ơn bạn đã đồng hành cùng {x}.",
        "Mỗi khách hàng là một câu chuyện. Đây là câu chuyện của {x}.",
        "Cảm ơn vì đã tin tưởng {x}. Bọn mình sẽ cố gắng hơn mỗi ngày.",
      ],
    },
    pro: {
      l: "Chuyên gia, đáng tin",
      hook: "Người nói nhìn thẳng camera, tiêu đề chữ rõ ràng",
      music: "Nhạc nền corporate nhẹ, âm lượng thấp để nghe rõ lời",
      pace: "Cắt 2–3 giây, chữ rõ ràng, số liệu hiển thị bằng đồ họa",
      cap: [
        "{x} chia sẻ: những điều cần biết trước khi chọn dịch vụ.",
        "Làm đúng ngay từ đầu giúp bạn tiết kiệm thời gian và chi phí. Xem hướng dẫn từ {x}.",
        "Tổng hợp kinh nghiệm thực tế từ đội ngũ {x}.",
      ],
    },
    dyn: {
      l: "Năng động, dồn dập",
      hook: "Chuỗi cắt 0,3 giây, chuyển động camera mạnh",
      music: "Electronic hoặc trap 125–140 BPM, có đoạn drop",
      pace: "Cắt 0,5–1,5 giây theo beat, zoom punch-in, rung nhẹ",
      cap: [
        "Làm ngay hôm nay! {offer} tại {x}.",
        "Nhanh tay — {x} đang có {offer}!",
        "Bắt nhịp cùng {x}: gọn, nhanh, chất.",
      ],
    },
  };
  var AUDS = {
    young: "giới trẻ",
    office: "dân văn phòng",
    parent: "các bậc phụ huynh",
    owner: "chủ doanh nghiệp nhỏ",
    all: "khách hàng của bạn",
  };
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
  var CTAS = [
    "Nhắn Zalo ngay để nhận tư vấn miễn phí.",
    "Lưu video này lại để dùng khi cần!",
    "Bình luận “MUỐN” để {x} gửi chi tiết cho bạn.",
    "Bấm theo dõi để xem thêm nội dung mới mỗi tuần.",
    "Chia sẻ cho người bạn đang cần xem điều này.",
    "Đặt lịch hôm nay để giữ ưu đãi.",
  ];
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
    var subject = (options.brand || "").trim() || "thương hiệu của bạn";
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
    var tags = ["#" + slug(subject === "thương hiệu của bạn" ? goal.l : subject)]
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
