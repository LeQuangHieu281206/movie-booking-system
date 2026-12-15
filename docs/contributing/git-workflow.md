# Quy ước branch và commit

Áp dụng cho toàn repo. Mục tiêu: đọc log là hiểu commit làm gì, phạm vi nào, và có phải
breaking change hay không.

## Nhánh

| Nhánh | Vai trò |
| --- | --- |
| `main` | Bản chạy được, đã qua `mvn test` + `npm test` |
| `feat/<mô-tả-ngắn>` | Phát triển một chức năng, ví dụ `feat/phim-hot` |
| `fix/<mô-tả-ngắn>` | Sửa lỗi, ví dụ `fix/ghe-khong-nha` |
| `docs/<mô-tả-ngắn>` | Chỉ tài liệu |

Quy trình: tạo nhánh từ `main` → commit theo quy ước → mở pull request (hoặc tự merge
nếu nhóm nhỏ) → xoá nhánh sau khi gộp. Không commit trực tiếp vào `main` khi đang có
người khác làm cùng file.

## Định dạng commit

```
<type>(<scope>): <subject>

[body - vì sao thay đổi, không phải kể lại code]

[footer - breaking change, refs]
```

Toàn bộ subject, body, footer viết **tiếng Việt**; giữ nguyên tên kỹ thuật (class,
endpoint, biến môi trường) và các từ khoá `BREAKING CHANGE`, `Refs`. Subject nên dưới
50 ký tự, tối đa **72 ký tự**, không kết thúc bằng dấu chấm.

### type

| type | Dùng khi |
| --- | --- |
| `feat` | Thêm chức năng mới cho người dùng |
| `fix` | Sửa lỗi đang hoạt động sai |
| `refactor` | Đổi cấu trúc mã, không đổi hành vi |
| `perf` | Cải thiện hiệu năng |
| `style` | Chỉ format, khoảng trắng, dấu chấm phẩy; không đổi logic và không đổi giao diện người dùng thấy |
| `test` | Thêm/sửa test |
| `docs` | Tài liệu, README, comment |
| `build` | Maven, npm, Docker, dependency |
| `ci` | Pipeline, script CI |
| `chore` | Việc lặt vặt khác |
| `revert` | Hoàn tác commit trước |

Thay đổi giao diện người dùng nhìn thấy (CSS, bố cục) **không** dùng `style`: dùng
`feat` nếu thêm/đổi có chủ đích, `fix` nếu sửa giao diện bị lỗi.

### scope

Tên service hoặc module bị ảnh hưởng, viết thường: `payment-service`,
`booking-service`, `user-service`, `movie-service`, `venue-service`,
`notification-service`, `api-gateway`, `eureka-server`, `frontend`, `infra`, `docs`.

Nhiều scope thì lấy scope chính, phần còn lại ghi trong body. Bỏ scope nếu thay đổi
chạm toàn repo.

`infra` là scope chỉ nơi thay đổi (docker-compose, cấu hình triển khai dùng chung);
type vẫn chọn theo bản chất:

- Sửa Dockerfile, docker-compose, dependency → `build(infra)`
- Sửa pipeline, script CI → `ci(infra)`
- Việc vặt khác trong hạ tầng → `chore(infra)`

### subject

Viết tiếng Việt, mô tả **kết quả**; bắt đầu bằng động từ thường: `thêm`, `sửa`, `bỏ`,
`đổi`, `tách`, `gộp`; nêu đối tượng cụ thể.

Đạt:

```
fix(payment-service): xác nhận thanh toán SePay ngay tại webhook
feat(frontend): thêm bộ lọc suất chiếu theo rạp
refactor(booking-service): tách logic giữ ghế khỏi BookingServiceImpl
docs(docs): tái cấu trúc thư mục tài liệu theo chuẩn
```

Không đạt:

```
fix: sửa lỗi
update
Sửa các lỗi liên quan
```

### body

- Cách subject một dòng trống, ngắt dòng ở 72 ký tự.
- Giải thích **vì sao** và **ảnh hưởng gì**, không kể lại từng dòng mã.
- Nêu rủi ro, migration, biến môi trường mới nếu có.

### footer

```
BREAKING CHANGE: đổi response /api/getBookings trả về mảng có phân trang
Refs: #12
```

`BREAKING CHANGE:` bắt buộc khi API, schema hoặc cấu hình cũ không còn chạy được; ghi
rõ cần đổi gì.

### revert

Subject giữ nguyên subject của commit bị hoàn tác, đặt trong dấu nháy; body ghi hash và
lý do.

```
revert(payment-service): hoàn tác "xác nhận thanh toán SePay ngay tại webhook"

Hoàn tác commit a1b2c3d vì làm lệch trạng thái đơn khi SePay gửi webhook trùng.
Sẽ làm lại sau khi có cơ chế chống xử lý lặp.
```

## Trước khi commit

1. Chạy kiểm thử tối thiểu: `mvn -q test` (backend) và `npm test -- --run` (frontend).
2. `git status` — không có file sinh tự động (`target/`, `node_modules/`, `dist/`, log).
3. Không có secret trong diff: kiểm `.env`, `application.yml`, `application.properties`.
4. Cập nhật tài liệu liên quan (xem bảng cuối
   [coding-convention.md](coding-convention.md#6-tài-liệu-đi-kèm-thay-đổi)).
5. Hiển thị message và danh sách file, chờ người phụ trách xác nhận nếu nhóm yêu cầu.

## Quy tắc nội dung

- Một commit = một thay đổi logic; không gộp nhiều task không liên quan.
- Không commit file sinh tự động (`target/`, `dist/`, log, `.env`).
- Không commit secret; cấu hình dùng biến môi trường, commit placeholder.
- Commit phải build được.
