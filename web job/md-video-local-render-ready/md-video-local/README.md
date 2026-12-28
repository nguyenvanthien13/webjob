# Hoaky STUDIO

## Khởi chạy

1. `npm install && npm start` → http://localhost:3000 (trang đặt dịch vụ: /order.html, quản trị: /admin.html)
2. Trước lần chạy đầu, đặt `ADMIN_USER` và `ADMIN_PASS` trong môi trường triển khai. Nếu thiếu `ADMIN_PASS`, ứng dụng tạo mật khẩu tạm và in ra terminal một lần. Đổi mật khẩu sau khi đăng nhập. Biến môi trường chỉ có tác dụng khi chưa có `data/users.json`.
3. Triển khai thật: đặt `COOKIE_SECURE=1`, `TRUST_PROXY=1`, `HOST=0.0.0.0`, `SITE_URL=https://tenmien`, chạy sau Caddy (xem Caddyfile) để có HTTPS.
4. Dữ liệu: thư mục data/ (leads.json, users.json, content.json, audit.log, backup/ tự sao lưu mỗi ngày).

5. Quản lý sản phẩm: đăng nhập /admin.html bằng tài khoản admin, vào “Quản lý sản phẩm & media”, chọn ảnh (JPG/PNG/WebP, tối đa 8 MB) hoặc video (MP4/WebM/MOV, tối đa 35 MB), thêm tên/mô tả và đăng. Nội dung được lưu trong data/products.json và tệp media trong data/uploads/; mục “Sản phẩm & dự án” trên trang chủ tự tải nội dung mới. Chỉ admin được đăng/xóa.

7. Trang Dịch vụ: có 3 gói, mỗi gói hiển thị giá, thời lượng, chức năng (sửa trong `public/packages.js`) và khung “Sản phẩm tham khảo” chỉ gồm ảnh/video, khách không chỉnh sửa được. Thêm và xóa sản phẩm tham khảo chỉ làm ở /admin.html → “Quản lý sản phẩm & media”: chọn gói trước khi đăng, hoặc đổi gói bằng ô chọn trên từng mục; “Chỉ hiện ở trang chủ” nghĩa là không gán gói. Dữ liệu trong data/products.json (trường `pkg`: 0, 1, 2 hoặc rỗng). Chỉ tài khoản admin được thêm/xóa; staff không thấy mục này.

