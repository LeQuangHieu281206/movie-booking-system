# Yêu cầu phi chức năng

Bảng dưới là cam kết của hệ thống hiện tại, kèm cách kiểm chứng. Số liệu lấy từ cấu
hình trong repo, không phải số đo tải thực tế.

## Hiệu năng

| Yêu cầu | Cách đáp ứng | Kiểm chứng |
| --- | --- | --- |
| Danh sách phim, lịch chiếu trả dưới 500 ms ở dữ liệu đồ án | Truy vấn có index `showtimes(movie_id, start_time)`, phân trang mặc định 12 bản ghi | Đo bằng Postman/Newman ở `docs/report/test-case-api-report.md` |
| Sơ đồ ghế tải nhanh khi nhiều người xem cùng suất | `movie-service` cache danh sách ghế theo phòng 60 giây, tối đa 200 phòng | `ShowtimeServiceImpl` (`SEATS_CACHE_TTL_MS`) |
| Giữ ghế không khoá bảng | Một câu `INSERT ... ON CONFLICT` trên khoá `unique (showtime_id, seat_id)` | `docs/flows/seat-locking.md` |
| Thanh toán không chặn người dùng khác | Xử lý hậu thanh toán bất đồng bộ qua RabbitMQ | `payment-sequence.png` |

Giới hạn đã biết: chưa có đo tải bằng công cụ (JMeter/k6); số liệu chỉ là thời gian
phản hồi quan sát khi chạy Docker trên một máy.

## Bảo mật

| Yêu cầu | Cách đáp ứng |
| --- | --- |
| Mật khẩu không lưu dạng thô | BCrypt trong `users.password_hash` |
| Phiên đăng nhập có thời hạn | JWT HS256 + refresh token; `JWT_SECRET` ≥ 32 ký tự |
| Phân quyền tập trung | Bảng rule `(method, path)` ở gateway, mặc định từ chối (default-deny) |
| Không tin dữ liệu client | Gateway ghi đè `X-User-Id`, `X-User-Role`, `X-Internal-Token`; server tự tính `totalAmount` |
| Endpoint nội bộ không lộ ra ngoài | `/internal/**` không có rule ở gateway; service kiểm `X-Internal-Token` |
| Webhook không bị giả mạo | So sánh API key `SEPAY_WEBHOOK_API_KEY` qua `Authorization: Bearer` hoặc `X-Secret-Key` |
| Webhook lặp không sinh vé trùng | Ràng buộc `unique (provider, provider_txn_id)` |
| Chống SQL injection | Toàn bộ tham số hoá qua JPA/`@Param`; không nối chuỗi SQL từ input |
| Không lộ danh tính người giữ ghế | `ShowtimeSeatView` không trả `holdBy` |
| CORS giới hạn | `CORS_ALLOWED_ORIGINS`, mặc định chỉ `http://localhost:*` |

Hạn chế đã biết: chưa có HTTPS/TLS trong cấu hình demo (phải terminate ở reverse
proxy); chưa có rate limit; chưa có xác thực 2 lớp.

## Khả năng mở rộng

| Yêu cầu | Cách đáp ứng |
| --- | --- |
| Thêm một service mới không sửa service cũ | Eureka tự đăng ký; gateway chỉ thêm một nhóm rule |
| Tách tải đọc danh mục khỏi luồng ghi ghế | Danh mục nằm ở `movie-service`/`venue-service`, ghi ghế và đơn ở `booking-service` |
| Nhân bản service | Mỗi service là container độc lập, không giữ trạng thái phiên trong RAM |
| Mở rộng theo miền nghiệp vụ | Biên giới service theo miền: phim, rạp, đơn, thanh toán, thông báo |

Điểm nghẽn tiềm năng: cơ sở dữ liệu dùng chung (xem
`docs/architecture/decisions/001-chon-supabase.md`) và bảng `showtime_seats` chịu ghi
nhiều nhất vào giờ cao điểm.

## Tính dễ dùng

| Yêu cầu | Cách đáp ứng |
| --- | --- |
| Giao diện tiếng Việt, dùng được trên di động | Frontend React responsive, một hệ token màu tối/vàng |
| Thao tác đặt vé không quá 5 bước | Chọn phim → suất → ghế → thanh toán → nhận vé |
| Lỗi phải nói rõ người dùng cần làm gì | Message tiếng Việt, không lộ chi tiết kỹ thuật |
| Không để người dùng bấm nhầm khi hết ghế | Nút "Tiếp tục" bị khoá khi chưa chọn ghế hoặc hết ghế |

## Vận hành và bảo trì

| Yêu cầu | Cách đáp ứng |
| --- | --- |
| Dựng lại môi trường bằng một lệnh | `docker compose up -d --build`, xem `docs/guides/setup-local.md` |
| Triển khai lặp lại được | `deploy/docker-compose.prod.yml` + biến môi trường, xem `docs/guides/deployment.md` |
| Kiểm thử hồi quy tự động | 182 test (backend + frontend), xem `docs/guides/testing.md` |
| Dễ đọc log khi lỗi | Mỗi container một tên; `docker compose logs -f <service>` |
| Thay đổi schema có vết | `database/migrations/*.sql` đánh số tăng dần |
| Quy ước mã và commit thống nhất | `docs/contributing/coding-convention.md`, `docs/contributing/git-workflow.md` |
