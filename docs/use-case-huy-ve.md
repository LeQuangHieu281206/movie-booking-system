# Use Case: Hủy vé

| Mục | Nội dung |
| --- | --- |
| **Tên Use Case** | Hủy vé |
| **Mô tả** | Use case cho phép khách hàng hủy một vé đang chờ thanh toán trên website. Khi hủy, vé được chuyển sang trạng thái "Đã hủy" và ghế được trả về sơ đồ để khách khác có thể đặt. |
| **Tác nhân** | Khách hàng (Quản trị viên là tác nhân phụ, hủy vé qua trang quản trị) |
| **Tiền điều kiện** | Khách hàng đã đăng nhập vào hệ thống và đang có ít nhất một vé ở trạng thái chờ thanh toán (PENDING). |
| **Hậu điều kiện** | Vé được cập nhật trạng thái "Đã hủy" (CANCELLED) trong cơ sở dữ liệu và các ghế của vé được trả về trạng thái còn trống. Vé đã thanh toán thì không bị thay đổi. |

## Luồng sự kiện chính

| Hành động của tác nhân | Hành động của hệ thống |
| --- | --- |
| 1. Khách hàng mở mục "Vé của tôi" và chọn vé muốn hủy. | |
| | 2. Hệ thống hiển thị danh sách vé gồm phim, suất chiếu, phòng chiếu, ghế, tổng tiền và trạng thái; vé đang chờ thanh toán có nút "Hủy vé đang chờ". |
| 3. Khách hàng chọn "Hủy vé đang chờ". | |
| | 4. Hệ thống hiển thị hộp thoại xác nhận "Hủy vé này và trả ghế về sơ đồ?" với hai lựa chọn "Xác nhận hủy vé" và "Giữ vé". |
| 5. Khách hàng chọn "Xác nhận hủy vé". | |
| | 6. Hệ thống kiểm tra vé có thuộc khách hàng đang đăng nhập hay không và trạng thái vé có còn là chờ thanh toán hay không. |
| | 7. Hệ thống cập nhật trạng thái vé thành "Đã hủy" và trả các ghế của vé về sơ đồ ghế của suất chiếu. |
| | 8. Hệ thống hiển thị thông báo "Đã hủy vé" kèm trạng thái mới của vé; ghế đã trả hiển thị lại là ghế trống với khách khác. Use case kết thúc. |

## Luồng sự kiện phụ

| Mã | Tình huống | Hành động của hệ thống |
| --- | --- | --- |
| 5a | Khách hàng không muốn tiếp tục và chọn "Giữ vé". | Hệ thống đóng hộp thoại xác nhận, giữ nguyên vé ở trạng thái chờ thanh toán và không trả ghế. Use case kết thúc. |
| 6a | Vé không tồn tại hoặc không thuộc khách hàng đang đăng nhập. | Hệ thống hiển thị thông báo "Bạn không có quyền thực hiện thao tác này" và tải lại danh sách vé. Use case kết thúc. |
| 6b | Vé đã ở trạng thái đã thanh toán (PAID), đã hủy (CANCELLED) hoặc đã hết hạn (EXPIRED). | Hệ thống không cho hủy, hiển thị thông báo vé không thể chuyển sang trạng thái này và yêu cầu tải lại danh sách. Với vé đã thanh toán, hệ thống hướng dẫn khách liên hệ rạp vì chưa có nghiệp vụ hoàn tiền trực tuyến. Use case kết thúc. |
| 6c | Vé còn ở trạng thái chờ thanh toán nhưng đã bị hệ thống tự chuyển sang "Hết hạn" do quá thời gian giữ chỗ (15 phút). | Hệ thống thông báo vé đã hết hạn và ghế đã được trả về sơ đồ, gợi ý khách đặt lại vé mới. Use case kết thúc. |
| 7a | Lỗi kết nối hoặc lỗi máy chủ khi cập nhật vé. | Hệ thống giữ nguyên trạng thái vé và trạng thái ghế, hiển thị thông báo "Hủy vé không thành công, vui lòng thử lại" và cho phép khách thực hiện lại. Use case kết thúc. |

## Ghi chú thiết kế

- Chỉ vé chờ thanh toán (PENDING) mới được hủy. Vé đã thanh toán (PAID), đã hủy (CANCELLED) và hết hạn (EXPIRED) là trạng thái cuối, không chuyển tiếp.
- Hủy vé dùng chung endpoint cập nhật vé: `PUT /updateBooking?id={bookingId}` với body `{ "status": "CANCELLED" }`.
- Hệ thống không cho đặt trạng thái PAID qua API; PAID chỉ do luồng thanh toán tự cập nhật.
- Ghế chỉ được trả khi vé còn PENDING, tránh nhả nhầm ghế đã bán hoặc đã được người khác đặt lại.
- Quản trị viên có thêm quyền chuyển vé chờ thanh toán sang "Hết hạn" (EXPIRED) tại trang quản trị; khách hàng chỉ có quyền hủy.