8. Giao diện (UI) theo thiết kế mới: nền tối kiểu điện ảnh, màu nhấn xanh chanh (#a3e635), tiêu đề in nghiêng viết hoa, dải phim ở đầu/cuối các khối. Gồm trang chủ (hero, chọn loại video, nội dung đã thực hiện, gói dịch vụ, quy trình, banner liên hệ), trang Dịch vụ, trang Đặt dịch vụ (/order.html) và trang quản trị (/admin.html, có thanh điều hướng bên trái). Đổi màu chủ đạo bằng cách thay mã #a3e635 trong 3 file public/*.html.


## Giao diện MD Pastel SaaS (bản redesign)

Bản cập nhật giao diện sử dụng lớp CSS bổ sung `public/md-redesign.css` cho cả ba trang:
- `/` — Trang chủ
- `/order.html` — Đặt dịch vụ
- `/admin.html` — Quản trị

Thiết kế mới dùng nền pastel `#F7F8FF`, tím chủ đạo `#6655F5`, xanh pastel và card kính mờ; typography phối Be Vietnam Pro, Inter, Outfit và Playfair Display. Lớp CSS chỉ thay đổi trình bày, không thay API, cấu trúc dữ liệu, đăng nhập/phân quyền, upload media, đơn hàng hoặc cài đặt nhạc intro.

### Chạy local

Yêu cầu Node.js 18 trở lên:

```bash
npm install
npm start
```

Mở `http://localhost:3000`. Dữ liệu runtime được lưu trong `data/` cạnh `server.js`; hãy giữ nguyên thư mục này khi cập nhật source để bảo toàn dữ liệu hiện có.

### Ghi chú triển khai

- `public/md-redesign.css` được nạp sau CSS cũ để giữ nguyên markup và logic tương tác hiện hữu.
- Google Fonts cần kết nối Internet; nếu không có mạng, trình duyệt tự dùng font dự phòng.
- Bản ZIP nguồn ban đầu không chứa thư mục dữ liệu `data/`; server sẽ tạo thư mục khi chạy lần đầu. Không chép đè thư mục `data/` trên máy chủ đang hoạt động.

## Trang người dùng dạng dashboard (mới)

- `/` (`public/index.html`): bảng điều khiển pastel theo thiết kế mới — thanh bên (Trang chủ, Dự án, Gói dịch vụ, Công cụ sáng tạo, Thư viện, Thanh toán, Cài đặt, Trợ giúp), tìm kiếm (Ctrl+K), thông báo, chế độ tối, thống kê nhanh, dự án gần đây, hoạt động gần đây, video nổi bật, gói dịch vụ và form nhận tư vấn.
- `/landing.html`: trang giới thiệu cũ (có intro logo).
- API công khai mới: `GET /api/public-stats` (thêm `?count=1` để tính lượt truy cập, mỗi IP tối đa 1 lần/30 phút) và `GET /api/activity` (hoạt động đã ẩn danh, không lộ tên/SĐT khách). Lượt truy cập lưu ở `data/visits.json`.

## Tài khoản: khách hàng, nhân viên, admin

- Khách tự đăng ký/đăng nhập ngay trên trang chủ (nút ở góc phải thanh trên). Vai trò `user` chỉ xem được đơn của mình ("Thanh toán → Đơn của tôi"); không vào được trang quản trị.
- Đơn gửi khi đang đăng nhập (form Nhận tư vấn hoặc /order.html) tự gắn với tài khoản. Biểu mẫu tự điền họ tên, SĐT, email.
- Admin vào /admin.html → "Tài khoản nhân viên & khách hàng": thêm staff/admin, đặt lại mật khẩu, xóa tài khoản. Staff mới phải đổi mật khẩu ở lần đăng nhập đầu. Không xóa được chính mình hoặc admin cuối cùng.
- API mới: `POST /api/register` (giới hạn 5 lần/giờ/IP), `GET /api/my-leads`, `DELETE /api/users/:u`, `POST /api/users/:u/reset`.

## Intro logo 3 giây & thư viện

- Khi vào `/`, trang phát video `public/assets/logo-intro.mp4` (3 giây, không tiếng) rồi tự vào giao diện; có nút "Bỏ qua", mỗi phiên trình duyệt chỉ phát một lần và bỏ qua nếu máy bật "giảm chuyển động". Từ bản cập nhật 03, logo/video intro đổi ngay trong /admin.html → “Logo & liên hệ” (không cần thay file). Nếu video lỗi, trang hiện logo động thay thế.
- Icon giao diện là bộ SVG nhúng sẵn trong `index.html` (không cần tải thêm). Thư viện có lọc theo loại, theo gói dịch vụ, sắp xếp và đếm số mục.

## Trung tâm làm việc (/hub.html)
Phân công, tiến độ, deadline, trao đổi, thanh toán, báo cáo, hỗ trợ, sao lưu. Kiểm tra quy trình: `node test-flow.js`.

## Bản cập nhật 01

- **Gói dịch vụ**: mục "Mẫu video" đổi thành "Gói dịch vụ" (`/#goi-dich-vu`, link cũ `#mau-video` vẫn chạy). Danh sách gói, giá, chức năng nằm ở `public/packages.js` và dùng chung cho trang chủ và `/order.html`.
- **Chọn tư vấn → `/order.html`**: mọi nút "Nhận tư vấn / Chọn gói / Bắt đầu ngay" chuyển sang trang đặt dịch vụ, tự chọn sẵn gói (`?pkg=`). Form tự điền họ tên, SĐT, email nếu khách đã đăng nhập. Popup tư vấn cũ đã bỏ.
- **Thư viện (`#thu-vien`)**: gồm cả ảnh/video đăng ở "Sản phẩm & media" lẫn "Ảnh / video đầu trang"; tự làm mới khi mở mục, khi quay lại tab và mỗi 60 giây; có nút "Làm mới", trạng thái đang tải/trống, nhãn "Mới". API `products`, `hero-media`, `activity` không còn bị cache.
- **Thanh thông báo cập nhật**: khi có video/ảnh mới (trong 7 ngày, chưa xem) trang chủ hiện thanh thông báo kèm ảnh thu nhỏ và nút "Xem ngay"; chuông thông báo hiển thị thumbnail. Ở admin, mọi `alert()` được thay bằng toast; khi đăng media có thanh tiến trình, ảnh xem trước và nút xem thư viện / trang chủ.
- **Công cụ sáng tạo kịch bản** (`public/script-tool.js`): 8 mục tiêu, 5 phong cách, 5 nền tảng, 4 mức thời lượng, đối tượng; xuất 3 hook, bảng phân cảnh theo thời gian, caption, hashtag, CTA, nhạc và nhịp dựng, checklist quay, mẹo dựng; có "Tạo lại", "Sao chép", "Nhờ MD dựng video này" (chuyển kịch bản sang order.html).
- **hub.html** dùng chung `public/md-ui.css` với trang chủ (sidebar, thẻ, nút, chế độ tối, toast).
- **Admin**: icon SVG (`public/icons.svg`) thay emoji; "Phiếu yêu cầu" dạng bảng cột: Mã phiếu | Khách hàng | Gói/nền tảng | Hạn & ngân sách | Trạng thái | Thao tác, bấm hàng để xem nội dung, tệp đính kèm, xử lý và lịch sử. Giao diện riêng ở `public/admin-ui.css`.

## Bản cập nhật 03

- **Đã xóa nhạc intro**: bỏ file `intro-music.mp3`, API `/api/intro-audio`, mục “Nhạc nền” ở admin và nút “Bật nhạc” ở trang giới thiệu. `data/intro-audio.json` cũ (nếu có) không còn được dùng, có thể xóa.
- **Admin → “Logo & liên hệ”** (chỉ admin):
  - *Logo website*: PNG/JPG/WebP ≤ 3 MB; áp dụng cho menu, đầu trang chủ / đặt dịch vụ / trung tâm làm việc / admin / trang giới thiệu và favicon. Nút “Về mặc định” trả lại `assets/logo.webp`.
  - *Logo chạy khi vào trang*: video MP4/WebM ≤ 15 MB hoặc ảnh PNG/JPG/WebP ≤ 5 MB; bật/tắt; thời gian chạy 1–8 giây (mặc định 3 giây); có xem thử. Mặc định phát mỗi lần vào trang chủ (có tùy chọn “chỉ phát 1 lần mỗi phiên”), có nút “Bỏ qua”. Mặc định vẫn là `assets/logo-intro.mp4`.
  - *Liên hệ nhanh*: Facebook, Messenger, Zalo, điện thoại + công tắc bật/tắt icon nổi. Ô nào để trống thì icon đó tự ẩn. Link được làm sạch ở server (chỉ http/https/tel; số Zalo tự đổi thành `zalo.me/số`).
  - API: `GET /api/branding` (công khai), `PUT /api/branding` (admin); dữ liệu ở `data/branding.json`, tệp ở `data/uploads/brand-*`. Branding được đưa vào sao lưu/khôi phục.
- **Icon liên hệ nổi ở trang chủ** (`public/contact-fab.js`): Facebook, Messenger, Zalo, Gọi ngay; hiệu ứng xuất hiện lần lượt, vòng sóng, lắc nhẹ icon Facebook, nhãn khi di chuột, thu gọn/mở rộng (nhớ lựa chọn), tôn trọng chế độ “giảm chuyển động”. Chân trang cũng tự lấy link từ admin. Trang `/order.html` có thêm link Facebook.
- **Gửi yêu cầu thành công** (`public/flash.js`): hiện thanh thông báo kèm mã phiếu, đếm ngược 4 giây rồi tự về trang chủ (có nút “Về trang chủ ngay”); trang chủ hiện lại thông báo kèm mã phiếu và bỏ qua intro. Nút gửi bị khóa trong lúc chờ để tránh gửi trùng.
- **CSV mới** (`GET /api/export.csv`, nút “Xuất CSV” ở admin, theo đúng bộ lọc đang chọn; hỗ trợ `?status=&pkg=&from=&to=&q=`):
  - Tiêu đề tiếng Việt, 24 cột: mã phiếu, ngày tạo, khách, SĐT, email, gói/dịch vụ, nền tảng, hạn khách cần, ngân sách, giá chốt, đã thanh toán, còn lại, trạng thái, tiến độ, nhân viên, deadline nội bộ, mã giảm giá, link mẫu, yêu cầu, số tệp, đánh giá, ghi chú nội bộ, cập nhật gần nhất, tài khoản khách.
  - Giờ Việt Nam `dd/MM/yyyy HH:mm`; trạng thái bằng tiếng Việt; SĐT dạng `0345 514 067` nên Excel không làm mất số 0; tiền là số thuần (VNĐ) để cộng/lọc được.
  - Có BOM UTF-8 + xuống dòng CRLF (mở thẳng bằng Excel, Google Sheets); tên tệp `md-video_phieu-yeu-cau_YYYY-MM-DD.csv`; chống công thức độc hại (ô bắt đầu bằng `= + - @` được thêm dấu `'`).

## Bản cập nhật 04

- **Đã xóa nút mạng xã hội nổi dạng chữ** (Zalo / Facebook / Messenger / Gọi điện ở góc phải trang chủ và trang đặt dịch vụ). Chỉ còn các icon liên hệ tròn (`public/contact-fab.js`), vẫn đổi/ẩn được trong admin → “Logo & liên hệ”.
- **Đổi tên website** ở admin → “Logo & liên hệ” → “Tên & logo website” (tối đa 60 ký tự). Tên áp dụng cho menu, đầu trang, tiêu đề tab, chân trang, admin và trang giới thiệu. Lưu tại `data/branding.json` (`siteName`).
- **Sửa intro không chạy**: trước đây intro chỉ phát 1 lần mỗi phiên và bị bỏ qua nếu máy bật “giảm chuyển động”. Nay mặc định phát mỗi lần vào trang chủ và không còn bị chặn bởi “giảm chuyển động”. Có công tắc “Chỉ phát 1 lần mỗi phiên” trong admin. Sau khi gửi yêu cầu và tự về trang chủ, intro được bỏ qua một lần.

## Bản cập nhật 05 (kiểm thử & sửa lỗi)

- **Thông báo "Gửi yêu cầu thành công" ở `/order.html`**: trước đây nút "×" bị CSS nút toàn trang kéo giãn 100% nên khung thông báo vỡ (chữ rớt từng ký tự, cao ~900px). `public/flash.js` nay tự cô lập kiểu nút, đổi class `in/out` thành `mdf-in/mdf-out` để không trùng class layout của trang. Hiển thị đúng trên máy tính và điện thoại.
- **Admin – khôi phục ba hàm bị thiếu** `addProduct`, `addHeroMedia`, `loadHeroMedia`: trước đó nút "Đăng media", "Đăng lên đầu trang" không chạy và `init()` dừng giữa chừng nên khối "Logo & liên hệ" không tải. Các phần tải của admin nay độc lập, lỗi một phần không làm hỏng phần khác; xóa sản phẩm có báo lỗi.
- **Admin – Nhật ký hoạt động** tự làm mới mỗi lần mở mục, hiển thị giờ Việt Nam.
- **CSP**: cho phép `blob:` với ảnh/video để ảnh xem trước (logo, intro, thumbnail khi đăng media) hiện được.
- **Form đặt dịch vụ**: gửi quá nhanh (<2,5 giây sau khi tải trang) trước đây trả "thành công" nhưng không lưu phiếu và hiện "mã: undefined". Nay báo "vui lòng chờ vài giây rồi bấm Gửi lại"; trang cũng không báo thành công nếu server không trả mã phiếu.

## Kiểm thử và bảo trì

Chạy `npm test` với Node.js 18 trở lên sau khi cài các gói trong `package-lock.json`. Tệp [test-flow.js](test-flow.js) khởi động Express trên một cổng trống của máy, dùng bản sao tạm và xóa bản sao sau kiểm thử. Bộ kiểm thử không dùng tài khoản hay đơn hàng thật.

### Luồng dữ liệu

1. [server.js](server.js) đọc cấu hình và gọi `seedPublicContent` để khởi tạo từng tệp nội dung chưa có từ `site-seed/`. Hàm `readJson` chỉ trả giá trị mặc định khi thiếu tệp. Nếu JSON hỏng, cần kiểm tra và khôi phục tệp từ bản sao lưu.
2. `createSession` cấp cookie khi đăng nhập. `requireRole` kiểm tra phiên, vai trò và CSRF. `requirePermission` kiểm tra quyền cho từng thao tác.
3. [public/admin.html](public/admin.html) hiển thị mục Logo và Liên hệ khi tài khoản có ít nhất một trong hai quyền. `loadBrand` tải thương hiệu, còn `renderContact` đưa dữ liệu liên hệ vào biểu mẫu. Hai phần tải độc lập.
4. [media.js](media.js) dùng `parseMedia` để giải mã và giới hạn dung lượng. `matchesSignature` đối chiếu phần đầu tệp với định dạng khai báo. `saveLeadAttachments` áp dụng giới hạn riêng cho tệp khách hàng.
5. `validateLead` kiểm tra thông tin khách hàng và số lượng tệp. `buildLead` tạo phiếu trước khi `writeJson` ghi qua tệp tạm. Trong [features.js](features.js), `updateOrder` lưu thay đổi và lịch sử, còn `serializeOrder` lọc trường dữ liệu theo vai trò.

### Khi sửa giao diện

Các trang trong `public/` dùng JavaScript riêng và các tệp dùng chung như `brand.js`, `contact-fab.js` và `flash.js`. Kiểm tra thêm bằng trình duyệt sau khi sửa HTML, CSS hoặc sự kiện trên trang. Cấu hình Prettier nằm trong [package.json](package.json).
