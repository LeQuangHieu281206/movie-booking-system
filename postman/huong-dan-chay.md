# Hướng dẫn chạy bộ kiểm thử Postman (Chương 6)

## 1. Chuẩn bị

- Khởi động hệ thống: `docker compose up -d` ở thư mục gốc repo, đợi Eureka nhận đủ 7 service (~1 phút).
- Kiểm tra API Gateway: `curl http://localhost:9080/api/getMovies` trả về `200`.
- Cài Postman (GUI) hoặc Newman (CLI).

## 2. Import

Mở Postman → **Import** hai file:

- `docs/api/postman-collection.json` — bộ test case.
- `docs/api/postman-environment.json` — biến môi trường.

Chọn environment **"Chương 6 - local (gateway :9080)"** ở góc trên bên phải.

## 3. Điền biến môi trường

| Biến | Ý nghĩa |
| --- | --- |
| `customerEmail`, `customerPassword` | Tài khoản CUSTOMER dùng cho hầu hết test case |
| `adminEmail`, `adminPassword` | Tài khoản ADMIN (PRE2, TC4, TC8b, TC9) |
| `customer2Email`, `customer2Password` | Tài khoản CUSTOMER thứ hai (TC3) |
| `sepayWebhookApiKey` | Trùng `SEPAY_WEBHOOK_API_KEY` của payment-service (TC11–TC14) |
| `baseUrl` | Giữ mặc định `http://localhost:9080` |

Nâng quyền admin bằng SQL Editor trên Supabase:

```sql
UPDATE public.users SET role = 'ADMIN' WHERE email = 'admin@example.com';
```

## 4. Chạy

**Postman GUI:** chọn collection → **Run** → giữ nguyên thứ tự `PRE0 → TC16 → CLN` → **Run Chương 6**.

**Newman (CLI):**

```bash
npx newman run docs/api/postman-collection.json \
  -e docs/api/postman-environment.json \
  --folder "Chương 6" --reporters cli,json \
  --reporter-json-export postman/newman-report.json
```

Kết quả: 21 folder (PRE0–PRE2 chuẩn bị, TC1–TC16 kiểm thử, CLN dọn dẹp), tổng 54 assertion.

## 5. Dọn dẹp sau khi chạy

Folder cuối **CLN** tự trả các ghế còn bị giữ và xoá mọi vé do lần chạy tạo ra, in ra Console dòng:

```
CLN: đã trả N ghế, xoá M vé, bỏ qua K vé
```

`K > 0` là bình thường: vé đã bị TC8/TC8b xoá trước đó, hoặc vé đã thanh toán (PAID) không xoá được vì bảng `payments` tham chiếu `booking_id` bằng khoá ngoại. Vì vậy chỉ nên chạy bộ test trên suất chiếu dev.

## 6. Lưu ý khi đọc kết quả

- Phải chạy cả collection theo đúng thứ tự; chạy lẻ một folder sẽ thiếu token/suất chiếu nên kết quả không hợp lệ.
- Dòng **SKIP** trong Console là do thiếu biến môi trường, test case liên quan không được đánh giá.
- TC9 dùng `PUT /api/updateBooking` quyền ADMIN để chuyển vé sang EXPIRED thay vì chờ 15 phút; bộ đếm hết hạn thật được kiểm bằng unit test backend và TC10.
- TC11/TC14 chờ tối đa 5 giây cho event `payment.completed` qua RabbitMQ; nếu quá hạn, xem `docker compose logs booking-service`.
