# Movie Ticket Booking System (SOA)

## Mục lục

- [Giới thiệu](#giới-thiệu)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Kiến trúc tổng quan](#kiến-trúc-tổng-quan)
- [Các service](#các-service)
- [Cấu trúc repository](#cấu-trúc-repository)
- [Cài đặt & chạy bằng Docker (khuyến nghị)](#cài-đặt--chạy-bằng-docker-khuyến-nghị)
- [Chạy không qua Docker (tuỳ chọn)](#chạy-không-qua-docker-tuỳ-chọn)
- [Phạm vi chức năng](#phạm-vi-chức-năng)
- [Nhóm thực hiện](#nhóm-thực-hiện)

## Giới thiệu

Hệ thống đặt vé xem phim trực tuyến của Nhóm 8, kiến trúc theo hướng dịch vụ (SOA — Service-Oriented Architecture): một API Gateway duy nhất tiếp nhận request từ frontend và điều hướng đến 7 service backend độc lập (Spring Boot), liên lạc giữa các service qua REST đồng bộ (OpenFeign) và bất đồng bộ (RabbitMQ), lưu dữ liệu trên Supabase PostgreSQL.

## Công nghệ sử dụng

### Backend
- Java 21, Maven multi-module, Spring Boot 3.5.x (Web MVC, Validation, Data JPA/Hibernate)
- Spring Cloud OpenFeign — giao tiếp đồng bộ giữa các service
- Spring AMQP (RabbitMQ) — giao tiếp bất đồng bộ (Saga choreography)
- Lombok; thư viện DTO/event/exception dùng chung ở module `common`

### Frontend (CineRoom — `frontend-react`)
- React 19 + Vite — giao diện đặt vé (phim, lịch chiếu, chọn ghế, thanh toán, vé của tôi)
- Vite dev server port 5173, proxy `/api/**` về gateway (cấu hình `BACKEND_URL`)

### Hạ tầng
- Supabase PostgreSQL — một database dùng chung cho tất cả service
- RabbitMQ 3.13 (Docker Compose) — topic exchange cho các sự kiện Saga thanh toán

## Kiến trúc tổng quan

```
Trình duyệt
    |
    v
CineRoom frontend :5173  (React + Vite — proxy /api/** về gateway)
    |
    v
API Gateway :8080  (routes /api/** theo service)
    |
    +-> venue-service :8083   (Cinema / Room / Seat)
    +-> movie-service :8081   (Movie / Genre / Showtime / ShowtimeSeat)
    +-> booking-service :8082 (Booking / BookingDetail)  <-- Feign user/venue/movie
    +-> user-service :8084    (User)
    +-> payment-service :8086 (SePay QR + payments)      --> RabbitMQ
    +-> notification-service :8087 (Nhận event)          <-- RabbitMQ

RabbitMQ "payment.completed" --> booking-service (PAID/CANCELLED + trả ghế)
                             --> notification-service (gửi email vé cho người đặt)
```

Quy ước API: các endpoint dạng verb-path dưới gateway `/api/**` (ví dụ `POST /api/createBooking`); endpoint nội bộ `/internal/**` chỉ dành cho giao tiếp giữa các service.

## Các service

| Service | Port | Domain | Trách nhiệm chính |
| --- | ---: | --- | --- |
| api-gateway | 8080 | — | Router `/api/**` đến từng service, CORS cho frontend |
| venue-service | 8083 | Cinema, Room, Seat | CRUD rạp/phòng/ghế; expose `/internal/rooms/**` |
| movie-service | 8081 | Movie, Genre, Showtime, ShowtimeSeat | CRUD phim/suất chiếu; tồn kho ghế phát sinh theo tương tác (giữ/nhả/chốt mới sinh bản ghi); giữ/trả/chốt ghế cho booking |
| booking-service | 8082 | Booking, BookingDetail | Saga orchestrator-lite: kiểm user/suất/phòng, chốt ghế, tạo Booking PENDING; consume `payment.completed` |
| user-service | 8084 | User, Auth | CRUD người dùng; đăng ký/đăng nhập JWT (`/api/auth/**`); expose `/internal/users/{id}/exists` |
| payment-service | 8086 | Payment | Tạo QR SePay, lưu lịch sử vào `payments` (PENDING/SUCCESS/FAILED), chống trùng webhook, publish `payment.completed` |
| notification-service | 8087 | Notification | Consume `payment.completed`, gửi email xác nhận vé cho người đặt |

## Cấu trúc repository

```
movie-booking-system/
├── api-gateway/            # Gateway :8080
├── venue-service/          # Cinema/Room/Seat :8083
├── movie-service/          # Movie/Genre/Showtime/ShowtimeSeat :8081
├── booking-service/        # Booking + Saga-lite :8082
├── user-service/           # User :8084
├── payment-service/        # Payment + lịch sử giao dịch :8086
├── database/migrations/    # Migration SQL (payments + index/ràng buộc)
├── notification-service/   # Notification :8087
├── common/                 # DTO/event/exception dùng chung
├── frontend-react/         # Giao diện React + Vite (:5173, proxy /api/**)
├── docker-compose.yml      # File compose duy nhất: RabbitMQ + Eureka + 7 service Java + frontend
├── Dockerfile              # Build chung 1 image chứa 7 jar backend
├── frontend-react/Dockerfile  # Build React + Nginx (proxy /api → gateway)
├── postman_collection_v3.json  # Bộ kiểm thử E2E qua gateway :8080
└── pom.xml                 # Parent pom
```

## Cài đặt & chạy bằng Docker (khuyến nghị)

Chỉ cần cài Docker Desktop (Windows/macOS) hoặc Docker Engine + Compose plugin (Linux), kèm internet. Không cần JDK, Maven hay Node — database là Supabase chung của nhóm đã cấu hình sẵn.

```bash
git clone https://github.com/LeQuangHieu281206/movie-booking-system.git
cd movie-booking-system
docker compose up -d --build
```

- Lần đầu build khoảng 3–6 phút (Maven + npm trong Docker), các lần sau dùng cache.
- Mở http://localhost:5173 để dùng hệ thống.
- Gateway: http://localhost:9080 · RabbitMQ UI: http://localhost:15673 (guest/guest) · Eureka: http://localhost:9761.
- Cổng host đặt lệch khỏi project cũ (`ptpmhdv-nhom8-movie_system` đang giữ 8080/8761/5672/15672) để **hai project chạy song song được**. Đổi lại khi cần bằng biến trong `.env`:

```bash
GATEWAY_PORT=8080          # mặc định 9080
EUREKA_PORT=8761           # mặc định 9761
RABBITMQ_AMQP_PORT=5672    # mặc định 5673
RABBITMQ_UI_PORT=15672     # mặc định 15673
FRONTEND_PORT=5173         # mặc định 5173 (không trùng)
```

- Bên trong Docker, các service vẫn nói chuyện qua cổng gốc (gateway `:8080`, eureka `:8761`), các biến trên chỉ đổi cổng publish ra máy host.

### Chạy song song với project cũ (`ptpmhdv-nhom8-movie_system`)

Cổng host đã tách đôi nên **cả hai stack bật cùng lúc được**:

| Thứ | Project cũ `ptpmhdv` | Project này `ttcsn` |
| --- | --- | --- |
| Frontend | — | **5173** |
| API Gateway | 8080 | **9080** |
| Eureka | 8761 | **9761** |
| user-service | 8081 | không publish |
| booking-service | 8082 | không publish |
| movie-service | 8083 / 8093 (2 instance) | không publish |
| payment-service | 8084 | không publish |
| auth-service | 8085 | không publish |
| RabbitMQ AMQP / UI | 5672 / 15672 | **5673 / 15673** |
| Redis | 6379 | không dùng |

Mặc định của compose dựa vào biến trong `.env`, nên cần dùng cổng 8080 cho project này thì set `GATEWAY_PORT=8080` (và tắt stack cũ trước).
- Lệnh hữu ích: `docker compose logs -f api-gateway` (xem log) · `docker compose stop` (dừng giữ container) · `docker compose down` (dừng + xoá container, thêm `-v` để xoá dữ liệu RabbitMQ).
- Muốn đổi `JWT_SECRET`/`INTERNAL_TOKEN` (production): tạo file `.env` cạnh `docker-compose.yml` rồi `docker compose up -d` lại — gateway và user-service phải dùng cùng `JWT_SECRET`. Muốn dùng DB khác Supabase, thêm `SPRING_DATASOURCE_URL/USERNAME/PASSWORD` vào `.env`.

### Build lại nhanh, không build lại khi không cần

Image backend dùng một Dockerfile chung cho cả 8 service (~180 MB thay vì ~614 MB trước đây):
jar được bung ra, thư viện trùng nội dung chỉ giữ **một bản** trong `/app/store`, mỗi service
vẫn có `/app/<service>/lib/*` là symlink tới store đó (nên classpath từng service không bị lẫn
thư viện của service khác). Maven dùng BuildKit cache `~/.m2` và layer `pom.xml` riêng, nên:

| Việc làm | Thời gian | Ghi chú |
| --- | --- | --- |
| Sửa 1 file `.java` rồi `docker compose up -d --build` | ~10 giây | chỉ layer `mvn package` + bung jar chạy lại |
| Build sạch (`--no-cache`) | 3–6 phút | tải lại toàn bộ dependency |
| Không sửa code, chỉ cần chạy lại | `docker compose start` / `docker compose restart <service>` | không build, không tạo lại container |
| Đã có image, chỉ tạo lại container | `docker compose up -d --no-build` | bỏ qua bước build (compose mặc định **có** build) |

Đừng dùng `docker compose up -d --build` theo thói quen: `--build` kiểm tra lại image mỗi lần.

### Tinh chỉnh mặc định cho máy dev

Các biến dưới đây nằm trong `x-common-env` của `docker-compose.yml`, override được qua `.env`:

| Biến | Mặc định | Tác dụng |
| --- | --- | --- |
| `JAVA_TOOL_OPTIONS` | `-XX:MaxRAMPercentage=60 -XX:TieredStopAtLevel=1 -XX:+UseSerialGC -Xshare:auto` | boot nhanh hơn ~15% (C1 thay vì C2, GC tuần tự cho heap nhỏ) |
| `SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE` | `1` | không mở sẵn 10 connection tới Supabase (remote) lúc khởi động |
| `SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE` | `5` | đủ cho dev, giảm tải pooler |
| `SPRING_JPA_PROPERTIES_HIBERNATE_TEMP_USE_JDBC_METADATA_DEFAULTS` | `false` | bỏ 1 round-trip lấy JDBC metadata; an toàn vì mỗi service đã khai báo `hibernate.dialect` |
| `SPRING_JPA_HIBERNATE_DDL_AUTO` | `none` | bỏ bước validate schema lúc boot (-1,65s/service); lỗi mapping chỉ lộ khi query |
| `SPRING_DATA_JPA_REPOSITORIES_BOOTSTRAP_MODE` | `lazy` | khởi tạo repository theo nhu cầu (-1,59s/service); request đầu chậm thêm ~0,2-0,5s |

Đo trên user-service (một mình, máy này): 16,0s → 13,7s (JVM flags) → 12,35s (Hikari) →
**9,11s** (thêm 2 biến JPA). Chạy 4 service cùng lúc trong compose: ~10,9s/service.

Production nên bỏ `TieredStopAtLevel=1` và `SerialGC` (chỉ nhanh lúc boot, chậm lúc chạy),
và đặt lại `SPRING_JPA_HIBERNATE_DDL_AUTO=validate` (bắt lỗi mapping ngay khi boot) cùng
`SPRING_DATA_JPA_REPOSITORIES_BOOTSTRAP_MODE=default` trong `.env`: `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75`.

### Email xác nhận vé

Khi thanh toán thành công, `payment-service` publish `payment.completed` → `notification-service`
lấy email người đặt từ `user-service` (`GET /internal/users/{id}/contact`) rồi gửi mail
"Xác nhận thanh toán vé" kèm mã đơn, số tiền, thời điểm thanh toán.

- Bắt buộc cấu hình SMTP: không đặt `MAIL_HOST` thì mail không được gửi (chỉ ghi log).
  Thêm vào `.env` (xem mẫu trong `.env.example`):

```bash
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USERNAME=your-account@gmail.com
MAIL_PASSWORD=app-password-16-ky-tu   # App Password, bật 2FA trước
MAIL_SMTP_AUTH=true
MAIL_SMTP_STARTTLS=true
MAIL_FROM=your-account@gmail.com
```

rồi `docker compose up -d --force-recreate notification-service` (compose chỉ đọc `.env`
lúc tạo container).

- Mail chỉ gửi khi event `SUCCESS`; event `FAILED` chỉ log. Nếu SMTP chưa cấu hình hoặc lỗi,
  listener vẫn hoàn tất (không redeliver vô hạn), chỉ ghi log cảnh báo.
- `MAIL_ENABLED=false` để tắt hoàn toàn.
- Tuỳ chọn: `MAIL_SUPPORT_CONTACT="email hotro@cineroom.vn hoặc 1900 1234"` để in thêm câu
  liên hệ hỗ trợ trong mail (bỏ trống thì không hiện).

### Áp migration database

Schema hiện tại cần bảng `payments`, các PostgreSQL enum cho cột trạng thái, và một số index/ràng buộc mới. Chạy một lần trên Supabase (SQL Editor hoặc psql):

```bash
psql "$SUPABASE_DB_URL" -f database/migrations/001_payments_and_hardening.sql
psql "$SUPABASE_DB_URL" -f database/migrations/002_enums_and_text.sql
psql "$SUPABASE_DB_URL" -f database/migrations/003_phone_varchar12.sql
```

Script idempotent, chạy lại không lỗi. Sau khi áp migration, khởi động lại các service backend.

## Chạy riêng từng service khi phát triển (tuỳ chọn)

Không còn script `.sh`: hạ tầng dùng compose, code Java chạy bằng IDE hoặc Maven.
Yêu cầu JDK 21 + Maven, Node.js ≥ 20.19 (hoặc ≥ 22.12).

```bash
docker compose up -d rabbitmq eureka-server   # hạ tầng tối thiểu
mvn -DskipTests install                       # build 8 module backend
mvn -pl movie-service spring-boot:run         # chạy service cần debug, lặp lại cho service khác
cd frontend-react && npm install && npm run dev
```

Đợi ~45 giây rồi mở http://localhost:5173. Nếu gateway không ở cổng 9080, tạo `frontend-react/.env.local` với `BACKEND_URL=http://localhost:<cổng>`.

Chạy thành công khi: trang hiển thị phim đang chiếu (có poster), bấm vào phim thấy lịch chiếu, chọn suất thấy sơ đồ ghế.

## Phạm vi chức năng

- [x] CRUD rạp/phòng/ghế (venue) + CRUD phim/thể loại/suất chiếu (movie)
- [x] Tồn kho ghế-theo-suất phát sinh theo tương tác: chọn ghế → `HOLDING` (giữ 10 phút qua `hold_until`), chốt vé → `BOOKED`, quá hạn tự coi như trống
- [x] Đặt vé Saga-lite: giữ/chốt ghế, Booking PENDING, chi tiết vé
- [x] Thanh toán SePay: tạo QR + lưu `payments`, webhook idempotent, đối soát số tiền, publish event → Booking `PAID/CANCELLED` + trả ghế (bù trừ); đặt trùng ghế trả 409
- [x] Giao diện React: duyệt phim, lịch chiếu, chọn ghế, đặt vé, vé của tôi
- [x] Xác thực JWT (đăng ký/đăng nhập, refresh token ở user-service)
- [ ] Cổng thanh toán thật, kiểm thử tự động + OpenAPI

## Nhóm thực hiện

Nhóm 8 — đồ án môn học.

| STT | Họ và tên | Vai trò |
| ---: | --- | --- |
| 1 | Phạm Văn Thăng | Nhóm trưởng |
| 2 | Lê Quang Hiếu | Thành viên |
| 3 | Vi Tiến Thành | Thành viên |
| 4 | Hoàng Phúc Giáp | Thành viên |
| 5 | Nguyễn Đình Phú | Thành viên |
