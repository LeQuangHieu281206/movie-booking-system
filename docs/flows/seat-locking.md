# Cơ chế giữ ghế và hết hạn

Ghế được giữ theo từng suất chiếu trong bảng `showtime_seats`, với ba trạng thái
`AVAILABLE | HOLDING | BOOKED`. Mã nguồn chính:
`movie-service/src/main/java/com/ttcsn/movie/showtime/service/impl/ShowtimeServiceImpl.java`.

## Thời hạn

| Mốc | Giá trị | Nơi khai báo |
| --- | --- | --- |
| Ghế giữ tối đa để chờ thanh toán | 10 phút | `HOLD_DURATION` trong `ShowtimeServiceImpl` |
| Đơn `PENDING` quá hạn chờ thanh toán | 15 phút (đổi được) | `app.booking.pending-expiry-minutes` trong `booking-service` |
| Cache danh sách ghế theo phòng | 60 giây, tối đa 200 phòng | `SEATS_CACHE_TTL_MS`, `SEATS_CACHE_MAX_ROOMS` |

Hai mốc 10 và 15 phút độc lập: ghế có thể hết hạn giữ trước khi đơn bị đánh `EXPIRED`.

## Giữ ghế

Điều kiện vào: suất chiếu `SCHEDULED` và `start_time > now()`. Việc kiểm tra và ghi
xảy ra trong một câu lệnh duy nhất:

```sql
INSERT INTO showtime_seats (showtime_id, seat_id, status, hold_until, hold_by, updated_at)
SELECT st.showtime_id, :seatId, 'HOLDING', :holdUntil, :holdBy, now()
FROM showtimes st
WHERE st.showtime_id = :showtimeId AND st.status = 'SCHEDULED' AND st.start_time > now()
ON CONFLICT (showtime_id, seat_id) DO UPDATE
   SET status = 'HOLDING', hold_until = EXCLUDED.hold_until,
       hold_by = EXCLUDED.hold_by, updated_at = now()
   WHERE showtime_seats.status = 'AVAILABLE'
      OR (showtime_seats.status = 'HOLDING'
          AND (showtime_seats.hold_by = EXCLUDED.hold_by OR showtime_seats.hold_until <= now()))
RETURNING showtime_seat_id;
```

Đọc kết quả:

- Có dòng trả về → giữ được ghế.
- Không có dòng → ghế đang bị người khác giữ còn hạn, hoặc đã `BOOKED`, hoặc suất
  chiếu không còn nhận đặt vé. Service trả `unavailableSeatIds` để giao diện báo.

`hold_by` là `userId` lấy từ JWT ở gateway, không phải giá trị client gửi. Giữ lại
ghế của chính mình thì được phép ghi đè (gia hạn thêm 10 phút).

## Nhả ghế

```sql
DELETE FROM showtime_seats
WHERE showtime_id = :showtimeId AND seat_id = :seatId
  AND status = 'HOLDING'
  AND (:isAdmin = true OR hold_by = :holdBy OR hold_until <= now())
RETURNING showtime_seat_id;
```

- Khách chỉ nhả được ghế của mình còn hạn; người khác nhả → 409.
- ADMIN nhả được mọi ghế đang `HOLDING`.
- Hết hạn (`hold_until <= now()`) thì ai cũng nhả được, vì ghế coi như trống.

Nhả theo lô (dùng khi bù trừ hoặc khi đơn `PAID` bị xoá) dùng
`RELEASE_SEATS_INTERNAL_SQL`: `UPDATE ... SET status = 'AVAILABLE', hold_until = NULL,
hold_by = NULL` để còn vết kiểm tra thay vì xoá dòng.

## Hết hạn

Không có job dọn ghế. Ghế hết hạn được coi là trống ngay tại lần giữ kế tiếp nhờ điều
kiện `hold_until <= now()` trong câu lệnh trên. Vì vậy không cần cron cho ghế, và
không có khoảng thời gian ghế bị "treo".

Đơn thì có job: `BookingExpirationScheduler` quét `bookings` có
`status = 'PENDING'` và `booking_time` quá 15 phút, chuyển `EXPIRED` rồi gọi
`movie-service` nhả ghế tương ứng. Đơn `CASH` đang chờ thu tại quầy không bị job này
đánh hết hạn.

## Đánh dấu đã bán

Khi thanh toán xong, `booking-service` gọi `/internal/showtime-seats/book` (câu
`BOOK_SEATS_SQL`): ghế chuyển `BOOKED`, xoá `hold_until` và `hold_by` để không ai nhả
được nữa.

## Bù trừ khi đặt nhiều ghế

`booking-service` giữ ghế theo từng ghế. Nếu ghế thứ n bị người khác giữ, service gọi
`releaseSeats` cho các ghế vừa giữ được rồi trả 409 — tránh trường hợp khách bị trừ
ghế "mồ côi" mà không có đơn nào.

## Các tình huống đã kiểm thử

| Tình huống | Kết quả mong đợi | Test case |
| --- | --- | --- |
| Giữ ghế còn trống | `HOLDING`, hạn 10 phút | TC1 |
| Chủ ghế tự nhả | Về `AVAILABLE` | TC2 |
| Khách khác nhả ghế người khác | 409, không xoá dữ liệu | TC3 |
| ADMIN nhả ghế người khác | Về `AVAILABLE` | TC4 |
| Xem sơ đồ ghế | JSON không lộ `holdBy` | TC5 |
| Huỷ đơn `PENDING` | Đơn `CANCELLED`, ghế được nhả | TC7 |
| Xoá đơn `PENDING` / `PAID` | `PENDING` nhả ghế; `PAID` không nhả | TC8 |
| Đơn `PENDING` quá 15 phút | `EXPIRED` + nhả ghế | TC9 |
| Đơn `CASH` chờ thu tại quầy | Không tự hết hạn | TC10 |

Bảng test case đầy đủ: [../report/test-case-api-report.md](../report/test-case-api-report.md).
