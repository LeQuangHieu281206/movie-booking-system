# Quy ước viết mã

Mục tiêu: người mới đọc 5 phút là biết chỗ nào chứa gì và sửa vào đâu. Quy ước dưới
đây là hiện trạng của repo, không phải đề xuất cho tương lai.

## 1. Cấu trúc mã nguồn

### Backend (Java 21, Spring Boot)

Mỗi service là một module Maven, package gốc `com.ttcsn.<miền>`:

```
<service>/src/main/java/com/ttcsn/<miền>/
├── <Miền>ServiceApplication.java   # điểm vào
├── config/                         # cấu hình (security, feign, rabbit, openapi)
├── controller/                     # REST endpoint, chỉ nhận/trả DTO
├── dto/request, dto/response/       # request/response, dùng record
├── entity/ (+ entity/enums)        # ánh xạ bảng JPA
├── repository/                     # Spring Data JPA
├── service/ + service/impl/        # nghiệp vụ; interface tách khỏi cài đặt
├── client/                         # OpenFeign sang service khác
├── exception/                      # exception riêng của miền
└── scheduling/                     # job định kỳ (nếu có)
```

`common/` chứa thứ dùng cho nhiều service: DTO chia sẻ, event RabbitMQ, `ErrorResponse`,
`GlobalExceptionHandler`, hằng số và dialect. Không đặt nghiệp vụ riêng của một service
vào `common/`.

### Frontend (React 19 + Vite)

```
frontend-react/src/
├── pages/          # một trang = một file, đặt tên PascalCase (Booking.jsx, Tickets.jsx)
├── pages/admin/    # các trang quản trị
├── components/     # component dùng lại (UI.jsx, PaymentPanel.jsx, …)
├── services/       # gọi API: api.js, auth.js, session.js
├── lib/            # hàm tiện ích thuần
└── styles/         # CSS theo khối, kèm token màu/khoảng cách
```

## 2. Đặt tên

| Loại | Quy ước | Ví dụ |
| --- | --- | --- |
| Package Java | chữ thường, một từ | `com.ttcsn.booking.scheduling` |
| Lớp Java | PascalCase, hậu tố theo vai trò | `BookingServiceImpl`, `SeatIdsRequest`, `MovieNotFoundException` |
| Phương thức Java | camelCase, động từ + đối tượng | `holdShowtimeSeat`, `releaseSeats`, `confirmCashPayment` |
| Hằng số | UPPER_SNAKE | `HOLD_DURATION`, `SEATS_CACHE_TTL_MS` |
| Bảng, cột SQL | snake_case, số ít/số nhiều theo thực thể | `showtime_seats`, `hold_until` |
| ENUM SQL | UPPER_SNAKE cho giá trị, hậu tố `_enum` cho kiểu | `booking_status_enum` = `PENDING, PAID, …` |
| Endpoint | verb-path, tham số qua query | `GET /api/getShowtimeSeats?showtimeId=` |
| Biến môi trường | UPPER_SNAKE, có tiền tố miền | `SEPAY_WEBHOOK_API_KEY`, `JWT_SECRET` |
| File React | PascalCase cho trang/component, camelCase cho service | `AdminHot.jsx`, `api.js` |
| Test | `<LớpCầnTest>Test` (Java), `*.test.jsx` (React) | `BookingServiceImplTest` |

Endpoint cố ý theo dạng `verb-path` (`/api/getMovies`, `/api/createBooking`) vì đề bài
và báo cáo dùng thống nhất dạng này; không đổi sang REST thuần để tránh lệch tài liệu.

## 3. Quy ước viết mã Java

- DTO dùng `record`; entity dùng class có `@Getter/@Setter` hoặc Lombok như hiện tại.
- Controller không chứa nghiệp vụ: chỉ validate, gọi service, trả `ResponseEntity`.
- Ném `RuntimeException` có nghĩa; `GlobalExceptionHandler` trong `common/` map sang
  `ErrorResponse` với đúng mã HTTP.
- Không log mật khẩu, token, số tài khoản đầy đủ; log theo `bookingCode`/`paymentId`.
- Câu SQL phức tạp (giữ ghế, đánh dấu đã bán) đặt thành hằng `static final String` ngay
  trong lớp service để dễ soát, không rải trong repository.
- Không nối chuỗi SQL từ input; luôn dùng tham số (`:seatId`, `@Param`).
- Số liệu thời gian dùng `OffsetDateTime`/`timestamptz`, không dùng `Date`.

## 4. Quy ước viết mã React

- Gọi API qua `src/services/api.js`, không `fetch` rải rác trong component.
- Trạng thái phiên (token, người dùng) đi qua `session.js`; không đọc `localStorage`
  trực tiếp trong component.
- Component nhận dữ liệu qua props, không tự gọi API nếu đã có component cha lo.
- Định dạng tiền và ngày bằng hàm tiện ích trong `lib/`, không viết lại mỗi trang.
- Mọi chuỗi hiển thị là tiếng Việt, có dấu; câu lỗi phải nói người dùng cần làm gì.
- Kiểm tra trạng thái rỗng và trạng thái đang tải (dùng `Skeleton.jsx`).

## 5. Định dạng và kiểm tra trước khi commit

```bash
mvn -q test                 # backend
cd frontend-react && npm test -- --run && npm run lint
```

- Thụt lề 4 dấu cách cho Java, 2 dấu cách cho JS/CSS/JSON/YAML.
- Không commit `target/`, `node_modules/`, `dist/`, `.env`, log.
- Không đổi tên endpoint hay cột SQL mà không cập nhật
  `docs/api/openapi.yaml` và `docs/database/data-dictionary.md`.

## 6. Tài liệu đi kèm thay đổi

| Thay đổi | Cập nhật |
| --- | --- |
| Thêm/sửa endpoint | `docs/api/openapi.yaml`, `docs/api/error-codes.md` nếu có mã lỗi mới |
| Thêm/sửa bảng hoặc cột | `docs/database/schema.sql`, `docs/database/data-dictionary.md`, migration mới |
| Thêm service | `docs/architecture/overview.md`, `docker-compose.yml`, `GatewayAuthorizationRules` |
| Đổi quy tắc nghiệp vụ ghế/đơn | `docs/flows/seat-locking.md`, `docs/requirements/user-stories.md` |
| Thêm quyết định kiến trúc | `docs/architecture/decisions/NNN-*.md` |

## 7. Liên quan

- Quy ước commit và branch: [git-workflow.md](git-workflow.md)
- Phân công công việc: [phan-cong.md](phan-cong.md)
- Chạy và kiểm thử: [../guides/testing.md](../guides/testing.md)
