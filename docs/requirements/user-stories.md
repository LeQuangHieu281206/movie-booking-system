# Yêu cầu chức năng theo vai trò

Nguồn: khảo sát người dùng, phạm vi đồ án và Bảng 1.1 trong báo cáo
(`docs/report/bao-cao-chuong-1-2-4.md`). Mỗi câu chuyện có mã `US-xx` để đối chiếu khi
kiểm thử.

## Khách hàng (chưa đăng nhập)

| Mã | Câu chuyện | Đã làm |
| --- | --- | --- |
| US-01 | Tôi muốn xem danh sách phim đang chiếu và phim sắp chiếu để chọn phim. | Có |
| US-02 | Tôi muốn tìm phim theo tên để tới đúng phim nhanh hơn. | Có |
| US-03 | Tôi muốn xem chi tiết phim (thời lượng, độ tuổi, đạo diễn, diễn viên, trailer) để quyết định. | Có |
| US-04 | Tôi muốn xem lịch chiếu theo phim, thành phố, rạp để chọn suất phù hợp. | Có |
| US-05 | Tôi muốn xem sơ đồ ghế của suất chiếu để biết ghế nào còn trống. | Có |
| US-06 | Tôi muốn đăng ký, đăng nhập bằng email hoặc Google để đặt vé và xem lại vé. | Có |
| US-07 | Tôi muốn đặt vé mà không phải tạo tài khoản. | **Không làm** — 54% khảo sát mong muốn điều này; xem ghi chú bên dưới |

Ghi chú US-07: hệ thống hiện bắt buộc đăng nhập vì vé phải gắn với người dùng để tra
cứu, huỷ và gửi email. Hướng mở rộng: cho phép đặt với email + số điện thoại, tra vé
bằng mã đơn, không cần tài khoản.

## Khách hàng (đã đăng nhập)

| Mã | Câu chuyện | Đã làm |
| --- | --- | --- |
| US-08 | Tôi muốn chọn ghế trên sơ đồ, ghế được giữ tạm trong lúc tôi thanh toán. | Có — giữ 10 phút |
| US-09 | Tôi muốn nhìn thấy giá từng ghế và tổng tiền trước khi xác nhận. | Có |
| US-10 | Tôi muốn thanh toán bằng chuyển khoản QR. | Có — SePay VietQR |
| US-11 | Tôi muốn nhận email xác nhận kèm mã vé sau khi thanh toán. | Có |
| US-12 | Tôi muốn xem danh sách vé đã đặt và trạng thái từng vé. | Có |
| US-13 | Tôi muốn huỷ vé khi chưa thanh toán. | Có |
| US-14 | Tôi muốn cập nhật họ tên, số điện thoại và đổi mật khẩu. | Có |

## Quản trị viên

| Mã | Câu chuyện | Đã làm |
| --- | --- | --- |
| US-15 | Tôi muốn quản lý phim: thêm, sửa, xoá, gán thể loại, đặt phim hot. | Có |
| US-16 | Tôi muốn quản lý thể loại phim. | Có |
| US-17 | Tôi muốn quản lý rạp, phòng chiếu và ghế. | Có |
| US-18 | Tôi muốn quản lý suất chiếu: thêm, sửa, xoá, đổi trạng thái. | Có |
| US-19 | Tôi muốn xem toàn bộ đơn vé, lọc theo suất chiếu và xác nhận thu tiền mặt tại quầy. | Có |
| US-20 | Tôi muốn xem doanh thu, số đơn, số vé bán theo ngày/tuần/năm. | Có |
| US-21 | Tôi muốn quản lý tài khoản người dùng và vai trò. | Có |
| US-22 | Tôi muốn đăng bài khuyến mãi, mã giảm giá. | **Không làm** — ngoài phạm vi |

## Quy tắc nghiệp vụ kèm theo

1. Mỗi ghế chỉ thuộc một đơn còn hiệu lực trong một suất chiếu.
2. Suất chiếu chỉ nhận đặt vé khi `status = SCHEDULED` và `start_time > now()`.
3. Giá vé do server tính từ `showtimes.base_price` và loại ghế; client không gửi giá.
4. Đơn `PENDING` quá 15 phút chuyển `EXPIRED` và nhả ghế.
5. Ghế giữ tối đa 10 phút; quá hạn coi như trống.
6. Đơn `PAID` không được nhả ghế khi xoá; chỉ đơn `PENDING` nhả ghế.
7. Chỉ ADMIN được thay đổi dữ liệu danh mục (phim, rạp, phòng, ghế, suất chiếu).
8. Khách chỉ xem và huỷ được vé của mình; truy cập vé người khác trả 404.

## Truy vết sang tài liệu khác

| Nội dung | Tài liệu |
| --- | --- |
| Đặc tả use case chi tiết | [use-cases.md](use-cases.md) |
| Yêu cầu hiệu năng, bảo mật | [non-functional.md](non-functional.md) |
| Ma trận quyền của gateway | [../api/error-codes.md](../api/error-codes.md) |
| Test case tương ứng | [../report/test-case-api-report.md](../report/test-case-api-report.md) |
