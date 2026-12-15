# Chương 6 — Kiểm thử API (bảng 6.4-b)

Bộ sưu tập ánh xạ 1-1 với bảng **kiểm thử tự động / kiểm thử tích hợp** của Chương 6: 16 test case (TC1–TC16, 17 folder vì STT 8 tách làm TC8 và TC8b) cùng 3 folder chuẩn bị PRE0–PRE2, chạy qua API Gateway `:9080` trên stack đang chạy bằng Docker Compose.

## Chuẩn bị

1. `docker compose up -d` ở thư mục gốc repo, đợi Eureka nhận đủ 7 service (~1 phút).
2. Import 2 file:
   - `postman/Chuong6_TestCase_API.postman_collection.json`
   - `postman/local.postman_environment.json` → chọn environment này ở góc trên phải.
3. Điền các biến môi trường:

| Biến | Bắt buộc | Dùng cho |
| --- | --- | --- |
| `customerEmail`, `customerPassword` | Có (mọi test case) | Tài khoản **CUSTOMER** — dùng tạo vé, giữ ghế |
| `adminEmail`, `adminPassword` | Có với PRE2, TC4, TC8b, TC9 | Tài khoản **ADMIN** (nhả ghế hộ, xác nhận thu tiền mặt, chuyển vé quá hạn) |
| `customer2Email`, `customer2Password` | Có với TC3 | Tài khoản CUSTOMER **thứ hai** |
| `sepayWebhookApiKey` | Nên có | Trùng `SEPAY_WEBHOOK_API_KEY` của payment-service; trống thì webhook dev vẫn nhận nhưng không kiểm tra được phần xác thực |
| `baseUrl` | — | Mặc định `http://localhost:9080` |

Tài khoản admin đặt được bằng SQL Editor trên Supabase (đăng ký trước một CUSTOMER rồi nâng quyền):

```sql
UPDATE public.users SET role = 'ADMIN' WHERE email = 'admin@example.com';
```

## Chạy

- **Postman GUI:** chọn collection → **Run** → giữ thứ tự PRE0 → TC16 → **Run Chương 6**.
- **Newman** (CLI, sinh `postman/newman-report.json`):

```bash
npx newman run postman/Chuong6_TestCase_API.postman_collection.json \
  -e postman/local.postman_environment.json \
  --folder "Chương 6" --reporters cli,json --reporter-json-export postman/newman-report.json
```

Mỗi bước phụ thuộc dữ liệu của bước trước (token, `showtimeId`, ghế, `bookingId`, mã giao dịch). Script prerequest tự dựng lại ngữ cảnh (đăng nhập, chọn suất chiếu, giữ ghế) khi chạy lẻ một folder.

## Dữ liệu sẽ tạo trên database

Mỗi lần chạy đăng nhập tài khoản có sẵn (không tự đăng ký), tạo **7 vé** trên một suất chiếu thật gần nhất, giữ/nhả vài ghế, gửi 4 webhook SePay giả lập vào payment-service và ghi các bản ghi `payments`. Các vé còn PENDING sẽ được scheduler chuyển EXPIRED sau 15 phút. Chỉ chạy trên môi trường dev. TC8b cố ý để lại một ghế BOOKED trên suất chiếu (đúng hành vi "vé PAID không nhả ghế").

## Ghi chú khi đọc kết quả

- **SKIP** (in trong Console) xảy ra khi thiếu biến môi trường — request đó không chạy, các test case liên quan không đánh giá được.
- TC9 dùng `PUT /api/updateBooking` quyền ADMIN để đưa vé sang EXPIRED thay vì chờ đủ 15 phút; bộ đếm hết hạn thật (`expireStalePendingBookings`) được kiểm bằng unit test backend, và TC10 kiểm vé CASH không bị hết hạn.
- TC14 chỉ kiểm nhánh event SUCCESS (payment-service hiện chỉ phát event khi tiền khớp); nhánh FAILED → CANCELLED + trả ghế nằm ở unit test `PaymentCompletedListenerTest` và TC13 (payment FAILED, vé chưa đổi trạng thái).
- TC11/TC14 chờ tối đa 5 giây cho event `payment.completed` qua RabbitMQ; nếu quá thời gian, xem log `docker compose logs booking-service`.
- TC12 kiểm tra webhook trùng cùng `id` giao dịch: phản hồi vẫn 200 nhưng payment-service ghi log "Bỏ qua webhook trùng" và không phát event lần hai.
