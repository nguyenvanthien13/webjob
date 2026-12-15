# MD Video Editing
1. `npm install && npm start` → http://localhost:3000 (trang đặt dịch vụ: /order.html, quản trị: /admin.html)
2. Lần chạy đầu hệ thống tạo tài khoản admin với mật khẩu ngẫu nhiên, in ra terminal; bạn sẽ được nhắc đổi ngay.
3. Triển khai thật: đặt `COOKIE_SECURE=1`, `TRUST_PROXY=1`, `HOST=0.0.0.0`, `SITE_URL=https://tenmien`, chạy sau Caddy (xem Caddyfile) để có HTTPS.
4. Dữ liệu: thư mục data/ (leads.json, users.json, content.json, audit.log, backup/ tự sao lưu mỗi ngày).

5. Quản lý sản phẩm: đăng nhập /admin.html bằng tài khoản admin, vào “Quản lý sản phẩm & media”, chọn ảnh (JPG/PNG/WebP, tối đa 8 MB) hoặc video (MP4/WebM/MOV, tối đa 35 MB), thêm tên/mô tả và đăng. Nội dung được lưu trong data/products.json và tệp media trong data/uploads/; mục “Sản phẩm & dự án” trên trang chủ tự tải nội dung mới. Chỉ admin được đăng/xóa.
\n6. Nhạc nền intro: quản trị viên vào `/admin.html` → mục “Nhạc nền video intro” để bật/tắt và chỉnh âm lượng. Tệp nhạc mặc định nằm tại `public/intro-music.mp3`; cài đặt được lưu trong `data/intro-audio.json`. Nếu trình duyệt chặn tự phát âm thanh, khách truy cập có thể chạm nút “Bật nhạc” trên màn hình mở đầu.\n

7. Trang Dịch vụ: có 3 gói, mỗi gói hiển thị giá, thời lượng, chức năng (sửa trong mảng `P` ở đầu phần `<script>` của `public/index.html`) và khung “Sản phẩm tham khảo” chỉ gồm ảnh/video, khách không chỉnh sửa được. Thêm và xóa sản phẩm tham khảo chỉ làm ở /admin.html → “Quản lý sản phẩm & media”: chọn gói trước khi đăng, hoặc đổi gói bằng ô chọn trên từng mục; “Chỉ hiện ở trang chủ” nghĩa là không gán gói. Dữ liệu trong data/products.json (trường `pkg`: 0, 1, 2 hoặc rỗng). Chỉ tài khoản admin được thêm/xóa; staff không thấy mục này.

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

- `/` (`public/index.html`): bảng điều khiển pastel theo thiết kế mới — thanh bên (Trang chủ, Dự án, Mẫu video, Công cụ sáng tạo, Thư viện, Thanh toán, Cài đặt, Trợ giúp), tìm kiếm (Ctrl+K), thông báo, chế độ tối, thống kê nhanh, dự án gần đây, hoạt động gần đây, video nổi bật, gói dịch vụ và form nhận tư vấn.
- `/landing.html`: trang giới thiệu cũ (có video intro + nhạc nền).
- API công khai mới: `GET /api/public-stats` (thêm `?count=1` để tính lượt truy cập, mỗi IP tối đa 1 lần/30 phút) và `GET /api/activity` (hoạt động đã ẩn danh, không lộ tên/SĐT khách). Lượt truy cập lưu ở `data/visits.json`.

## Tài khoản: khách hàng, nhân viên, admin

- Khách tự đăng ký/đăng nhập ngay trên trang chủ (nút ở góc phải thanh trên). Vai trò `user` chỉ xem được đơn của mình ("Thanh toán → Đơn của tôi"); không vào được trang quản trị.
- Đơn gửi khi đang đăng nhập (form Nhận tư vấn hoặc /order.html) tự gắn với tài khoản. Biểu mẫu tự điền họ tên, SĐT, email.
- Admin vào /admin.html → "Tài khoản nhân viên & khách hàng": thêm staff/admin, đặt lại mật khẩu, xóa tài khoản. Staff mới phải đổi mật khẩu ở lần đăng nhập đầu. Không xóa được chính mình hoặc admin cuối cùng.
- API mới: `POST /api/register` (giới hạn 5 lần/giờ/IP), `GET /api/my-leads`, `DELETE /api/users/:u`, `POST /api/users/:u/reset`.

## Intro logo 3 giây & thư viện

- Khi vào `/`, trang phát video `public/assets/logo-intro.mp4` (3 giây, không tiếng) rồi tự vào giao diện; có nút "Bỏ qua", mỗi phiên trình duyệt chỉ phát một lần và bỏ qua nếu máy bật "giảm chuyển động". Muốn đổi video: thay file này bằng video mới (nên ≤ 3 giây, H.264). Nếu video lỗi, trang hiện logo động thay thế.
- Icon giao diện là bộ SVG nhúng sẵn trong `index.html` (không cần tải thêm). Thư viện có lọc theo loại, theo gói dịch vụ, sắp xếp và đếm số mục.

## Trung tâm làm việc (/hub.html)
Phân công, tiến độ, deadline, trao đổi, thanh toán, báo cáo, hỗ trợ, sao lưu. Kiểm tra quy trình: `node test-flow.js`.

## Đăng lên GitHub

```bash
git init
git add .
git commit -m "MD Video Editing"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/<ten-repo>.git
git push -u origin main
```

- `.gitignore` đã loại `data/` (đơn hàng, tài khoản, tệp khách tải lên), `.env` và `node_modules/`, nên dữ liệu thật và mật khẩu không bị đưa lên GitHub.
- Mỗi lần push, GitHub Actions (`.github/workflows/ci.yml`) tự chạy `npm test`.
- **Lưu ý:** GitHub chỉ lưu mã nguồn. GitHub Pages chỉ chạy được web tĩnh, không chạy được `server.js` (đăng nhập, đơn hàng, upload). Để website chạy đầy đủ, hãy triển khai repo này lên dịch vụ chạy Node.js/Docker (Render, Railway, Fly.io, VPS...) bằng `Dockerfile` có sẵn, đặt biến môi trường như `.env.example` và gắn ổ đĩa lưu trữ cho thư mục `data/`.

## Triển khai trên Render bằng Docker

Repository cần chứa `render.yaml` ở thư mục gốc. Trên Render chọn **New → Blueprint**, kết nối repository và kiểm tra cấu hình trước khi Apply.

Blueprint tạo một Docker Web Service, health check tại `/healthz` và Persistent Disk 1 GB gắn vào `/app/data`. Thư mục này chứa tài khoản, đơn hàng, nội dung quản trị và ảnh/video upload; không xóa hoặc thay mount path nếu muốn giữ dữ liệu.

**Lưu ý chi phí:** Persistent Disk yêu cầu dịch vụ trả phí trên Render. Blueprint dùng compute plan `0.5c-512mb` và disk 1 GB; kiểm tra giá hiện hành trên Render trước khi Apply. Dịch vụ có disk chạy một instance và có thể gián đoạn ngắn khi deploy.

Trong bước tạo Blueprint, nhập:
- `SITE_URL` là tùy chọn; ứng dụng tự dùng URL do Render cấp nếu không đặt biến này.
- `ADMIN_PASS`: mật khẩu quản trị mạnh, riêng biệt và không dùng lại mật khẩu khác.

`ADMIN_USER` mặc định là `admin`. Không đưa mật khẩu vào GitHub hoặc README. Nếu `data/users.json` đã tồn tại, thông tin admin ban đầu không tự ghi đè tài khoản hiện có.
