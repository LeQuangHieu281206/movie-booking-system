# Từ điển dữ liệu CineRoom

Mô tả 12 bảng của database PostgreSQL dùng chung cho cả 6 service nghiệp vụ. Script
tạo bảng: [schema.sql](schema.sql); script migration gốc: `database/migrations/`;
sơ đồ: [erd.png](erd.png).

Quy ước chung:

- Khoá chính dùng `bigint GENERATED ALWAYS AS IDENTITY`.
- Mọi bảng nghiệp vụ có `created_at`, `updated_at` kiểu `timestamptz`, mặc định `now()`.
- Tiền dùng `numeric(12,0)` đơn vị VNĐ, không lưu phần lẻ.
- Cột trạng thái dùng ENUM native của PostgreSQL (xem mục cuối).

## Bảng `users`

Tài khoản đăng nhập của khách hàng và quản trị viên. Chủ sở hữu: `user-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| user_id | bigint | PK, identity | Mã người dùng |
| full_name | text | not null | Họ tên hiển thị |
| email | text | not null, unique | Tên đăng nhập |
| password_hash | text | null | Mật khẩu BCrypt; null khi đăng nhập Google |
| phone_number | varchar(12) | null | Số điện thoại liên hệ |
| role | user_role_enum | not null, default CUSTOMER | Phân quyền |
| auth_provider | varchar(20) | not null, default LOCAL, check LOCAL/GOOGLE | Nguồn xác thực |
| google_id | varchar(255) | null, unique | Mã người dùng do Google trả về |
| created_at, updated_at | timestamptz | not null, default now() | Thời điểm tạo/cập nhật |

## Bảng `movies`

Phim trong hệ thống. Chủ sở hữu: `movie-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| movie_id | bigint | PK, identity | Mã phim |
| title | text | not null | Tên phim |
| description | text | null | Tóm tắt nội dung |
| duration_minutes | smallint | check > 0 | Thời lượng (phút) |
| language | text | null | Ngôn ngữ/phụ đề |
| release_date | date | null | Ngày khởi chiếu |
| poster_url, trailer_url | text | null | Đường dẫn poster, trailer |
| age_restriction | age_restriction_enum | null | Giới hạn độ tuổi |
| status | movie_status_enum | not null, default UPCOMING | Trạng thái chiếu |
| director, actors | text | null | Đạo diễn, dàn diễn viên |
| hot_rank | smallint | null | Thứ tự phim hot; null = không nằm trong khối phim hot |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

## Bảng `genres` và `movie_genres`

Danh mục thể loại và bảng nối nhiều-nhiều với phim. Chủ sở hữu: `movie-service`.

| Bảng | Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- | --- |
| genres | genre_id | bigint | PK, identity | Mã thể loại |
| genres | name | text | not null, unique | Tên thể loại |
| movie_genres | movie_id | bigint | PK, FK movies | Phim |
| movie_genres | genre_id | bigint | PK, FK genres | Thể loại |

Khoá chính ghép `(movie_id, genre_id)` chặn gán trùng thể loại cho một phim.

## Bảng `cinemas`

Cụm rạp. Chủ sở hữu: `venue-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| cinema_id | bigint | PK, identity | Mã cụm rạp |
| name | text | not null | Tên rạp |
| address | text | not null | Địa chỉ |
| city | text | not null | Tỉnh/thành phố, dùng để lọc |
| phone_number | varchar(12) | null | Hotline |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

## Bảng `rooms`

Phòng chiếu thuộc một cụm rạp. Chủ sở hữu: `venue-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| room_id | bigint | PK, identity | Mã phòng |
| cinema_id | bigint | not null, FK cinemas | Rạp chứa phòng |
| name | text | not null | Tên/số hiệu phòng |
| total_seats | smallint | check >= 0 | Sức chứa |
| room_type | room_type_enum | not null, default 2D | Chuẩn phòng |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

## Bảng `seats`

Ghế vật lý cố định của phòng. Chủ sở hữu: `venue-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| seat_id | bigint | PK, identity | Mã ghế |
| room_id | bigint | not null, FK rooms | Phòng chứa ghế |
| seat_row | text | not null | Hàng ghế (A, B, C…) |
| seat_number | smallint | not null, check > 0 | Số ghế trong hàng |
| seat_type | seat_type_enum | not null, default NORMAL | Loại ghế |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

Ràng buộc `unique (room_id, seat_row, seat_number)` bảo đảm không có hai ghế cùng vị trí.
Nhãn hiển thị (ví dụ `A8`) do `venue-service` ghép từ `seat_row` + `seat_number`.

## Bảng `showtimes`

Lịch chiếu của phim tại một phòng. Chủ sở hữu: `movie-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| showtime_id | bigint | PK, identity | Mã suất chiếu |
| movie_id | bigint | not null, FK movies | Phim được chiếu |
| room_id | bigint | not null, FK rooms | Phòng chiếu |
| start_time, end_time | timestamptz | not null, check end > start | Khung giờ chiếu |
| base_price | numeric(12,0) | not null, check >= 0 | Giá vé cơ bản |
| status | showtime_status_enum | not null, default SCHEDULED | Trạng thái suất |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

Chỉ suất `SCHEDULED` và `start_time > now()` mới cho phép giữ ghế.

## Bảng `showtime_seats`

