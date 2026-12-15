# Kết quả chạy Postman — Chương 6 (bảng 6.4-b)

Cột **Thực tế** điền sau khi chạy Postman Runner / Newman.

| Folder | Kịch bản | Kết quả mong đợi | Thực tế |
| --- | --- | --- | --- |
| PRE0 | Đăng nhập tài khoản CUSTOMER | 200, có accessToken/refreshToken | |
| PRE1 | Chọn suất chiếu SCHEDULED + 4 ghế AVAILABLE | showtimeId, basePrice, seatIdA..D được lưu | |
| PRE2 | Đăng nhập tài khoản ADMIN | 200, role ADMIN | |
| TC1 | Giữ ghế còn trống | 200, ghế HOLDING, hạn giữ ~10 phút | |
| TC2 | Chủ ghế tự nhả ghế | 200, ghế AVAILABLE trên sơ đồ | |
| TC3 | Khách thứ hai nhả ghế đang bị giữ | 409 Conflict, ghế vẫn HOLDING | |
| TC4 | ADMIN nhả ghế của người khác | 200, ghế AVAILABLE | |
| TC5 | Đọc sơ đồ ghế khi có ghế đang giữ | JSON không chứa `holdBy` | |
| TC6 | Tạo vé gửi userId=999999, totalAmount=1 | userId theo token, totalAmount = basePrice × 2 | |
| TC7 | Khách huỷ vé PENDING của mình | 200, CANCELLED, 2 ghế về AVAILABLE | |
| TC8 | Xoá vé PENDING | 200, ghế về AVAILABLE | |
| TC8b | Xoá vé đã thanh toán (PAID) | 200, ghế không bị nhả | |
| TC9 | Booking PENDING quá hạn 15 phút | EXPIRED, ghế về AVAILABLE | |
| TC10 | Vé CASH chờ thu tại quầy | Vé vẫn PENDING, không tự hết hạn | |
| TC11 | Webhook SePay đúng tiền | 200, vé chuyển PAID qua RabbitMQ | |
| TC12 | Webhook trùng `provider_txn_id` | 200, không báo lỗi, không phát event lần hai | |
| TC13 | Webhook giao dịch đầu sai số tiền | Payment FAILED, không có SUCCESS | |
| TC14 | Webhook giao dịch sau đúng tiền | Payment SUCCESS, vé PAID | |
| TC15 | Gateway: thiếu/sai token, khách gọi API admin, path biến thể | 401, 403; không bypass | |
| TC16 | Gợi ý ghế liền nhau trên sơ đồ thật | 2 ghế cùng hàng, liền số, đều AVAILABLE | |
| CLN | Dọn dẹp: trả ghế còn giữ + xoá vé test | Không còn vé/ghế do lần chạy để lại | |
