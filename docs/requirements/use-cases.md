# Đặc tả use case

Sáu use case dưới đây là bản tóm tắt dùng khi làm việc với mã nguồn; bản đặc tả đầy
đủ theo mẫu bảng nằm ở Chương 2 của báo cáo
(`docs/report/bao-cao-chuong-1-2-4.md`, mục 2.3).

Tác nhân: **Khách** (CUSTOMER), **Quản trị viên** (ADMIN), **SePay** (hệ thống ngoài).

| Mã | Use case | Tác nhân | Đã cài đặt |
| --- | --- | --- | --- |
| UC-01 | Đăng nhập | Khách, Quản trị viên | Có |
| UC-02 | Đăng ký tài khoản | Khách | Có |
| UC-03 | Quản lý tài khoản cá nhân | Khách, Quản trị viên | Có |
| UC-04 | Đặt vé và thanh toán | Khách, SePay | Có |
| UC-05 | Quản lý phim | Quản trị viên | Có |
| UC-06 | Huỷ vé | Khách, Quản trị viên | Có |

## UC-01 Đăng nhập

- **Mục tiêu:** người dùng nhận access token để gọi các API cần xác thực.
- **Điều kiện trước:** tài khoản tồn tại, `auth_provider = LOCAL` (hoặc đăng nhập Google).
- **Luồng chính:** nhập email + mật khẩu → `user-service` kiểm BCrypt → phát
  `accessToken` (JWT HS256) và `refreshToken` → frontend lưu và gắn header
  `Authorization: Bearer …`.
- **Luồng thay thế:** nhập Google ID token → xác thực với Google → tạo tài khoản
  `auth_provider = GOOGLE` nếu email chưa có → phát token.
- **Ngoại lệ:** sai email/mật khẩu → 401; token hết hạn → refresh hoặc đăng nhập lại.
- **Kết quả sau:** token còn hiệu lực, hồ sơ người dùng được trả kèm.

## UC-02 Đăng ký tài khoản

- **Điều kiện trước:** email chưa tồn tại.
- **Luồng chính:** nhập họ tên, email, mật khẩu (≥ 8 ký tự) → kiểm trùng email →
  băm BCrypt → tạo bản ghi `users` với `role = CUSTOMER`.
- **Ngoại lệ:** email trùng → 409; dữ liệu sai → 400 kèm `fieldErrors`.
- **Kết quả sau:** tài khoản mới, đăng nhập được ngay.

## UC-03 Quản lý tài khoản cá nhân

- **Luồng chính:** xem hồ sơ (`GET /api/users/me`) → sửa họ tên, số điện thoại
  (`PUT /api/users/me`) → đổi mật khẩu (`PUT /api/users/me/password`).
- **Ngoại lệ:** mật khẩu mới không đạt độ dài → 400; sai mật khẩu hiện tại → 400.
- **Quy tắc:** người dùng chỉ sửa được hồ sơ của chính mình; ADMIN sửa người khác
  qua `/api/updateUser`.
- **Kết quả sau:** hồ sơ cập nhật, phiên đăng nhập cũ vẫn hợp lệ tới khi token hết hạn.

## UC-04 Đặt vé và thanh toán

- **Điều kiện trước:** đã đăng nhập; suất chiếu `SCHEDULED` và chưa bắt đầu.
- **Luồng chính:**
  1. Khách chọn phim → rạp → ngày → suất chiếu → ghế trên sơ đồ.
  2. `POST /api/createBooking` → `booking-service` gọi
     `/internal/showtime-seats/hold` để giữ ghế 10 phút.
  3. Server tính tổng tiền, tạo `bookings` (`PENDING`) và `booking_details`.
  4. Khách chọn `BANK_TRANSFER` → `POST /api/createPayment` trả `qrUrl`.
  5. Khách chuyển khoản, SePay gọi `/api/sepayWebhook`.
  6. `payment-service` đối chiếu mã đơn + số tiền, chống trùng `provider_txn_id`,
     ghi `payments` và phát `payment.completed`.
  7. `booking-service` chuyển `PAID`, `notification-service` gửi email vé.
- **Luồng thay thế:** chọn `CASH` → đơn giữ `PENDING`, ADMIN bấm
  `/api/confirmCashPayment` tại quầy để chuyển `PAID`.
- **Ngoại lệ:**
  - Ghế đã bị giữ → 409, các ghế đã giữ trước đó được nhả.
  - Quá 10 phút chưa thanh toán → ghế hết hạn giữ.
  - Quá 15 phút đơn còn `PENDING` → `EXPIRED`, nhả ghế.
  - Webhook sai số tiền → `payments` ghi `FAILED`, đơn chuyển `CANCELLED`.
- **Kết quả sau:** đơn `PAID`, vé hiển thị trong "Vé của tôi", email đã gửi.

Sơ đồ tuần tự: [../flows/booking-sequence.png](../flows/booking-sequence.png),
[../flows/payment-sequence.png](../flows/payment-sequence.png). Cơ chế giữ ghế:
[../flows/seat-locking.md](../flows/seat-locking.md).

## UC-05 Quản lý phim

- **Tác nhân:** ADMIN.
- **Luồng chính:** xem danh sách → thêm phim (`POST /api/createMovie`, gán thể loại)
  → sửa (`PUT /api/updateMovie`) → đặt phim hot (`PUT /api/setHotMovies`) → xoá
  (`DELETE /api/deleteMovie`).
- **Ngoại lệ:** thiếu tên phim → 400; xoá phim đã có suất chiếu → 409 do ràng buộc FK.
- **Quy tắc:** chỉ ADMIN; mọi thay đổi hiển thị ngay trên trang khách sau khi tải lại.
- **Kết quả sau:** danh mục phim đồng bộ với trang chủ, trang danh sách và lịch chiếu.

## UC-06 Huỷ vé

Đặc tả đầy đủ: [use-case-huy-ve.md](use-case-huy-ve.md).

- **Điều kiện trước:** đơn thuộc về người dùng (hoặc người dùng là ADMIN).
- **Luồng chính:** mở "Vé của tôi" → chọn vé → huỷ → `PUT /api/updateBooking`
  (`status = CANCELLED`) → ghế được nhả về `AVAILABLE`.
- **Ngoại lệ:** đơn đã `PAID` thì không tự huỷ được qua giao diện khách; vé của
  người khác trả 404.
- **Kết quả sau:** vé hiển thị nhãn "Đã huỷ", ghế bán lại được.

## Chưa đặc tả (ngoài phạm vi quyển báo cáo)

- Quản lý suất chiếu chi tiết theo từng bước (hiện nằm trong UC-05 và API admin).
- Báo cáo thống kê nâng cao (hiện có `GET /api/getBookingStats`).
- Khuyến mãi, mã giảm giá, đặt vé không cần tài khoản.
