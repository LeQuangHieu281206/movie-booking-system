# CineRoom — Hệ thống đặt vé xem phim

Nền tảng đặt vé xem phim trực tuyến: khách chọn phim, suất chiếu, ghế, thanh toán bằng
chuyển khoản QR và nhận vé qua email; quản trị viên quản lý phim, rạp, phòng, suất chiếu
và đơn vé. Hệ thống viết theo kiến trúc hướng dịch vụ (SOA) với 7 service Spring Boot độc
lập sau một API Gateway, giao tiếp đồng bộ qua OpenFeign và bất đồng bộ qua RabbitMQ.

Điểm khác biệt so với một app đặt vé một khối: tồn kho ghế nằm ở service phim, trạng thái
đơn nằm ở service đặt vé, tiền nằm ở service thanh toán — ba nơi này chỉ đồng bộ qua sự kiện
`payment.completed`, nhờ vậy webhook thanh toán lặp lại vẫn không sinh vé trùng.

## Bản chạy trực tuyến

Hệ thống đã được triển khai và dùng được ngay, không cần cài đặt:

**https://cineroom.id.vn**

Đăng ký tài khoản ở trang chủ rồi đặt vé thử: chọn phim → suất chiếu → ghế → thanh toán QR.
API công khai cùng domain tại `https://cineroom.id.vn/api/...` (ví dụ
`/api/getMovies`), Swagger UI ở `https://cineroom.id.vn/swagger-ui.html`.

