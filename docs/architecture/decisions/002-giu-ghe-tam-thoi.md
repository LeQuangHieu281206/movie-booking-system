# ADR 002 — Giữ ghế tạm thời bằng cột trạng thái trên `showtime_seats`

- **Trạng thái:** đã chấp nhận
- **Ngày:** 2026-11
- **Người quyết định:** nhóm 8

## Bối cảnh

Khách chọn ghế trước khi trả tiền. Trong khoảng thời gian đó ghế phải bị khoá với
người khác, nhưng nếu khách bỏ ngang thì ghế phải được trả lại để bán tiếp. Hệ
thống không có hàng đợi chờ thanh toán, cũng không được phép khoá bảng lâu vì nhiều
người xem cùng một suất chiếu.

## Quyết định

Lưu trạng thái ghế theo suất trong bảng `showtime_seats` với ba giá trị
`AVAILABLE | HOLDING | BOOKED`, kèm `hold_until` và `hold_by`. Việc giữ ghế là một
câu `INSERT ... ON CONFLICT ... DO UPDATE ... WHERE` chạy trong một transaction, nên
kiểm tra và ghi chiếm ghế xảy ra nguyên tử:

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

Thời hạn giữ là 10 phút (`HOLD_DURATION` trong `ShowtimeServiceImpl`). Ghế hết hạn
được coi là trống ngay ở lần giữ kế tiếp, không cần job dọn dẹp.

## Lý do

- Không cần distributed lock, không cần Redis: hàng `UNIQUE (showtime_id, seat_id)`
  chính là điểm tuần tự hoá.
- Câu lệnh trả về `RETURNING`: nếu không có dòng nào thì ghế đã bị người khác giữ,
  `booking-service` trả 409 ngay, không cần đọc lại.
- Hết hạn kiểm tra bằng so sánh thời gian trong `WHERE`, nên ghế quá hạn luôn được
  nhả kể cả khi không có job nào chạy.

## Hệ quả

- Ranh giới tin cậy dồn vào câu SQL: mọi thay đổi nghiệp vụ ghế phải sửa đúng câu
  lệnh này, không được thêm đường ghi thứ hai.
- `AVAILABLE` được biểu diễn bằng "không có dòng" hoặc dòng `AVAILABLE`; khi nhả ghế
  hệ thống giữ dòng và đặt `AVAILABLE` để còn vết kiểm tra.
- Trạng thái ghế nằm ở `movie-service` còn đơn vé nằm ở `booking-service`; nếu một
  trong hai bước lỗi thì `booking-service` phải gọi bù (release) — đã cài trong
  `BookingServiceImpl` với `showtimeClient.releaseSeats(...)`.
- Đơn `PENDING` quá hạn chờ thanh toán (15 phút) do `BookingExpirationScheduler` xử
  lý riêng; hai cơ chế hết hạn không phụ thuộc nhau.

## Phương án đã xét

| Phương án | Lý do không chọn |
| --- | --- |
| Khoá bi quan `SELECT ... FOR UPDATE` | Giữ khoá lâu, dễ deadlock khi chọn nhiều ghế cùng lúc |
| Redis với TTL cho từng ghế | Thêm hạ tầng phải đồng bộ với DB, có nguy cơ lệch trạng thái |
| Chỉ ghi khi thanh toán xong | Không chặn được hai người mua cùng một ghế |