Trạng thái ghế theo từng suất chiếu — nguồn duy nhất quyết định ghế còn trống hay
không. Chủ sở hữu: `movie-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| showtime_seat_id | bigint | PK, identity | Mã dòng trạng thái |
| showtime_id | bigint | not null, FK showtimes | Suất chiếu |
| seat_id | bigint | not null, FK seats | Ghế vật lý |
| status | seat_status_enum | not null, default AVAILABLE | AVAILABLE / HOLDING / BOOKED |
| hold_by | text | null | Id người đang giữ ghế |
| hold_until | timestamptz | null | Hạn giữ ghế (10 phút) |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

`unique (showtime_id, seat_id)` là điểm tuần tự hoá cho thao tác giữ ghế; xem
[../flows/seat-locking.md](../flows/seat-locking.md).

## Bảng `bookings`

Đơn đặt vé. Chủ sở hữu: `booking-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| booking_id | bigint | PK, identity | Mã đơn |
| user_id | bigint | not null, FK users | Người đặt |
| showtime_id | bigint | not null, FK showtimes | Suất chiếu |
| booking_code | text | not null, unique | Mã tra cứu vé (ví dụ `BK-5A1C…`) |
| total_amount | numeric(12,0) | not null, check >= 0 | Tổng tiền |
| status | booking_status_enum | not null, default PENDING | Trạng thái đơn |
| payment_method | payment_method_enum | null | CASH hoặc BANK_TRANSFER |
| booking_time | timestamptz | not null, default now() | Thời điểm chốt đơn |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

Đơn `PENDING` quá 15 phút bị chuyển `EXPIRED` và nhả ghế
(`BookingExpirationScheduler`).

## Bảng `booking_details`

Từng ghế thuộc một đơn. Chủ sở hữu: `booking-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| booking_detail_id | bigint | PK, identity | Mã dòng |
| booking_id | bigint | not null, FK bookings, on delete cascade | Đơn |
| seat_id | bigint | not null, FK seats | Ghế vật lý |
| showtime_seat_id | bigint | not null, FK showtime_seats | Dòng trạng thái ghế tương ứng |
| price | numeric(12,0) | not null, check >= 0 | Giá bán thực tế của ghế |
| created_at | timestamptz | not null | Thời điểm tạo |

## Bảng `payments`

Lịch sử giao dịch thanh toán. Chủ sở hữu: `payment-service`.

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
| --- | --- | --- | --- |
| payment_id | bigint | PK, identity | Mã giao dịch |
| booking_id | bigint | not null | Đơn được thanh toán |
| amount | numeric(12,0) | not null, check >= 0 | Số tiền |
| currency | varchar(8) | not null, default VND | Đơn vị tiền tệ |
| status | payment_status_enum | not null, default PENDING | Trạng thái giao dịch |
| provider | varchar(32) | not null, default SEPAY | Cổng thanh toán |
| provider_txn_id | text | unique theo (provider, provider_txn_id) | Mã giao dịch phía cổng — chống xử lý lặp webhook |
| reference_code | text | null | Nội dung đối soát, ví dụ `DH19` |
| qr_url | text | null | Mã QR đã sinh |
| raw_payload | jsonb | null | Payload webhook gốc |
| failure_reason | text | null | Lý do thất bại |
| paid_at | timestamptz | null | Thời điểm thanh toán thành công |
| created_at, updated_at | timestamptz | not null | Thời điểm tạo/cập nhật |

`booking_id` cố ý không có khoá ngoại: `payments` thuộc `payment-service`, không
được đọc bảng `bookings` của service khác bằng ràng buộc DB mà đối chiếu qua API nội bộ.

## Kiểu ENUM

| ENUM | Giá trị | Dùng ở |
| --- | --- | --- |
| user_role_enum | CUSTOMER, ADMIN | users.role |
| age_restriction_enum | P, K, T13, T16, T18 | movies.age_restriction |
| movie_status_enum | UPCOMING, SHOWING, ENDED | movies.status |
| room_type_enum | 2D, 3D, IMAX, 4DX | rooms.room_type |
| seat_type_enum | NORMAL, VIP, COUPLE | seats.seat_type |
| showtime_status_enum | SCHEDULED, ONGOING, ENDED, CANCELLED | showtimes.status |
| seat_status_enum | AVAILABLE, HOLDING, BOOKED | showtime_seats.status |
| booking_status_enum | PENDING, PAID, CANCELLED, EXPIRED | bookings.status |
| payment_method_enum | CASH, BANK_TRANSFER | bookings.payment_method |
| payment_status_enum | PENDING, SUCCESS, FAILED, CANCELLED, EXPIRED | payments.status |

## Chỉ mục quan trọng

| Chỉ mục | Mục đích |
| --- | --- |
| showtime_seats (showtime_id, seat_id) unique | Chặn hai người giữ cùng một ghế |
| bookings (status, booking_time) | Quét đơn `PENDING` quá hạn |
| bookings (user_id) | Danh sách vé của một khách |
| payments (provider, provider_txn_id) unique | Chống webhook trùng |
| showtimes (movie_id, start_time), (room_id, start_time) | Lịch chiếu theo phim, theo phòng |
| booking_details (booking_id) | Lấy chi tiết đơn |

## Bảng thuộc service nào

| Service | Bảng đọc/ghi |
| --- | --- |
| user-service | users |
| movie-service | movies, genres, movie_genres, showtimes, showtime_seats |
| venue-service | cinemas, rooms, seats |
| booking-service | bookings, booking_details |
| payment-service | payments |
| notification-service | không đọc trực tiếp, lấy liên hệ qua `user-service` |

Các service khác chỉ đọc dữ liệu của nhau qua API nội bộ (`/internal/**`), không gọi
trực tiếp bảng của nhau trong mã nghiệp vụ.