Bản chạy này dựng bằng `deploy/docker-compose.prod.yml` + Cloudflare Tunnel trên một máy
cá nhân, nên có thể tạm không truy cập được khi máy tắt hoặc mất mạng. Cách dựng lại:
[Triển khai](#triển-khai) và [docs/guides/deployment.md](docs/guides/deployment.md).

## Mục lục

- [Bản chạy trực tuyến](#bản-chạy-trực-tuyến)
- [Giới thiệu](#giới-thiệu)
- [Tính năng](#tính-năng)
- [Kiến trúc hệ thống](#kiến-trúc-hệ-thống)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Bắt đầu](#bắt-đầu)
- [Cấu hình môi trường](#cấu-hình-môi-trường)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Tài liệu API](#tài-liệu-api)
- [Kiểm thử](#kiểm-thử)
- [Triển khai](#triển-khai)
- [Đóng góp](#đóng-góp)
- [Liên hệ](#liên-hệ)

## Giới thiệu

CineRoom giải quyết bài toán đặt vé rạp phim có giữ ghế theo thời gian thực: ghế được giữ
tạm 10 phút khi khách vào bước thanh toán, hết hạn thì tự nhả để người khác đặt. Hệ thống
dành cho đồ án môn học và cho các rạp nhỏ cần một luồng bán vé online gọn: duyệt phim →
chọn suất → chọn ghế → quét QR chuyển khoản → nhận vé qua email.

## Tính năng

**Khách hàng**

- Đăng ký, đăng nhập bằng email/mật khẩu hoặc Google, phân quyền khách và quản trị viên
- Duyệt phim đang chiếu, phim hot, lịch chiếu theo rạp và thành phố
- Chọn ghế trên sơ đồ phòng; ghế giữ tạm 10 phút và tự nhả khi hết hạn
- Thanh toán bằng QR chuyển khoản SePay, tự xác nhận khi ngân hàng báo có
- Vé của tôi: trạng thái đơn, chi tiết vé, huỷ đơn đang chờ, xem lại lịch sử giao dịch
- Nhận email xác nhận vé kèm mã đơn sau khi thanh toán thành công

**Quản trị viên**

- CRUD phim, thể loại, rạp, phòng, ghế, suất chiếu
- Xếp hạng phim hot hiển thị ở trang chủ
- Xem đơn vé, xác nhận thanh toán tiền mặt, thống kê doanh thu
- Bảng quản trị dùng chung một bộ thành phần (lọc, sắp xếp, phân trang, form thêm/sửa)

**Hạ tầng**

- Webhook thanh toán idempotent: chống trùng theo mã giao dịch, đối soát số tiền và mã đơn
- Đơn chờ thanh toán quá 15 phút tự huỷ và trả ghế (job chạy mỗi 60 giây)
- Ba tầng xác thực: JWT ở gateway, token nội bộ cho lời gọi giữa các service, API key cho webhook

## Kiến trúc hệ thống

```mermaid
flowchart TD
    U[Trình duyệt] --> N[Nginx + React<br/>frontend :5173]
    N -->|/api/**| G[API Gateway :8080<br/>JWT + phân quyền]
    G --> US[user-service :8084]
    G --> MS[movie-service :8081]
    G --> VS[venue-service :8083]
    G --> BS[booking-service :8082]
    G --> PS[payment-service :8086]
    BS -.Feign.-> US
    BS -.Feign.-> MS
    BS -.Feign.-> VS
    NS[notification-service :8087] -.Feign.-> US
    PS -->|payment.completed| Q[(RabbitMQ)]
    Q --> BS
    Q --> NS
    G -.đăng ký.-> E[Eureka :8761]
    BK[Ngân hàng] -->|webhook| PS
    PS --> DB[(Supabase PostgreSQL)]
    BS --> DB
    MS --> DB
    VS --> DB
    US --> DB
```

| Service | Cổng | Miền nghiệp vụ | Trách nhiệm |
| --- | ---: | --- | --- |
| `api-gateway` | 8080 | — | Định tuyến `/api/**`, xác thực JWT, phân quyền theo rule, CORS |
| `movie-service` | 8081 | Movie, Genre, Showtime, ShowtimeSeat | Phim, thể loại, suất chiếu, tồn kho ghế (giữ/nhả/chốt) |
| `booking-service` | 8082 | Booking, BookingDetail | Tạo đơn, chốt ghế, huỷ đơn, hết hạn đơn chờ, nghe `payment.completed` |
| `venue-service` | 8083 | Cinema, Room, Seat | Rạp, phòng chiếu, ghế |
| `user-service` | 8084 | User, Auth | Tài khoản, đăng nhập JWT, Google OAuth, hồ sơ |
| `payment-service` | 8086 | Payment | Tạo QR SePay, webhook, lịch sử giao dịch, phát sự kiện thanh toán |
| `notification-service` | 8087 | Notification | Gửi email vé khi thanh toán xong |
| `eureka-server` | 8761 | — | Đăng ký và tra cứu service |

**Luồng đặt vé**

```mermaid
sequenceDiagram
    participant K as Khách
    participant G as Gateway
    participant B as booking-service
    participant M as movie-service
    participant P as payment-service
    participant N as notification-service
    K->>G: POST /api/createBooking
    G->>B: (JWT hợp lệ)
    B->>M: giữ ghế (HOLDING, 10 phút)
    B-->>K: Booking PENDING + mã đơn DH<id>
    K->>G: POST /api/createPayment
    G->>P: tạo QR chuyển khoản
    K->>P: chuyển khoản ngân hàng
    P->>P: webhook SePay (đối soát mã đơn, số tiền, chống trùng)
    P->>B: payment.completed
    P->>N: payment.completed
    B->>M: chốt ghế BOOKED
    B-->>K: đơn PAID
    N-->>K: email vé
```

Endpoint nội bộ `/internal/**` chỉ dùng giữa các service, gateway chặn từ bên ngoài.

## Công nghệ sử dụng

| Thành phần | Công nghệ |
| --- | --- |
| Ngôn ngữ | Java 21 |
| Framework | Spring Boot 3.5.6, Spring Cloud 2025.0.0, Spring Security |
| Giao tiếp | OpenFeign (đồng bộ), RabbitMQ + Spring AMQP (bất đồng bộ) |
| Cơ sở dữ liệu | Supabase PostgreSQL, Spring Data JPA / Hibernate |
| Build | Maven multi-module (9 module), Docker multi-stage |
| Xác thực | JWT HS256, Google Identity Services, token nội bộ gateway → service |
| Thanh toán | SePay QR chuyển khoản + webhook |
| Email | Spring Mail (SMTP) |
| Giao diện | React 19, Vite 8, CSS thuần, Nginx phục vụ bản build |
| Kiểm thử | JUnit 5 + Mockito (backend), `node --test` (frontend), Postman (E2E) |
| Triển khai | Docker Compose, Cloudflare Tunnel |

## Bắt đầu

### Yêu cầu

- Docker Desktop (Windows/macOS) hoặc Docker Engine + Compose plugin (Linux) — đủ để chạy toàn hệ thống
- Chỉ khi phát triển tiếp: JDK 21, Maven 3.9+, Node.js ≥ 20.19
- Một database Supabase PostgreSQL (hoặc Postgres 15+ bất kỳ)

### Cài đặt

```bash
git clone https://github.com/LeQuangHieu281206/movie-booking-system.git
cd movie-booking-system
cp .env.example .env      # rồi điền các biến bắt buộc, xem mục Cấu hình môi trường
docker compose up -d --build
```

Lần đầu build khoảng 3–6 phút, các lần sau dùng lại cache. Mở http://localhost:5173.

| Thành phần | Địa chỉ |
| --- | --- |
| Giao diện | http://localhost:5173 |
| API Gateway | http://localhost:9080 |
| Eureka | http://localhost:9761 |
| RabbitMQ UI | http://localhost:15673 (guest/guest) |
| Swagger UI | http://localhost:9080/swagger-ui.html |

Cổng publish ra máy host đặt lệch khỏi cổng gốc để chạy song song với project khác; đổi
bằng `GATEWAY_PORT`, `EUREKA_PORT`, `RABBITMQ_AMQP_PORT`, `RABBITMQ_UI_PORT`, `FRONTEND_PORT`
trong `.env`. Bên trong Docker các service vẫn nói chuyện qua cổng gốc.

### Chạy riêng từng service khi phát triển

```bash
docker compose up -d rabbitmq eureka-server   # hạ tầng tối thiểu
mvn -DskipTests install                       # build 9 module backend
mvn -pl movie-service spring-boot:run         # lặp lại cho service cần debug
cd frontend-react && npm install && npm run dev
```

Nếu gateway không ở cổng 9080, tạo `frontend-react/.env.local` với
`BACKEND_URL=http://localhost:<cổng>`.

### Áp migration database

```bash
psql "$SUPABASE_DB_URL" -f database/migrations/001_payments_and_hardening.sql
psql "$SUPABASE_DB_URL" -f database/migrations/002_enums_and_text.sql
psql "$SUPABASE_DB_URL" -f database/migrations/003_phone_varchar12.sql
```

Các script idempotent nên chạy lại không lỗi. Xem thêm `database/migrations/004..006`
(Google OAuth, enum cột trạng thái, phim hot). Sau khi áp migration, khởi động lại backend.

## Cấu hình môi trường

Chép `.env.example` thành `.env`; compose chỉ đọc `.env` lúc tạo container nên sửa xong phải
`docker compose up -d --force-recreate <service>`.

| Biến | Bắt buộc | Mô tả |
| --- | :---: | --- |
| `JWT_SECRET` | ✔ | Khoá ký JWT HS256, ≥ 32 ký tự. **Gateway và user-service phải dùng cùng giá trị**, lệch nhau sẽ ra lỗi "Bạn cần đăng nhập để tiếp tục" dù đã đăng nhập |
| `INTERNAL_TOKEN` | ✔ | Token cho lời gọi nội bộ gateway → service, ≥ 32 ký tự, không lộ ra client |
| `SEPAY_WEBHOOK_API_KEY` | ✔ | API key xác thực webhook; endpoint nhận `Authorization: Apikey\|Bearer <key>` và `X-Secret-Key` |
| `SEPAY_BANK_NAME` | ✔ | Mã ngân hàng nhận tiền, ví dụ `MBBank` |
| `SEPAY_ACCOUNT_NUMBER` | ✔ | Số tài khoản nhận tiền |
| `SEPAY_ACCOUNT_NAME` | | Tên chủ tài khoản hiện trên trang thanh toán; trống thì ẩn hàng đó |
| `SEPAY_BOOKING_PREFIX` | | Tiền tố mã đơn trong nội dung chuyển khoản, mặc định `DH` |
| `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` | ✔ | Kết nối Supabase. 5 service dùng CSDL đọc đúng 3 biến này qua `${DB_URL}`… trong `application.yml` / `application.properties`; repo không chứa giá trị thật và service dừng ngay khi thiếu biến |
| `GOOGLE_CLIENT_ID` | | Client ID cho backend kiểm tra token Google |
| `VITE_GOOGLE_CLIENT_ID` | | Cùng Client ID đó cho bản build frontend (đọc lúc build) |
| `CORS_ALLOWED_ORIGINS` | | Origin được gọi API, mặc định `http://localhost:*`; production đặt domain thật |
| `MAIL_ENABLED` | | `false` để tắt hoàn toàn việc gửi mail |
| `MAIL_HOST` / `MAIL_PORT` / `MAIL_USERNAME` / `MAIL_PASSWORD` | | SMTP; thiếu `MAIL_HOST` thì mail chỉ được ghi log |
| `MAIL_SMTP_AUTH` / `MAIL_SMTP_STARTTLS` / `MAIL_FROM` / `MAIL_FROM_NAME` | | Cấu hình SMTP còn lại |
| `GATEWAY_PORT` / `EUREKA_PORT` / `RABBITMQ_AMQP_PORT` / `RABBITMQ_UI_PORT` / `FRONTEND_PORT` | | Cổng publish ra máy host |

Sinh khoá nhanh:

```bash
openssl rand -base64 48   # JWT_SECRET
openssl rand -hex 32      # INTERNAL_TOKEN, SEPAY_WEBHOOK_API_KEY
```

Mặc định cho máy dev nằm trong `x-common-env` của `docker-compose.yml` (Hikari pool nhỏ,
`ddl-auto: none`, repository khởi tạo lazy) để boot nhanh và không mở nhiều connection tới
Supabase từ xa. Production nên đặt lại `SPRING_JPA_HIBERNATE_DDL_AUTO=validate` và bỏ
`-XX:TieredStopAtLevel=1` trong `JAVA_TOOL_OPTIONS`.

## Cấu trúc thư mục

```
movie-booking-system/
├── api-gateway/          # Định tuyến /api/**, xác thực JWT, rule phân quyền, CORS
├── user-service/         # Tài khoản, đăng nhập (JWT, Google), hồ sơ
├── movie-service/        # Phim, thể loại, suất chiếu, tồn kho ghế
├── venue-service/        # Rạp, phòng chiếu, ghế
├── booking-service/      # Đơn vé, chi tiết vé, job hết hạn đơn
├── payment-service/      # QR SePay, webhook, lịch sử giao dịch, phát sự kiện
├── notification-service/ # Gửi email vé
├── eureka-server/        # Service registry
├── common/               # DTO, event, exception, dialect dùng chung
├── frontend-react/       # React 19 + Vite; src/pages, src/components, src/styles, tests/
├── database/migrations/  # SQL migration cho Supabase
├── deploy/               # docker-compose.prod.yml, cấu hình Cloudflare Tunnel, hướng dẫn deploy
├── postman/              # Script sinh collection + bảng test case
├── docs/                 # Tài liệu dự án, xem docs/README.md
├── Dockerfile            # Một image cho cả 7 service backend (jar bung, thư viện dùng chung)
├── docker-compose.yml    # Stack dev: RabbitMQ, Eureka, 7 service, frontend
└── pom.xml               # Parent pom quản lý version
```

## Tài liệu dự án

Toàn bộ tài liệu nằm trong [`docs/`](docs/README.md), chia theo mục đích:

| Thư mục | Nội dung |
| --- | --- |
| [`docs/architecture/`](docs/architecture/overview.md) | Kiến trúc, sơ đồ service, ADR (Supabase, giữ ghế) |
| [`docs/database/`](docs/database/data-dictionary.md) | Từ điển dữ liệu, `schema.sql`, `seed.sql`, ERD |
| [`docs/api/`](docs/api/openapi.yaml) | OpenAPI, mã lỗi, bộ Postman/Newman |
| [`docs/requirements/`](docs/requirements/user-stories.md) | User story, use case, yêu cầu phi chức năng |
| [`docs/flows/`](docs/flows/seat-locking.md) | Sequence đặt vé, thanh toán, cơ chế giữ ghế |
| [`docs/guides/`](docs/guides/setup-local.md) | Cài đặt local, Supabase, kiểm thử, triển khai |
| [`docs/contributing/`](docs/contributing/coding-convention.md) | Quy ước mã, branch/commit, phân công |
| [`docs/report/`](docs/report/bao-cao-chuong-1-2-4.md) | Báo cáo bài tập lớn và bảng đối chiếu |

## Tài liệu API

Mọi request đi qua gateway tại `http://localhost:9080/api/...`. Endpoint cần đăng nhập gửi
`Authorization: Bearer <accessToken>`.

**Swagger UI**: http://localhost:9080/swagger-ui.html — một trang gộp spec của 5 service
(user, movie, venue, booking, payment), đổi service ở ô chọn phía trên. Bấm **Authorize**
rồi dán access token lấy từ `POST /api/auth/login` để gọi thử endpoint cần đăng nhập.
Spec thô của từng service nằm ở `/api-docs/<tên-service>`, hoặc `/v3/api-docs` khi chạy
riêng service đó ở cổng 808x. Tắt khi không muốn công khai tài liệu:
`SPRINGDOC_API_DOCS_ENABLED=false` và `SPRINGDOC_SWAGGER_UI_ENABLED=false`.

| Nhóm | Method & đường dẫn | Mô tả |
| --- | --- | --- |
| Xác thực | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/google` | Đăng ký, đăng nhập, làm mới token, đăng nhập Google |
| Tài khoản | `GET/PUT /api/users/me`, `PUT /api/users/me/password` | Xem và sửa hồ sơ, đổi mật khẩu |
| Phim | `GET /api/getMovies`, `GET /api/searchMovies`, `GET /api/getMovieById` | Danh sách, tìm kiếm, chi tiết |
| Phim (admin) | `POST /api/createMovie`, `PUT /api/updateMovie`, `DELETE /api/deleteMovie`, `PUT /api/setHotMovies` | CRUD và xếp hạng phim hot |
| Thể loại | `GET /api/getGenres`, `POST /api/createGenre`, `PUT /api/updateGenre`, `DELETE /api/deleteGenre` | CRUD thể loại |
| Suất chiếu | `GET /api/getShowtimes`, `GET /api/getShowtimeById`, `POST /api/createShowtime`, `PUT /api/updateShowtime`, `DELETE /api/deleteShowtime` | Lịch chiếu |
| Ghế theo suất | `GET /api/getShowtimeSeats`, `POST /api/holdShowtimeSeat`, `POST /api/releaseShowtimeSeat` | Sơ đồ ghế, giữ và nhả ghế |
| Rạp / phòng | `GET /api/getCinemas`, `GET /api/getCities`, `GET /api/getCinemasByCity`, `GET /api/getRooms`, `GET /api/getSeatsByRoomId` | Dữ liệu chọn rạp, phòng, ghế |
| Rạp / phòng (admin) | `POST /api/createCinema`, `PUT /api/updateCinema`, `DELETE /api/deleteCinema` (tương tự cho room, seat) | CRUD |
| Đặt vé | `POST /api/createBooking` | Tạo đơn PENDING và giữ ghế 10 phút |
| Đơn vé | `GET /api/getBookingById`, `GET /api/getBookingsByUserId`, `GET /api/getBookings`, `GET /api/getBookingStats` | Tra cứu, thống kê |
| Huỷ / xác nhận | `PUT /api/updateBooking`, `POST /api/confirmCashPayment` | Huỷ đơn (trả ghế), xác nhận thu tiền mặt |
| Thanh toán | `POST /api/createPayment`, `GET /api/getPayments/booking/{bookingId}` | Tạo QR SePay, lịch sử giao dịch của đơn |
| Webhook | `POST /api/sepayWebhook` | Ngân hàng gọi vào; xác thực bằng API key, không dùng JWT |

Bộ kiểm thử Postman nằm trong `docs/api/`: import `postman-collection.json` cùng
`postman-environment.json` rồi đặt `baseUrl`. Script sinh lại collection ở `postman/`,
hướng dẫn chạy ở `postman/huong-dan-chay.md`. Bảng trên là nguồn tham chiếu API hiện tại.

Spec OpenAPI đầy đủ: [`docs/api/openapi.yaml`](docs/api/openapi.yaml); mã lỗi:
[`docs/api/error-codes.md`](docs/api/error-codes.md).

## Kiểm thử

```bash
mvn test                      # 118 test backend
cd frontend-react && npm test # 70 test logic frontend (node --test)
```

- Backend: JUnit 5 + Mockito cho service, controller, scheduler và filter của gateway.
- Frontend: test thuần JS cho luồng đặt vé, chọn ghế, phân trang, định dạng tiền và gọi API.
- E2E: Postman collection chạy qua gateway thật; `postman/case_table.md` là bảng case tương ứng.

Luồng thanh toán chỉ kiểm thử được trọn vẹn khi có webhook hoặc gọi lại webhook bằng tay:

```bash
curl -X POST http://localhost:9080/api/sepayWebhook \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Apikey <SEPAY_WEBHOOK_API_KEY>' \
  -d '{"id":1,"transferType":"in","transferAmount":90000,"content":"DH<bookingId>"}'
```

## Triển khai

Bản đang chạy công khai: **https://cineroom.id.vn** (Cloudflare Tunnel trỏ về máy chạy
`deploy/docker-compose.prod.yml`). Chi tiết cách dựng lại và vận hành ở
[docs/guides/deployment.md](docs/guides/deployment.md).

Bản production dùng `deploy/docker-compose.prod.yml` (thêm `restart: unless-stopped`,
`cloudflared`) và hướng dẫn chi tiết trong `deploy/README.md`:

```bash
docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml up -d --build
```

1. Tạo tunnel Cloudflare, trỏ hostname (ví dụ `cineroom.id.vn`) về `frontend:80`
2. Điền `deploy/.env`; `VITE_GOOGLE_CLIENT_ID` phải có **trước khi build** vì Vite nhúng lúc build
3. Khai báo webhook SePay: URL `https://<domain>/api/sepayWebhook`, chọn **API Key**, bật
   "Dùng để xác thực thanh toán", để trống bộ lọc mã thanh toán để giao dịch gõ sai nội dung
   vẫn về hệ thống mà đối soát tay
4. Kiểm tra sau deploy: đăng nhập, đặt vé, gửi webhook thử, xem log `docker compose logs -f`

**Ghi chú vận hành**

- `docker compose up -d --build` chỉ nên dùng khi vừa sửa code; sửa 1 file Java ≈ 10 giây nhờ
  layer Maven cache, build sạch 3–6 phút
- Đổi biến trong `x-common-env` sẽ tạo lại toàn bộ container backend, mất ~1 phút để Eureka
  đăng ký lại; trong khoảng đó có thể gặp lỗi `No servers available for service`
- Đơn PENDING quá `pending-expiry-minutes` (15 phút) bị job huỷ và trả ghế; job chạy mỗi 60 giây
- Đổi `JWT_SECRET` phải tạo lại cả gateway và user-service, nếu không mọi request trả 401
- Event RabbitMQ lỗi được thử lại 3 lần (1s → 2s → 4s) rồi chuyển sang DLQ
  `q.payment-completed.booking.dlq` và `q.payment-completed.notification.dlq`, không quay vòng vô
  hạn. Xem message hỏng ở RabbitMQ UI → Queues → chọn queue `.dlq` → **Get messages**; chạy lại thì
  copy payload sang **Publish message** với routing key `payment.completed` ở `mb.topic.exchange`,
  xong **Purge** queue DLQ

## Đóng góp

1. Fork repo và tạo nhánh theo việc đang làm: `feature/<mô-tả>`, `fix/<mô-tả>`
2. Commit theo Conventional Commits, viết tiếng Việt, mỗi commit một thay đổi logic
3. Chạy `mvn test` và `npm test` trước khi mở Pull Request
4. Mở Pull Request vào `feature/integration-test`, mô tả thay đổi và cách kiểm tra

Cách viết code và giới hạn từng service nằm trong `DESIGN.md`.

## Liên hệ

Nhóm 8 — đồ án môn học.

| STT | Họ và tên | Vai trò |
| ---: | --- | --- |
| 1 | Phạm Văn Thăng | Nhóm trưởng |
| 2 | Lê Quang Hiếu | Thành viên |
| 3 | Vi Tiến Thành | Thành viên |
| 4 | Hoàng Phúc Giáp | Thành viên |
| 5 | Nguyễn Đình Phú | Thành viên |

GitHub: [LeQuangHieu281206/movie-booking-system](https://github.com/LeQuangHieu281206/movie-booking-system)
