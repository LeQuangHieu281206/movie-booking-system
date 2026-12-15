# Kiểm tra báo cáo BTL Nhóm 8, sơ đồ kiến trúc và mã minh họa

Đối chiếu: `BaoCaoBTL-Nhom8-word-v1.docx.md` ↔ mã nguồn `~/Documents/movie-booking-system` (commit `32215d5`).
Lưu ý: repo không chứa CREATE TABLE gốc của 11 bảng (chỉ có `001–006` migration), nên các ràng buộc NOT NULL/DEFAULT/ON DELETE của 11 bảng gốc **không kiểm chứng được từ repo** (xem mục cuối).

---

## 1. Lỗi thông tin cần sửa (theo chương)

### Chương 3 — 3.1 Kiến trúc: chỉ cần bổ sung

| # | Vị trí (dòng) | Nội dung cần chỉnh | Nội dung đúng |
|---|---|---|---|
| 1 | 657 | "Dịch vụ thanh toán tạo mã QR … và tiếp nhận xác nhận từ đơn vị thanh toán" | Đúng nhưng còn thiếu SePay tiền mặt. Thêm: ngoài webhook **SePay** (`POST /api/sepayWebhook`), vé **tiền mặt** được Admin xác nhận qua `POST /api/confirmCashPayment`. |
| 2 | 661 | "Các dịch vụ nghiệp vụ chỉ hoạt động **trong nội bộ máy chủ**…" | Diễn đạt này dễ gây hiểu nhầm. Đúng thực tế là: các service bind `server.address=127.0.0.1` (local) hoặc chạy trong mạng Docker; `/internal/**` không có route ở Gateway nên chỉ gọi được service-to-service. Cách nói này khớp với Bảng 4.1 của báo cáo. |

### Chương 4 — API

