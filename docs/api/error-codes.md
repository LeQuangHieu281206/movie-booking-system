# **Mã lỗi và định dạng phản hồi lỗi**

Mọi service trả lỗi theo cùng một cấu trúc ErrorResponse (lớp common/.../ErrorResponse):

```
{
  "timestamp": "2026-12-15T10:20:31.512Z",
  "status": 409,
  "error": "Conflict",
  "message": "Ghế A8 đã được người khác giữ",
  "path": "/api/createBooking",
  "fieldErrors": { "seatIds": "phải có ít nhất 1 ghế" }
}
```

fieldErrors chỉ xuất hiện với lỗi validation (400). Toàn bộ thông báo là tiếng Việt, không chứa stack trace hay tên bảng.

## Mã lỗi dùng chung:

| Mã | Trường hợp điển hình | Ghi chú |
| :---: | :---: | :---: |
| 400 Bad Request | Body sai JSON, thiếu field bắt buộc, sai kiểu tham số, thiếu query/header bắt buộc | Kèm fieldErrors nếu lỗi validation |
| 401 Unauthorized | Thiếu/sai/hết hạn access token; sai email-mật khẩu; refresh token không hợp lệ; webhook sai API key | WWW-Authenticate không bắt buộc |
| 403 Forbidden | Đã xác thực nhưng sai role; dùng header override method | Gateway chặn trước khi tới service |
| 404 Not Found | Không tìm thấy tài nguyên; path không khớp rule gateway; truy cập tài nguyên của người khác (che giấu sự tồn tại) | Cố ý trả 404 thay 403 cho tài nguyên riêng tư |
| 409 Conflict | Ghế đã bị giữ/đặt, đơn sai trạng thái, vi phạm ràng buộc dữ liệu | Xem bảng dưới |
| 500 Internal Server Error | Lỗi không xử lý | Message chung, chi tiết chỉ ghi log |

## Lỗi nghiệp vụ thường gặp:

| Tình huống | Mã | Message mẫu |
| :--- | :--- | :--- |
| Giữ ghế đã có người giữ hoặc đã bán | 409 | Ghế A8 không còn trống (kèm unavailableSeatIds) |
| Nhả ghế của người khác khi chưa hết hạn | 409 | Ghế đang được người khác giữ |
| Suất chiếu đã bắt đầu hoặc đã huỷ | 409 | Suất chiếu không còn nhận đặt vé |
| Đơn không ở trạng thái PENDING khi xác nhận thanh toán | 409 | Đơn không ở trạng thái chờ thanh toán |
| Email đã tồn tại khi đăng ký | 409 | Email đã được sử dụng |
| Đăng nhập sai mật khẩu | 401 | Email hoặc mật khẩu không đúng |
| Webhook SePay sai số tiền | 400 | Số tiền không khớp đơn (payment ghi FAILED, không phát sự kiện) |
| Webhook trùng provider\_txn\_id | 200 | Trả chuỗi xác nhận, bỏ qua, không phát sự kiện lần hai |
| Truy cập endpoint admin bằng token CUSTOMER | 403 | Không có quyền truy cập |
| Path lạ không khớp rule gateway | 404 | Gateway default-deny |

## Quy tắc của API Gateway:

Gateway áp bảng rule theo cặp (method, path) và mặc định **từ chối** nếu không khớp: path không có trong bảng trả 404, không chuyển tiếp xuống service. Nhờ vậy các biến thể path (/api/getBookings/../deleteUser, chữ hoa, dấu / thừa) không bypass được.

| Nhóm | Quyền |
| :---: | :---: |
| /api/auth/\*\*, /v3/api-docs/\*\*, /swagger-ui/\*\* | Public |
| GET danh mục: phim, thể loại, suất chiếu, ghế theo suất, rạp, phòng, ghế | Public |
| POST/PUT/DELETE phim, thể loại, suất chiếu, rạp, phòng, ghế | ADMIN |
| GET /api/getBookings, getBookingStats, getBookingsByShowtimeId, confirmCashPayment | ADMIN |
| Đặt vé, xem vé của mình, huỷ vé, đổi hồ sơ, đổi mật khẩu | CUSTOMER hoặc ADMIN |
| /api/sepayWebhook | Public + API key riêng của SePay |
| /internal/\*\* | Không mở qua gateway |

Chi tiết bảng rule: api-gateway/src/main/java/com/ttcsn/gateway/security/GatewayAuthorizationRules.java.

## Định dạng lỗi validation:

```
{
  "status": 400,
  "error": "Bad Request",
  "message": "Dữ liệu không hợp lệ",
  "path": "/api/auth/register",
  "fieldErrors": {
    "email": "phải là địa chỉ email hợp lệ",
    "password": "độ dài tối thiểu 8 ký tự"
  }
}
```
