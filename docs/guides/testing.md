# Kiểm thử

Bốn lớp kiểm thử đang có: unit/integration của backend (JUnit), test của frontend
(Vitest + Testing Library), kiểm thử API đầu-cuối bằng Postman/Newman, và kiểm thử thủ
công trên stack Docker. Số liệu hiện tại: **182 test tự động đều đạt** (112 backend + 70
frontend).

## 1. Backend — JUnit 5

```bash
mvn test                    # toàn bộ, 9 module
mvn -pl booking-service test            # một module
mvn -pl booking-service test -Dtest=ShowtimeSeatServiceTest   # một lớp
mvn -pl movie-service test -DfailIfNoTests=false
```

| Module | Số test |
| --- | --- |
| api-gateway | 34 |
| booking-service | 35 |
| payment-service | 22 |
| user-service | 10 |
| notification-service | 6 |
| movie-service | 5 |
| **Tổng** | **112** |

Trọng tâm các test backend:

- Giữ/nhả ghế, nhả nhầm ghế của người khác, quyền ADMIN.
- Không lộ `holdBy` trong JSON sơ đồ ghế.
- Server tự tính `userId`/`totalAmount`, bỏ qua giá trị client gửi.
- Huỷ/xoá đơn: `PENDING` nhả ghế, `PAID` không nhả.
- Hết hạn đơn `PENDING`; đơn `CASH` không bị job đánh hết hạn.
- Webhook SePay: đúng tiền, trùng `provider_txn_id`, sai tiền.
- Gateway: thiếu/sai token, CUSTOMER gọi API admin, path biến thể.

## 2. Frontend — Vitest

```bash
cd frontend-react
npm install
npm test                 # chạy một lần (CI)
npm run test:watch       # chế độ theo dõi
```

70 test bao phủ: chọn ghế và gợi ý ghế liền nhau, phân trang danh sách, luồng đăng nhập,
các trang quản trị, định dạng tiền và ngày.

## 3. API đầu-cuối — Postman / Newman

Yêu cầu: hệ thống đang chạy và có tài khoản mẫu (CUSTOMER, ADMIN, CUSTOMER thứ hai).

```bash
npx newman run docs/api/postman-collection.json \
  -e docs/api/postman-environment.json \
  --reporter-json-export postman/newman-report.json
```

- Collection gồm 16 test case (PRE0 → TC16), chạy đúng thứ tự; mỗi folder là một test case.
- Environment cần điền `customerEmail/Password`, `adminEmail/Password`,
  `customer2Email/Password`, `sepayWebhookApiKey`.
- Sinh lại collection sau khi sửa nguồn: `python3 postman/generate_collection.py`
  (nguồn bảng test case: `postman/case_table.md`).
- Hướng dẫn chi tiết: `postman/huong-dan-chay.md`.
- Bảng đối chiếu kết quả: [../report/test-case-api-report.md](../report/test-case-api-report.md).

## 4. Kiểm thử thủ công trên stack Docker

```bash
docker compose up -d --build && docker compose ps
```

| Hạng mục | Cách kiểm tra | Kết quả mong đợi |
| --- | --- | --- |
| Container | `docker compose ps` | 10 container Up, eureka/rabbit healthy |
| Frontend | `curl -I http://localhost:5173` | 200 OK |
| Gateway | `curl http://localhost:9080/api/getMovies` | 200, JSON danh sách phim |
| Eureka | `curl -I http://localhost:9761` | 200 OK |
| RabbitMQ UI | `curl http://localhost:15673/api/overview` | 200 OK |
| Webhook thiếu key | `curl -X POST http://localhost:9080/api/sepayWebhook` | 401 |
| API admin không token | `curl http://localhost:9080/api/getAllBookings` | Bị chặn (404 default-deny) |

Kịch bản tay cho luồng đặt vé: chọn phim → suất → ghế → thanh toán → xem "Vé của tôi"
→ huỷ vé → kiểm tra ghế được nhả.

## 5. Viết test mới

Quy ước:

1. Test backend đặt trong `src/test/java/...`, tên lớp `<LớpCầnTest>Test`.
2. Dùng `@WebMvcTest` cho controller, `@DataJpaTest`/mock repository cho service.
3. Một test = một hành vi, tên hàm nói rõ kỳ vọng
   (`holdSeat_whenSeatAlreadyHeld_throwsConflict`).
4. Test frontend đặt cạnh mã (`*.test.jsx`) dùng Vitest, mock `fetch` thay vì gọi mạng thật.
5. Không để test phụ thuộc thứ tự chạy hoặc dữ liệu có sẵn trên Supabase; nếu cần dữ
   liệu thì tạo trong `@BeforeEach`.

## 6. Trước khi nộp bài

```bash
mvn -q test
cd frontend-react && npm test -- --run
```

Checklist đầy đủ: [nop-bai.md](nop-bai.md).