| # | Vị trí (dòng) | Nội dung sai | Nội dung đúng |
|---|---|---|---|
| 4 | 172 (Mục lục), 809 | **Bảng 4.5** "Danh sách api của **movie service**" | Trùng tiêu đề Bảng 4.4. Sửa: "Bảng 4.5. Danh sách API **suất chiếu và trạng thái ghế theo suất** (movie-service)". |
| 5 | 761 (Bảng 4.2) | "404 … **path không khớp rule gateway**" | Path không khớp rule nào thì gateway mặc định quyền **ADMIN** (`GatewayAuthorizationRules` dòng `.orElse(Access.ADMIN)`): CUSTOMER nhận **403**, ADMIN đi tiếp (thường 404 từ service). 404 ở Gateway chỉ xảy ra khi path bẩn (`//`, `%`, `;`, `\`, `.`/`..`). |
| 6 | 743 (Bảng 4.1) | "Base URL http://localhost:8080" | Đúng khi chạy local. Khi chạy Docker, host dùng cổng **9080** (`GATEWAY_PORT`). |
| 7 | 750 (Bảng 4.1) | "204 No Content (**xoá**)" | Chỉ đúng cho movie/genre/showtime/cinema/room/seat. `deleteUser`, `deleteBooking` trả **200** kèm chuỗi `"… deleted successfully"`. |
| 8 | 749-750 | ErrorResponse `{timestamp,status,error,message,path}` cho mọi lỗi | Lỗi do **Gateway** trả body `{"message":"…"}`; body ErrorResponse chỉ do các service trả. |
| 9 | 792 | `getMovies` → "200 danh sách MovieResponse" | Khi có `offset` thì trả **PageResponse** `{items, offset, size, total, hasMore}`. |
| 10 | 804-805 | MovieResponse thiếu trường `hotRank` | Thêm `hotRank` (Short 1..5, nullable). |
| 11 | Bảng 4.4 | **Thiếu endpoint** `PUT /api/setHotMovies` | ADMIN, body `{movieIds: []}` (≤5), response `List<MovieResponse>`. |
| 12 | 816 | `holdShowtimeSeat` → `ShowtimeSeatView` "đầy đủ" | Với lần giữ mới, `seatRow/seatNumber/seatType` là **null**. Cần header `X-User-Id` (gateway gắn). |
| 13 | 836 | `GET /api/getRooms?cinemaId=` | `cinemaId` là **tuỳ chọn** (`cinemaId?`); bỏ trống thì trả toàn bộ phòng. |
| 14 | 863 (Bảng 4.7) | `updateBooking {status}` không nêu luật | Chỉ `PENDING→CANCELLED` (CUSTOMER/ADMIN) và `PENDING→EXPIRED` (ADMIN). Đặt `PAID` → **409**. |
| 15 | 857-864 | "CUSTOMER/ADMIN" cho getBookingById/update/delete | Gateway cho cả hai, nhưng service **chỉ cho chủ đơn**; người khác nhận **404**. |
| 16 | 874 | `createPayment` → `201 {qrUrl, message}` | Thực tế có 7 field: `{qrUrl, message, bookingId, referenceCode, bankName, accountNumber, accountName}`. |
| 17 | Bảng 4.8 | **Thiếu 2 endpoint** | `GET /api/getPayments/booking/{bookingId}` và `GET /api/getPayments/byBooking?bookingId=` → 200 `List<PaymentHistoryResponse>`. |
| 18 | 875 | sepayWebhook "**400** lỗi xử lý" | Không có 400: lỗi nghiệp vụ chỉ log rồi bỏ qua (200); lỗi hạ tầng → 500. Chỉ có **401** khi sai key. Key nhận ở `Authorization: Bearer <key>` **hoặc** `X-Secret-Key`. |
| 19 | 893 | `/internal/rooms/by-ids` — "Nội bộ (booking)" | Do **movie-service** gọi (khi tạo/đọc suất chiếu và sơ đồ ghế), không phải booking. |
| 20 | 891-892 | Body hold/release "`holdBy`" cho cả hai | `release` bỏ qua `holdBy` (dùng cùng DTO `SeatIdsRequest`). |
| 21 | 906 | "RabbitMQ **topic** payment, completed" | Exchange **`mb.topic.exchange`** (topic), routing key **`payment.completed`**; queue `q.payment-completed.booking`, `q.payment-completed.notification`. |
| 22 | 906 | payment → booking/notification: "Xác nhận/**Huỷ vé**" | Wrong: (a) khi webhook sai tiền / booking không PENDING, payment ghi `FAILED` nhưng **không publish** event, nên booking không bị huỷ, chỉ hết hạn theo scheduler; (b) notification chỉ xử lý event `SUCCESS`, event `FAILED` bị bỏ qua (chỉ log); (c) **booking-service cũng publish** `payment.completed` khi Admin xác nhận tiền mặt. Cần thêm dòng "booking → payment/notification, routing key payment.completed, vé tiền mặt đã thu". |
| 23 | Bảng 4.10 | Thiếu cặp Feign: `movie → venue`, `notification → booking`, `notification → movie` | Thêm: movie→venue (`/internal/rooms/*`, `by-ids`) và notification→booking (`/internal/bookings/{id}`), notification→movie (`getMovieById`, `getShowtimeById`). Booking→venue còn gọi `POST /internal/seats/by-ids` để lấy nhãn ghế. |
| 24 | 170/769 | "authentication **service**" | Không có service này: API xác thực nằm trong **user-service**. Sửa tiêu đề Bảng 4.3. |
| 25 | 877 | SePayWebhookDto "các trường khác" | Liệt kê đủ: `id, gateway, transactionDate, accountNumber, subAccount, transferAmount, transferType, content, referenceCode, description`. |

### Chương 5 — CSDL

| # | Vị trí (dòng) | Nội dung sai | Nội dung đúng |
|---|---|---|---|
| 26 | 1085 (Bảng 5.9) | `showtime_seats` có cột `created_at` | Không có. Entity và migration chỉ có `updated_at` → **bỏ dòng này**. |
| 27 | Bảng 5.2 | Thiếu cột `hot_rank` | Thêm `hot_rank SMALLINT`, CHECK BETWEEN 1 AND 5, UNIQUE DEFERRABLE, NULL = không hot (`005_hot_movies.sql`). |
| 28 | 1132 (Bảng 5.12) | `provider_txn_id` chỉ "Unique (provider, provider_txn_id)" | Còn partial unique index `uk_payments_one_pending_per_booking`: mỗi booking tối đa **1 payment PENDING**. |
| 29 | 1129, 1131 | `currency`/`provider` "TEXT" | Gốc là `varchar(8)`/`varchar(32)` (`001`); chỉ thành TEXT nếu đã áp `002_enums_and_text`. Cần xác nhận trên DB thật và ghi rõ nguồn. |
| 30 | 958 | `email` "Unique" | Có **UNIQUE INDEX trên `lower(email)`** (không phân biệt hoa thường). |
| 31 | 959 | `password_hash` "Có thể Null" | Đúng chỉ sau migration 004: NOT NULL với `LOCAL`, NULL với `GOOGLE`. |
| 32 | 1196-1197 | "một showtime_seat có thể xuất hiện trong nhiều dòng chi tiết **theo thời gian**" | Khi nhả ghế, dòng `showtime_seats` **bị xoá** và sinh dòng mới ở lần giữ sau. Vì vậy một `showtime_seat_id` chỉ vào **một** booking_details. Sửa lại câu. |
| 33 | 1186 | "Khuyến nghị … **khóa tài khoản**" | Không có cột trạng thái/khoá tài khoản trong DB và API. Nếu đề xuất, phải nói rõ là "thêm cột `status`/`deleted_at`". |
| 34 | 1154 | Enum `seat_status_enum` "AVAILABLE, **HOLDING, BOOKED**" | Thứ tự khai báo trong DB/entity là `AVAILABLE, BOOKED, HOLDING`. Nên sửa cho khớp. |
| 35 | `database/migrations` | — | Hai file trùng số (`002_*` ×2, `005_*` ×2). Báo cáo nên ghi rõ **thứ tự áp**: `001 → 002_remove_card_ewallet → 003 → 004 → 005_enum_columns → 005_hot_movies → 006`. Nếu `002_enums_and_text` áp sau, enum `payment_method` có cả `CARD, E_WALLET`. |
| 36 | 1202-1203, 1212 | Composite FK `(showtime_seat_id, seat_id)` | **ĐÚNG** (`001` dòng 206-222). Giữ nguyên. |

### Chương 2 — Use case / tác nhân

| # | Vị trí (dòng) | Nội dung sai | Nội dung đúng |
|---|---|---|---|
| 37 | **588, 600 (Bảng 2.5)** | Hậu điều kiện "ghế cập nhật trạng thái đã đặt"; bước 11 "lưu đặt vé … cập nhật ghế Đã đặt" **sau khi thanh toán** | Thứ tự thật: (1) `holdShowtimeSeat` → `HOLDING` **10 phút**; (2) `createBooking` chốt ghế → `BOOKED`, booking `PENDING`; (3) webhook SePay / Admin xác nhận tiền mặt → booking `PAID`. Ghế `BOOKED` **trước** khi thanh toán; booking `PENDING` quá **15 phút** → `EXPIRED` + nhả ghế. Nên tách bước 11 (chốt ghế, tạo đơn PENDING) và bước 12 (thanh toán → PAID). |
| 38 | 604-605 | Luồng phụ đánh số "10c, 11c" (không có 9c) | Đổi thành "10a / 11a". Bước 10c phải là "Hệ thống phát hiện thanh toán không thành công". |
| 39 | 483 (Bảng 2.1) | Admin "**khoá/mở tài khoản**" | Không có chức năng này. Admin chỉ có `updateUser` (họ tên, SĐT, mật khẩu, vai trò) hoặc `deleteUser`. |
| 40 | 483 (Bảng 2.1) | "Thống kê … **suất chiếu đông khách**" | Chỉ có `getBookingStats` → `{revenue, paidBookings, ticketsSold, revenueSeries}` chia theo day/month/year. |
| 41 | 526 (Bảng 2.2) | Hậu điều kiện "hệ thống **tạo phiên đăng nhập**" | JWT **stateless**: trả `accessToken` (hết hạn 2 giờ) + `refreshToken` (7 ngày), không lưu session ở server, không lưu refresh token trong DB. |
| 42 | 530 (Bảng 2.2) | "email/**tên đăng nhập** và mật khẩu" | Chỉ **email**. |
| 43 | 544 (Bảng 2.3) | Tác nhân "**Khách hàng**" | Đăng ký là use case của **Khách** (chưa có tài khoản). |
| 44 | 546 (Bảng 2.3) | "tạo phiên đăng nhập" | `register` trả `201 {id, email, fullName, role}`, **không có token**. Frontend tự gọi `login` sau khi đăng ký. |
| 45 | 548 | "**Đăng ky**" | "Đăng ký". |
| 46 | 575 (Bảng 2.4) | Đổi mật khẩu không kiểm tra mật khẩu hiện tại | Code **có** kiểm tra `currentPassword` (với tài khoản LOCAL); mật khẩu mới 8–100 ký tự. |
| 47 | 621 | Biểu mẫu phim "…" | Đúng. Có thể bổ sung luật: `title` ≤255, `durationMinutes > 0`, `genreIds[]`. |
| 48 | 430, 431, 445, 450 | Nhắc tới lớp/thực thể "**Ve**/vé", actor "**cổng thanh toán**" | Không có thực thể Vé; "vé" được biểu diễn bằng `bookings` + `booking_details`. Chương 2 có 3 tác nhân, không có "cổng thanh toán" trong sơ đồ use case. |

### Chương 1 và Mở đầu

| # | Vị trí (dòng) | Nội dung sai | Nội dung đúng |
|---|---|---|---|
| 49 | 196 | Số liệu "5.600 tỷ, 70 triệu lượt, phim Việt 62%, Mưa đỏ 700 tỷ" dẫn "(VnEconomy, 2026)" | Số liệu này là của **VnExpress (nguồn 9)**; VnEconomy (nguồn 8) chỉ nói về động lực doanh thu. Dẫn lại "(VnExpress, 2026; VnEconomy, 2026)". |
| 50 | 197, 1218 | "(DataReportal, 2025) … **Digital 2026**" | Báo cáo "Digital 2026" xuất bản năm **2026**; sửa cả citation lẫn danh mục thành "(DataReportal, 2026)", và kiểm tra số liệu câu (85,6 triệu / 84,2% / 137 triệu) với báo cáo gốc. |
| 51 | 328 | "hệ thống nên ưu tiên … **ví điện tử**" | Sản phẩm chỉ có `BANK_TRANSFER` (QR SePay) và `CASH`; CARD/E_WALLET đã bị loại. Sửa thành "QR ngân hàng và tiền mặt", phần ví điện tử ghi là hướng phát triển. |
| 52 | 333, 380 | "vé điện tử có **mã QR**" | Vé chỉ có `bookingCode` (dạng `BK-XXXXXXXX`). QR chỉ là **QR thanh toán SePay**, không phải QR soát vé. |
| 53 | 363 | Lọc phim theo "**thời gian phát hành**" | API chỉ hỗ trợ `status, genreIds, title`. |
| 54 | 368 | "thiết lập **sơ đồ ghế**" | Admin khai báo `totalSeats`, `roomType`, rồi tạo từng ghế bằng `createSeat(roomId, seatRow, seatNumber, seatType)`. Không có công cụ vẽ sơ đồ ghế. |
| 55 | 376 | "tổng tiền theo số lượng **và loại ghế**" | Giá = `basePrice` × số ghế; **không** có phụ thu theo `seatType`. |
| 56 | 382, 250 | Admin "tìm kiếm vé theo mã vé, người dùng, phim, rạp hoặc thời gian" | API chỉ có `getBookings`, `getBookingsByUserId?userId=`, `getBookingsByShowtimeId?showtimeId=`. Lọc mã vé/phim/rạp/thời gian hiện do giao diện tự xử lý, hoặc ghi là hướng phát triển. |
| 57 | 359-360 | "xem và **cập nhật** thông tin, **sửa** và xóa" | Lặp từ ("cập nhật" = "sửa"). Viết: "xem danh sách, tra cứu, cập nhật (họ tên, SĐT, mật khẩu, vai trò) và xóa". |
| 58 | 341-342 | Khảo sát: "54% muốn đặt vé không cần tài khoản" | Sản phẩm **bắt buộc đăng nhập** (`createBooking` chỉ cho `CUSTOMER`). Nên nêu rõ hệ thống chọn hướng bắt buộc tài khoản và lý do (lịch sử vé, huỷ vé). |
| 59 | 306 | "**hơn một nửa** … gặp khó khăn" | 18% + 36% = **54%**. Nên viết "khoảng một nửa (54%)". |
| 60 | 295-296 | Tổng 46+34+24+20+18+14 = 156% | Câu hỏi chọn nhiều đáp án nhưng đoạn này **không nêu**. Thêm câu "câu hỏi cho phép chọn nhiều đáp án". |
| 61 | 256 | "Kết quả mong muốn" nằm trong mục 3 "Yêu cầu đối với hệ thống" | Chuyển ra thành đoạn riêng hoặc bỏ (Mở đầu đã có mục tương ứng). |
| 62 | 471 | Khách "**không có quyền** chọn ghế, đặt vé" | Đúng. Bổ sung: `/api/getShowtimeSeats` là **Public**, nên khách vẫn xem được sơ đồ ghế, chỉ không giữ/đặt ghế được. |
| 63 | 397-398 | "React 19 + Vite 8, Spring Boot 3.5.6…" | Đúng. Có thể ghi phiên bản chính xác: React **19.3.1**, Vite **8.3.5**, Spring Boot **3.5.6**, Spring Cloud **2025.0.0**, Java **21**. |
| 64 | 432-434 | "Toàn bộ bảng … **được tạo bằng script SQL** trong `database/migrations/`" | Chỉ `payments` được tạo trong migration; 11 bảng gốc đã có sẵn ở Supabase. Sửa: "các thay đổi schema (payments, enum, hot_rank, Google OAuth, index, composite FK) được quản lý bằng migration". |
| 65 | Toàn bảng | Thụt dòng/tab trong bảng: "Tên Use Case	", "Khách 	hàng", "4. …" | Còn ký tự tab trong ô bảng Word; dọn lại định dạng. Lỗi gõ: "tổng tiền**..**" (597). |

---

## 2. Sơ đồ kiến trúc (Mermaid)

### 2.1. Kiến trúc tổng thể

```mermaid
flowchart TB
    subgraph Client["Tầng giao diện"]
        SPA["CineRoom SPA<br/>React 19.3.1 + Vite 8.3.5<br/>localhost:5173 (proxy /api/** → gateway)"]
        ADMIN_UI["Khu quản trị (Admin)"]
        ADMIN_UI --- SPA
    end

    subgraph GW["Tầng cổng trung gian"]
        GATEWAY["api-gateway :8080<br/>Spring Cloud Gateway (server.webflux)<br/>GatewayJwtFilter: xác thực HS256, phân quyền theo rule<br/>X-User-Id / X-User-Role / X-Internal-Token"]
    end

    subgraph DISC["Hạ tầng"]
        EUREKA["eureka-server :8761<br/>Danh bạ dịch vụ"]
        MQ[("RabbitMQ<br/>mb.topic.exchange<br/>routing key payment.completed")]
        SEPAY["SePay<br/>VietQR + Webhook"]
        GMAIL["JavaMailSender<br/>(SMTP)"]
    end

    subgraph BIZ["Tầng nghiệp vụ — 6 dịch vụ"]
        USER["user-service :8084<br/>Tài khoản, đăng ký/đăng nhập<br/>JWT, BCrypt, Google OAuth"]
        MOVIE["movie-service :8081<br/>Phim, thể loại, suất chiếu<br/>trạng thái ghế showtime_seats"]
        VENUE["venue-service :8083<br/>Cụm rạp, phòng, ghế vật lý"]
        BOOKING["booking-service :8082<br/>Đơn đặt vé, chống trùng ghế<br/>thống kê doanh thu, scheduler hết hạn"]
        PAYMENT["payment-service :8086<br/>SePay QR, webhook, đối soát<br/>publish payment.completed"]
        NOTIF["notification-service :8087<br/>Consume event, gửi email vé"]
    end

    PG[("Tầng dữ liệu<br/>PostgreSQL 15+ trên Supabase<br/>pooler cổng 6543, SSL<br/>12 bảng dùng chung")]

    SPA -->|"HTTP/JSON + Bearer JWT"| GATEWAY
    GATEWAY -->|"lb:// (Eureka)"| USER
    GATEWAY --> MOVIE
    GATEWAY --> VENUE
    GATEWAY --> BOOKING
    GATEWAY --> PAYMENT
    GATEWAY -. "POST /api/sepayWebhook — public + API key" .-> SEPAY
    SEPAY -->|"Webhook"| GATEWAY

    BOOKING -->|"Feign: /internal/users/{id}/exists"| USER
    BOOKING -->|"Feign: getShowtimeById,<br/>/internal/showtime-seats/hold|release"| MOVIE
    BOOKING -->|"Feign: /internal/rooms/{id},<br/>/internal/seats/by-ids"| VENUE
    MOVIE -->|"Feign: /internal/rooms/**"| VENUE
    PAYMENT -->|"Feign: /internal/bookings/{id}"| BOOKING
    NOTIF -->|"Feign: /internal/users/{id}/contact,<br/>/internal/bookings/{id}"| USER
    NOTIF -->|"Feign: getMovieById, getShowtimeById"| MOVIE

    PAYMENT -->|"publish payment.completed"| MQ
    BOOKING -->|"publish payment.completed (vé CASH)"| MQ
    MQ -->|"consume"| BOOKING
    MQ -->|"consume"| NOTIF
    NOTIF --> GMAIL

    USER --> PG
    MOVIE --> PG
    VENUE --> PG
    BOOKING --> PG
    PAYMENT --> PG

    EUREKA -.- GATEWAY
```

### 2.2. Luồng giữ ghế và thanh toán (sequence)

```mermaid
sequenceDiagram
    autonumber
    actor KH as Khách hàng
    participant FE as CineRoom React
    participant GW as API Gateway
    participant BK as booking-service
    participant MV as movie-service
    participant SE as SePay
    participant PY as payment-service
    participant MQ as RabbitMQ
    participant NT as notification-service

    KH->>FE: Chọn phim → thành phố → rạp → ngày → suất → ghế
    FE->>GW: POST /api/holdShowtimeSeat showtimeId, seatId
    GW->>MV: X-User-Id (đã xác thực)
    MV->>MV: INSERT … ON CONFLICT → HOLDING, hold_until = now + 10 phút
    MV-->>FE: ShowtimeSeatView HOLDING
    FE->>FE: Hết 600 giây / bỏ chọn → POST /api/releaseShowtimeSeat

    FE->>GW: POST /api/createBooking showtimeId, seatIds, paymentMethod
    GW->>BK: CUSTOMER
    BK->>MV: Feign /api/getShowtimeById -> basePrice
    BK->>MV: Feign /internal/showtime-seats/hold -> BOOKED
    MV-->>BK: seatToShowtimeSeatId
    BK->>BK: Insert bookings PENDING + booking_details
    BK-->>FE: BookingResponse PENDING

    alt BANK_TRANSFER
        FE->>GW: POST /api/createPayment bookingId
        GW->>PY: X-User-Id
        PY->>BK: Feign /internal/bookings/{id} (PENDING, đúng chủ)
        PY-->>FE: 201 qrUrl, referenceCode DH + bookingId, bankName
        KH->>SE: Quét QR / chuyển khoản nội dung DH{id}
        SE->>GW: POST /api/sepayWebhook + Authorization Bearer key
        GW->>PY: public
        PY->>PY: Idempotent theo provider + provider_txn_id<br/>Đối soát transferAmount == totalAmount
        PY->>MQ: publish payment.completed (SUCCESS)
        MQ->>BK: onPaymentCompleted PENDING -> PAID
        MQ->>NT: gửi email vé — bookingCode, phim, suất, ghế
        FE->>GW: GET /api/getBookingById?id= — poll 5s, tối đa 3 phút
    else CASH
        KH->>KH: Thanh toán tại quầy
        FE->>GW: POST /api/confirmCashPayment?id= — ADMIN
        GW->>BK: PENDING → PAID, publish payment.completed
    end

    Note over BK,MV: Booking PENDING quá 15 phút → scheduler đặt EXPIRED và gọi<br/>/internal/showtime-seats/release để trả ghế về AVAILABLE.
```

---

## 3. Mã minh họa

Các đoạn dưới đây **rút gọn từ code thật** của dự án, bỏ JavaDoc/khoảng trắng để đưa vào Word.

### 3.1. Giữ ghế chống trùng (movie-service)

`ShowtimeServiceImpl` chỉ dựa vào một câu `INSERT … ON CONFLICT … WHERE` để PostgreSQL quyết định atomic. Hai request đồng thời cho cùng một ghế thì chỉ một request nhận được dòng `RETURNING`:

```java
private static final Duration HOLD_DURATION = Duration.ofMinutes(10);

private static final String HOLD_SEAT_SQL = """
        WITH allowed_showtime AS (
            SELECT showtime_id FROM showtimes
            WHERE showtime_id = :showtimeId AND status = 'SCHEDULED' AND start_time > now()
        )
        INSERT INTO showtime_seats (showtime_id, seat_id, status, hold_until, hold_by, updated_at)
        SELECT allowed_showtime.showtime_id, :seatId, 'HOLDING', :holdUntil, :holdBy, now()
        FROM allowed_showtime
        ON CONFLICT (showtime_id, seat_id) DO UPDATE
            SET status = 'HOLDING', hold_until = EXCLUDED.hold_until,
                hold_by = EXCLUDED.hold_by, updated_at = now()
            WHERE showtime_seats.status = 'AVAILABLE'
               OR (showtime_seats.status = 'HOLDING'
                   AND (showtime_seats.hold_by = EXCLUDED.hold_by
                        OR showtime_seats.hold_until <= now()))
        RETURNING showtime_seat_id
        """;

@Override
@Transactional
public ShowtimeSeatView holdShowtimeSeat(Long showtimeId, Long seatId, Long userId) {
    if (userId == null) {
        throw new IllegalArgumentException("Không xác định được người dùng. Vui lòng đăng nhập lại.");
    }
    String holdBy = String.valueOf(userId);
    OffsetDateTime holdUntil = OffsetDateTime.now().plus(HOLD_DURATION);

    List<?> rows = em.createNativeQuery(HOLD_SEAT_SQL)
            .setParameter("showtimeId", showtimeId)
            .setParameter("seatId", seatId)
            .setParameter("holdUntil", holdUntil)
            .setParameter("holdBy", holdBy)
            .getResultList();

    if (!rows.isEmpty()) {
        return new ShowtimeSeatView(((Number) rows.get(0)).longValue(), showtimeId, seatId,
                null, null, null, SeatStatus.HOLDING.name(), holdUntil);
    }
    // Không giữ được: phân biệt suất đã đóng / ghế đã bán / người khác đang giữ để trả lời đúng
    throwHoldRejection(showtimeId, seatId, holdBy);
    throw new ConflictException("Ghế này vừa được người khác giữ. Vui lòng chọn ghế khác.");
}

private void throwHoldRejection(Long showtimeId, Long seatId, String holdBy) {
    Showtime showtime = showtimeRepository.findById(showtimeId).orElse(null);
    if (showtime == null) {
        throw new ConflictException("Suất chiếu này không còn tồn tại. Vui lòng chọn suất khác.");
    }
    if (showtime.getStatus() != ShowtimeStatus.SCHEDULED) {
        throw new ConflictException("Suất chiếu này đã đóng bán vé. Vui lòng chọn suất khác.");
    }
    if (!showtime.getStartTime().isAfter(OffsetDateTime.now())) {
        throw new ConflictException("Suất chiếu này đã bắt đầu nên không thể giữ ghế. Vui lòng chọn suất khác.");
    }
    ShowtimeSeat row = showtimeSeatRepository
            .findByShowtime_ShowtimeIdAndSeatId(showtimeId, seatId).orElse(null);
    if (row == null) {
        throw new ConflictException("Ghế bạn chọn không thuộc phòng chiếu của suất này. Vui lòng chọn ghế khác.");
    }
    if (row.getStatus() == SeatStatus.BOOKED) {
        throw new ConflictException("Ghế này đã có người đặt. Vui lòng chọn ghế khác.");
    }
    ensureNotHeldByOther(row, holdBy);
}

private void ensureNotHeldByOther(ShowtimeSeat row, String holdBy) {
    if (row.getStatus() == SeatStatus.HOLDING
            && !isHoldExpired(row, OffsetDateTime.now())
            && !Objects.equals(holdBy, row.getHoldBy())) {
        throw new ConflictException("Ghế này đang được người khác giữ. Vui lòng chọn ghế khác.");
    }
}

private boolean isHoldExpired(ShowtimeSeat row, OffsetDateTime now) {
    return row.getStatus() == SeatStatus.HOLDING
            && (row.getHoldUntil() == null || !row.getHoldUntil().isAfter(now));
}
```

Chốt ghế khi tạo đơn (HOLDING → BOOKED, cùng cơ chế `ON CONFLICT`):

```java
private static final String BOOK_SEATS_SQL = """
        WITH allowed_showtime AS (
            SELECT showtime_id FROM showtimes WHERE showtime_id = :showtimeId
        )
        INSERT INTO showtime_seats (showtime_id, seat_id, status, hold_until, hold_by, updated_at)
        SELECT allowed_showtime.showtime_id, x.seat_id, 'BOOKED', NULL, NULL, now()
        FROM allowed_showtime JOIN unnest(array[LITERAL_SEAT_IDS]) AS x(seat_id) ON TRUE
        ON CONFLICT (showtime_id, seat_id) DO UPDATE
            SET status = 'BOOKED', hold_until = NULL, hold_by = NULL, updated_at = now()
            WHERE showtime_seats.status = 'AVAILABLE'
               OR (showtime_seats.status = 'HOLDING'
                   AND (showtime_seats.hold_by = :holdBy OR showtime_seats.hold_until <= now()))
        RETURNING seat_id
        """;

@Override
@Transactional
public SeatHoldResult bookSeats(Long showtimeId, List<Long> seatIds, String holdBy) {
    List<Long> requested = SeatIds.normalize(seatIds);
    String sql = BOOK_SEATS_SQL.replace("LITERAL_SEAT_IDS",
            requested.stream().map(String::valueOf).collect(Collectors.joining(",")));
    List<?> booked = em.createNativeQuery(sql)
            .setParameter("showtimeId", showtimeId)
            .setParameter("holdBy", holdBy)
            .getResultList();

    if (booked.size() >= requested.size()) {
        Map<Long, Long> seatToShowtimeSeatId = showtimeSeatRepository
                .findByShowtime_ShowtimeIdAndSeatIdIn(showtimeId, requested).stream()
                .collect(Collectors.toMap(ShowtimeSeat::getSeatId, ShowtimeSeat::getShowtimeSeatId));
        return SeatHoldResult.ok(seatToShowtimeSeatId);
    }
    Set<Long> bookedIds = booked.stream().map(id -> ((Number) id).longValue()).collect(Collectors.toSet());
    List<Long> unavailable = requested.stream().filter(id -> !bookedIds.contains(id)).toList();
    return new SeatHoldResult(false, unavailable,
            "Một hoặc nhiều ghế đã được đặt / đang giữ", Map.of());
}
```

Ghi chú: vì service tự tính tiền nên `totalAmount = basePrice × seatIds.size()`. Hệ thống **không** áp giá riêng cho `VIP/COUPLE`.

### 3.2. JWT (user-service phát hành, gateway xác thực)

**Sinh token** — thuật toán cố định **HS256** (`Jwts.SIG.HS256`), secret tối thiểu 32 ký tự, fail-fast lúc khởi động (`JwtProperties`):

```java
@Service
@RequiredArgsConstructor
public class JwtServiceImpl implements JwtService {
    private static final String CLAIM_EMAIL = "email";
    private static final String CLAIM_ROLE  = "role";
    private static final String CLAIM_TYPE  = "type";
    private static final String CLAIM_TYPE_ACCESS  = "access";
    private static final String CLAIM_TYPE_REFRESH = "refresh";

    private final JwtProperties jwtProperties;
    // jwt.access-expiration-ms  = 7_200_000    (2 giờ)
    // jwt.refresh-expiration-ms = 604_800_000  (7 ngày)
    // jwt.issuer                = mtbs-user-service
    // jwt.secret                = ${JWT_SECRET}  (>= 32 ký tự)

    @Override
    public String generateAccessToken(User user) {
        return buildToken(user, CLAIM_TYPE_ACCESS, jwtProperties.accessExpirationMs(), false);
    }

    @Override
    public String generateRefreshToken(User user) {
        return buildToken(user, CLAIM_TYPE_REFRESH, jwtProperties.refreshExpirationMs(), true);
    }

    private SecretKey signingKey() {
        return Keys.hmacShaKeyFor(jwtProperties.secret().getBytes(StandardCharsets.UTF_8));
    }

    private String buildToken(User user, String type, long ttlMs, boolean withJti) {
        Date now = new Date();
        var builder = Jwts.builder()
                .subject(String.valueOf(user.getUserId()))
                .claim(CLAIM_EMAIL, user.getEmail())
                .claim(CLAIM_ROLE, user.getRole().name())   // CUSTOMER | ADMIN
                .claim(CLAIM_TYPE, type)
                .issuer(jwtProperties.issuer())
                .issuedAt(now)
                .expiration(new Date(now.getTime() + ttlMs));
        if (withJti) {
            builder.id(UUID.randomUUID().toString());  // refresh token có jti
        }
        return builder.signWith(signingKey(), Jwts.SIG.HS256).compact();
    }

    @Override
    public Claims parseAndVerify(String token) {
        try {
            return Jwts.parser()
                    .verifyWith(signingKey())
                    .requireIssuer(jwtProperties.issuer())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
        } catch (JwtException | IllegalArgumentException ex) {
            throw new InvalidTokenException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        }
    }
}
```

**Xác thực ở Gateway** — gateway chỉ chấp nhận `type = access` và kiểm tra quyền theo bảng rule. Sau đó gateway gắn `X-User-Id` / `X-User-Role` và **xoá** header do client gửi để không bị giả mạo:

```java
@Component
public class GatewayJwtFilter implements GlobalFilter, Ordered {
    static final String USER_ID_HEADER        = "X-User-Id";
    static final String USER_ROLE_HEADER      = "X-User-Role";
    static final String INTERNAL_TOKEN_HEADER = "X-Internal-Token";

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        var request = exchange.getRequest();
        GatewayAuthorizationRules.Access access = GatewayAuthorizationRules.requiredAccess(request);

        if (access == GatewayAuthorizationRules.Access.INVALID) {
            return writeError(exchange, HttpStatus.NOT_FOUND, NOT_FOUND_BODY);
        }
        if (access == GatewayAuthorizationRules.Access.PUBLIC) {
            return forward(exchange, chain, null);   // vẫn gắn X-Internal-Token, không gắn X-User-Id
        }

        String token = bearerToken(request);
        if (token == null) {
            return writeError(exchange, HttpStatus.UNAUTHORIZED, UNAUTHORIZED_BODY);
        }
        JwtVerifier.VerifiedUser user;
        try {
            user = jwtVerifier.verify(token);
        } catch (JwtException | IllegalArgumentException ex) {
            return writeError(exchange, HttpStatus.UNAUTHORIZED, UNAUTHORIZED_BODY);
        }
        if (!GatewayAuthorizationRules.allows(access, user.role())) {
            return writeError(exchange, HttpStatus.FORBIDDEN, FORBIDDEN_BODY);
        }
        return forward(exchange, chain, user);
    }

    private Mono<Void> forward(ServerWebExchange exchange, GatewayFilterChain chain,
                               JwtVerifier.VerifiedUser user) {
        var mutated = exchange.getRequest().mutate()
                .headers(headers -> {
                    headers.remove(USER_ID_HEADER);          // chống client tự khai danh tính
                    headers.remove(USER_ROLE_HEADER);
                    headers.remove(INTERNAL_TOKEN_HEADER);
                    if (user != null) {
                        headers.set(USER_ID_HEADER, String.valueOf(user.userId()));
                        headers.set(USER_ROLE_HEADER, user.role());
                    }
                    headers.set(INTERNAL_TOKEN_HEADER, properties.internalToken());
                })
                .build();
        return chain.filter(exchange.mutate().request(mutated).build());
    }
}

// JwtVerifier.verify(): bắt buộc issuer + thuật toán HS256 + claim type == "access"
// + role thuộc {CUSTOMER, ADMIN}; trả về VerifiedUser(subject, role).
```

Quy ước đầu vào chính (rút từ `GatewayAuthorizationRules`):

| Endpoint | Quyền |
|---|---|
| `/api/auth/**` | PUBLIC |
| `GET /api/getMovies, getShowtimeSeats, getCinemas …` | PUBLIC |
| `POST /api/createBooking` | CUSTOMER (Admin **không** được đặt vé) |
| `POST /api/holdShowtimeSeat`, `releaseShowtimeSeat` | CUSTOMER/ADMIN |
| `POST/PUT/DELETE` movie, genre, showtime, cinema, room, seat, user | ADMIN |
| `POST /api/sepayWebhook` | PUBLIC (xác thực bằng API key ở payment-service) |

### 3.3. Webhook SePay (payment-service)

Controller chỉ kiểm tra API key rồi chuyển cho service. Service là nơi xử lý **idempotent** theo `provider_txn_id`, đối soát số tiền rồi **publish** event; method trả về `void` nên lỗi nghiệp vụ không làm webhook trả lỗi (SePay khỏi retry vô hạn):

```java
@RestController
@RequestMapping("/api")
public class SepayController {
    private static final String BEARER_PREFIX = "Bearer ";

    @PostMapping("/sepayWebhook")
    public ResponseEntity<String> sepayWebhook(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestHeader(value = "X-Secret-Key", required = false) String secretKey,
            @RequestBody SePayWebhookDto request) {

        if (!isAuthorizedCaller(authorization, secretKey)) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("API key không hợp lệ");
        }
        paymentService.processSePayWebhook(request);
        return ResponseEntity.ok("Xử lý Webhook SePay thành công");
    }

    private boolean isAuthorizedCaller(String authorization, String secretKey) {
        String webhookApiKey = sepayProperties.webhookApiKey();
        if (!StringUtils.hasText(webhookApiKey)) {
            return true; // chưa cấu hình: chỉ dùng khi dev, có log cảnh báo
        }
        if (StringUtils.hasText(secretKey) && webhookApiKey.equals(secretKey)) {
            return true;
        }
        return StringUtils.hasText(authorization)
                && authorization.startsWith(BEARER_PREFIX)
                && webhookApiKey.equals(authorization.substring(BEARER_PREFIX.length()));
    }
}
```

```java
@Slf4j
@Service
@RequiredArgsConstructor
public class PaymentService {
    private static final String PROVIDER_SEPAY = "SEPAY";

    @Transactional
    public void processSePayWebhook(SePayWebhookDto request) {
        if (!"in".equalsIgnoreCase(request.getTransferType())) {
            return;                                   // bỏ qua giao dịch tiền ra
        }
        String content = request.getContent();
        if (content == null) {
            return;
        }
        Long bookingId = extractBookingIdFromContent(
                content.toUpperCase(), sepayProperties.bookingPrefix().toUpperCase()); // "DH123", "DH-123"
        if (bookingId == null) {
            log.warn("[payment-service] Không tìm thấy mã đối soát trong nội dung: {}", content);
            return;
        }

        // 1) Idempotent: SePay có thể retry cùng một giao dịch
        String providerTxnId = request.getId() == null ? null : String.valueOf(request.getId());
        if (providerTxnId != null
                && paymentRepository.existsByProviderAndProviderTxnId(PROVIDER_SEPAY, providerTxnId)) {
            return;
        }

        // 2) Đọc booking qua Feign để đối soát, không tin số tiền phía client
        BookingPaymentView booking;
        try {
            booking = bookingClient.getBooking(bookingId);
        } catch (FeignException.NotFound ex) {
            return;
        }
        if (!"PENDING".equalsIgnoreCase(booking.status())) {
            recordFailed(bookingId, request, providerTxnId,
                    "Booking đang ở trạng thái " + booking.status() + ", không nhận thanh toán");
            return;
        }

        // 3) Đối soát số tiền
        if (booking.totalAmount() == null || request.getTransferAmount() == null
                || booking.totalAmount().compareTo(request.getTransferAmount()) != 0) {
            recordFailed(bookingId, request, providerTxnId,
                    "Số tiền không khớp: cần " + booking.totalAmount()
                            + ", nhận " + request.getTransferAmount());
            return;
        }

        // 4) Khóa payment PENDING của booking (hai webhook đồng thời: chỉ một thắng)
        Optional<Payment> pending = paymentRepository
                .findFirstByBookingIdAndStatusOrderByPaymentIdDesc(bookingId, PaymentStatus.PENDING);
        if (pending.isPresent()) {
            Payment payment = pending.get();
            payment.setAmount(request.getTransferAmount());
            payment.setStatus(PaymentStatus.SUCCESS);
            payment.setProviderTxnId(providerTxnId);
            payment.setRawPayload(objectMapper.valueToTree(request));
            payment.setPaidAt(OffsetDateTime.now());
            paymentRepository.save(payment);
        } else {
            int inserted = paymentRepository.insertSuccessIfAbsent(
                    bookingId, request.getTransferAmount(), providerTxnId,
                    referenceCode(bookingId), rawPayload(request), OffsetDateTime.now());
            if (inserted == 0) {
                return;
            }
        }

        // 5) Bất đồng bộ: booking-service PAID, notification-service gửi email vé
        rabbitTemplate.convertAndSend(RabbitMQConfig.EXCHANGE, Topics.PAYMENT_COMPLETED,
                new PaymentCompletedEvent(UUID.randomUUID(), bookingId, booking.userId(),
                        request.getTransferAmount(), OffsetDateTime.now(),
                        PaymentCompletedEvent.STATUS_SUCCESS,
                        PaymentCompletedEvent.METHOD_BANK_TRANSFER,
                        booking.bookingCode()));
    }

    @Transactional
    public String createSePayPayment(Long bookingId, Long userId) {
        BookingPaymentView booking = loadOwnedPendingBooking(bookingId, userId); // 404 nếu không phải chủ, 409 nếu không PENDING
        BigDecimal amount = booking.totalAmount();
        String referenceCode = referenceCode(bookingId);   // bookingPrefix + bookingId, mặc định "DH"
        String qrUrl = String.format("https://qr.sepay.vn/img?acc=%s&bank=%s&amount=%s&des=%s",
                sepayProperties.accountNumber(), sepayProperties.bankName(),
                amount.toPlainString(), referenceCode);
        paymentRepository.upsertPendingPayment(bookingId, amount, referenceCode, qrUrl);
        return qrUrl;
    }
}
```

**Lắng nghe event ở booking-service** (idempotent: chỉ xử lý khi booking còn `PENDING`):

```java
@Component
@RequiredArgsConstructor
public class PaymentCompletedListener {
    private final BookingRepository bookingRepository;
    private final BookingSeatReleaser seatReleaser;

    @RabbitListener(queues = RabbitMQConfig.BOOKING_QUEUE)   // "q.payment-completed.booking"
    @Transactional
    public void onPaymentCompleted(PaymentCompletedEvent event) {
        bookingRepository.findById(event.bookingId()).ifPresentOrElse(booking -> {
            if (PaymentCompletedEvent.STATUS_SUCCESS.equalsIgnoreCase(event.status())) {
                if (booking.getStatus() == BookingStatus.PENDING) {
                    booking.setStatus(BookingStatus.PAID);
                    bookingRepository.save(booking);
                }
            } else if (PaymentCompletedEvent.STATUS_FAILED.equalsIgnoreCase(event.status())) {
                if (booking.getStatus() == BookingStatus.PENDING) {
                    booking.setStatus(BookingStatus.CANCELLED);
                    bookingRepository.save(booking);
                    seatReleaser.release(booking);        // trả ghế
                }
            }
        }, () -> log.warn("Không tìm thấy bookingId={} — bỏ qua event", event.bookingId()));
    }
}
```

Cấu hình: exchange `mb.topic.exchange` (TopicExchange, durable) → routing key `payment.completed` → queue `q.payment-completed.booking` và `q.payment-completed.notification`.

### 3.4. Đoạn ngắn nên thêm vào báo cáo: hết hạn giữ ghế

*Hiện báo cáo chỉ nói "giải phóng ghế theo quy tắc đã xác định" mà **không nêu con số**. Có 2 cơ chế:*

```java
// movie-service: giữ chỗ 10 phút
private static final Duration HOLD_DURATION = Duration.ofMinutes(10);

// booking-service: đơn PENDING quá 15 phút (cấu hình được) → EXPIRED + trả ghế
@Value("${app.booking.pending-expiry-minutes:15}")
private long pendingExpiryMinutes;

@Scheduled(fixedDelayString = "${app.booking.expiry-check-interval-ms:60000}",
           initialDelayString = "${app.booking.expiry-initial-delay-ms:60000}")
public void expireStalePendingBookings() {
    int expired = bookingService.expireStalePendingBookings();
}
```

Logic trong `expireStalePendingBookings()`: vé `CASH` **bỏ qua**. Các vé khác được cập nhật có điều kiện bằng `UPDATE … WHERE status = 'PENDING'` (guard) để không hạ nhầm đơn vừa được webhook trả `PAID`. Sau đó gọi release ghế.

---

## 4. Những chỗ **không kiểm chứng được** từ repo (cần chạy `\d <bảng>` trên Supabase)

Repo chỉ có migration `001–006`, không có CREATE TABLE gốc. Vì vậy phải đối chiếu trực tiếp DB trước khi chốt:

- Default `UPCOMING` (movies.status), `2D` (rooms.room_type), `NORMAL` (seats.seat_type), `SCHEDULED` (showtimes.status).
- CHECK `duration_minutes > 0`, `total_seats >= 0`, `seat_number > 0`.
- ON DELETE (CASCADE/NO ACTION) của các FK: movie_genres, cinemas→rooms, rooms→seats, movies/rooms→showtimes, showtime_seats, users→bookings, bookings→showtimes, bookings→booking_details.
- PK gồm `(movie_id, genre_id)` của movie_genres.

Đã xác nhận **đúng** trong migration: composite FK `booking_details(showtime_seat_id, seat_id) → showtime_seats`, `ck_showtime_time`, `ck_hold_coherence`, UNIQUE `seats(room_id, seat_row, seat_number)`, UNIQUE `rooms(cinema_id, name)`, `bookings.booking_time DEFAULT now()`, `payments` FK → bookings.
