# Kiến trúc hệ thống CineRoom

CineRoom là website đặt vé xem phim viết theo kiến trúc hướng dịch vụ (SOA): một frontend React, một API Gateway, một service registry (Eureka), sáu service nghiệp vụ Spring Boot, một broker RabbitMQ và một cơ sở dữ liệu PostgreSQL dùng chung trên Supabase.

## Vì sao chọn kiến trúc hướng dịch vụ:

Bài toán đặt vé có ba vùng dữ liệu có tốc độ thay đổi và tải khác nhau: danh mục phim/suất chiếu (đọc nhiều), tồn kho ghế (ghi nhanh, cần chống tranh chấp) và thanh toán (chịu webhook từ bên ngoài). Tách thành service giúp:

- Cô lập nghiệp vụ ghế: logic giữ/nhả ghế nằm gọn trong movie-service, không bị thay đổi khi sửa luồng thanh toán.
- Chịu được webhook lặp: payment-service phát sự kiện payment.completed qua RabbitMQ, nhờ đó xử lý lại không sinh vé trùng.
- Triển khai và kiểm thử độc lập từng service (mỗi module có bộ test riêng).
- So với một ứng dụng nguyên khối, cái giá phải trả là thêm gateway, thêm registry, thêm broker — chấp nhận được vì đồ án cần chứng minh luồng nghiệp vụ phân tán thật. Xem thêm [decisions/002-giu-ghe-tam-thoi.md](decisions/002-giu-ghe-tam-thoi.md).

## Các thành phần:

| Thành phần | Thư mục | Cổng (host → container) | Trách nhiệm |
| :---: | :---: | :---: | :---: |
| Frontend | frontend-react/ | 5173 → 80 | React 19 + Vite, Nginx phục vụ bản build |
| API Gateway | api-gateway/ | 9080 → 8080 | Xác thực JWT, phân quyền, định tuyến, gắn header nội bộ |
| Eureka | eureka-server/ | 9761 → 8761 | Danh bạ service |
| Người dùng | user-service/ | nội bộ | Tài khoản, đăng nhập email/Google, phát JWT |
| Phim | movie-service/ | nội bộ | Phim, thể loại, suất chiếu, trạng thái ghế theo suất |
| Rạp | venue-service/ | nội bộ | Rạp, phòng chiếu, ghế |
| Đặt vé | booking-service/ | nội bộ | Đơn vé, giữ ghế, huỷ, hết hạn chờ thanh toán |
| Thanh toán | payment-service/ | nội bộ | Tạo QR SePay, nhận webhook, phát sự kiện |
| Thông báo | notification-service/ | nội bộ | Gửi email vé sau khi thanh toán |
| RabbitMQ | docker-compose.yml | 5673 / 15673 (UI) | Hàng đợi sự kiện |
| PostgreSQL | Supabase | 6543 (pooler) | Dữ liệu dùng chung, script ở database/migrations/ |

common/ chứa DTO, ErrorResponse, hằng số và cấu hình dùng chung cho các service.

## Luồng giao tiếp:

- Đồng bộ (OpenFeign, cần kết quả ngay): booking-service gọi movie-service để giữ/nhả ghế và gọi venue-service để lấy nhãn ghế; payment-service gọi booking-service để đối chiếu đơn; notification-service gọi user-service để lấy email người nhận.
- Bất đồng bộ (RabbitMQ, không cần chờ): khi webhook thanh toán hợp lệ, payment-service phát payment.completed; booking-service chuyển đơn sang PAID/CANCELLED và notification-service gửi email.
- Đường nội bộ: các endpoint /internal/\*\* chỉ gọi service-to-service, không đi qua gateway. Gateway gắn X-User-Id, X-User-Role, X-Internal-Token và ghi đè nếu client tự gửi.

## Chống tranh chấp và chống lặp:

| Tình huống | Cách xử lý |
| :---: | :---: |
| Hai khách chọn cùng một ghế | INSERT ... ON CONFLICT (showtime\_id, seat\_id) trong movie-service, chỉ ghi khi ghế AVAILABLE hoặc hết hạn giữ |
| Khách bỏ ngang lúc thanh toán | Ghế giữ 10 phút (HOLD\_DURATION), hết hạn tự nhả |
| Đơn PENDING quá hạn | BookingExpirationScheduler chạy định kỳ, mặc định 15 phút (app.booking.pending-expiry-minutes) |
| Webhook SePay gửi lặp | Chống trùng theo provider\_txn\_id, chỉ phát một sự kiện payment.completed |
| Client tự khai userId/totalAmount | Server lấy userId từ gateway, tính tiền lại từ suất chiếu |

## Sơ đồ:

- [system-context.png](system-context.png) — ngữ cảnh hệ thống và tác nhân ngoài.
- [service-diagram.png](service-diagram.png) — các service và cách giao tiếp.
- [../assets/diagrams-source/](../assets/diagrams-source/) — file nguồn Mermaid của các sơ đồ trong trang này.
- Liên kết
- Cơ sở dữ liệu: [../database/data-dictionary.md](../database/data-dictionary.md)
- API: [../api/openapi.yaml](../api/openapi.yaml), [../api/error-codes.md](../api/error-codes.md)
- Luồng đặt vé và thanh toán: [../flows/booking-sequence.png](../flows/booking-sequence.png), [../flows/seat-locking.md](../flows/seat-locking.md)
- Cài đặt: [../guides/setup-local.md](../guides/setup-local.md)
