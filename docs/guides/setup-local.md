# Cài đặt và chạy ở máy local

Áp dụng cho máy dev có Docker. Không cần cài JDK, Maven hay Node nếu chỉ chạy bằng
Docker Compose.

## 1. Yêu cầu

| Thành phần | Phiên bản | Ghi chú |
| --- | --- | --- |
| Docker Engine / Desktop | 24+ | kèm Compose plugin (`docker compose version`) |
| Git | 2.30+ | |
| Kết nối internet | | cần cho Supabase, Google OAuth, SMTP |
| JDK 21 + Maven 3.9 | | chỉ khi build/chạy service ngoài Docker |
| Node 20+ | | chỉ khi phát triển frontend |

## 2. Lấy mã nguồn và cấu hình

```bash
git clone https://github.com/LeQuangHieu281206/movie-booking-system.git
cd movie-booking-system
cp .env.example .env
```

Điền tối thiểu các biến sau trong `.env` (giải thích đầy đủ:
[mục Cấu hình môi trường](../../README.md#cấu-hình-môi-trường)):

```bash
openssl rand -base64 48   # JWT_SECRET
openssl rand -hex 32      # INTERNAL_TOKEN
openssl rand -hex 32      # SEPAY_WEBHOOK_API_KEY
```

| Biến | Bắt buộc | Ý nghĩa |
| --- | :---: | --- |
| `JWT_SECRET` | ✔ | Gateway và `user-service` phải dùng **cùng** giá trị |
| `INTERNAL_TOKEN` | ✔ | Token nội bộ gateway → service |
| `SPRING_DATASOURCE_URL` / `_USERNAME` / `_PASSWORD` | ✔ | Kết nối Supabase, xem [supabase-setup.md](supabase-setup.md) |
| `SEPAY_WEBHOOK_API_KEY` | ✔ | Khoá xác thực webhook thanh toán |
| `SEPAY_BANK_NAME`, `SEPAY_ACCOUNT_NUMBER` | ✔ | Tài khoản nhận tiền hiển thị trên QR |
| `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID` | | Chỉ cần khi thử đăng nhập Google |
| `MAIL_*` | | Thiếu `MAIL_HOST` thì email chỉ ghi log |

## 3. Chạy toàn bộ hệ thống

```bash
docker compose up -d --build
docker compose ps
```

Lần đầu build 3–6 phút. Sau khi tất cả container `Up`:

| Thành phần | Địa chỉ |
| --- | --- |
| Giao diện | http://localhost:5173 |
| API Gateway | http://localhost:9080 |
| Swagger UI | http://localhost:9080/swagger-ui.html |
| Eureka | http://localhost:9761 |
| RabbitMQ UI | http://localhost:15673 (guest/guest) |

Cổng host đặt lệch để chạy song song với project khác. Đổi bằng `GATEWAY_PORT`,
`EUREKA_PORT`, `RABBITMQ_AMQP_PORT`, `RABBITMQ_UI_PORT`, `FRONTEND_PORT`.

Compose chỉ đọc `.env` khi tạo container, nên sau khi sửa `.env`:

```bash
docker compose up -d --force-recreate <service>
```

## 4. Chạy riêng từng service khi cần debug

```bash
docker compose up -d rabbitmq eureka-server   # hạ tầng tối thiểu
mvn -DskipTests install                       # build 9 module backend
mvn -pl movie-service spring-boot:run         # lặp lại cho service đang sửa
cd frontend-react && npm install && npm run dev
```

Nếu gateway không ở cổng 9080, tạo `frontend-react/.env.local`:

```
BACKEND_URL=http://localhost:<cổng gateway>
```

## 5. Dữ liệu

Database đã có schema trên Supabase. Với một database trống:

```bash
psql "$SUPABASE_DB_URL" -f docs/database/schema.sql   # cấu trúc
psql "$SUPABASE_DB_URL" -f docs/database/seed.sql     # dữ liệu mẫu
```

Nếu dùng bộ migration gốc thì chạy lần lượt theo thứ tự tên file trong
`database/migrations/` (xem [../database/data-dictionary.md](../database/data-dictionary.md)).

Cần tài khoản ADMIN đầu tiên: đăng ký qua giao diện rồi đổi `role` trong bảng `users`
thành `ADMIN`, hoặc dùng `POST /api/createUser` với token ADMIN có sẵn.

## 6. Kiểm tra nhanh sau khi chạy

```bash
curl -s http://localhost:9080/api/getMovies | head -c 200
docker compose ps                                   # tất cả Up, eureka/rabbit healthy
docker compose logs -f api-gateway                  # xem lỗi định tuyến
```

## 7. Lỗi thường gặp

| Hiện tượng | Nguyên nhân | Cách sửa |
| --- | --- | --- |
| "Bạn cần đăng nhập để tiếp tục" dù đã đăng nhập | `JWT_SECRET` khác nhau giữa gateway và `user-service` | Đặt cùng giá trị, recreate cả hai |
| Gateway trả 404 với path hợp lệ | Path không khớp rule trong `GatewayAuthorizationRules` | Thêm rule `(method, path)` rồi rebuild gateway |
| Service không thấy nhau | Eureka chưa đăng ký xong | Đợi 30–60 giây, xem http://localhost:9761 |
| Lỗi kết nối database | Thiếu `sslmode=require` hoặc sai pooler URL | Xem [supabase-setup.md](supabase-setup.md) |
| Webhook trả 401 | Thiếu/sai `SEPAY_WEBHOOK_API_KEY` | So khớp key ở SePay và `.env` |
| Email không gửi | Thiếu `MAIL_HOST` hoặc `MAIL_ENABLED=false` | Điền SMTP; chưa có thì xem log `notification-service` |

## 8. Bước tiếp theo

- Kiểm thử: [testing.md](testing.md)
- Triển khai công khai: [deployment.md](deployment.md)
- Kiến trúc và quyết định thiết kế: [../architecture/overview.md](../architecture/overview.md)
