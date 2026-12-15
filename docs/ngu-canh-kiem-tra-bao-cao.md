# Bàn giao ngữ cảnh — kiểm tra báo cáo BTL Nhóm 8

Tài liệu này ghi lại kết quả một phiên làm việc thực hiện **trước khi** project
`movie-booking-system` được tạo trong DeepAI Code. Phiên đó chạy trong workspace
scratch (thư mục Downloads), không thuộc project này, nên không thể chuyển
metadata của thread sang. Fact và kết quả được lưu tại đây để thread trong
project không phải đọc lại và kiểm chứng lại từ đầu.

- Ngày đối chiếu: 2026-12-14
- Repo lúc đối chiếu: nhánh `feature/integration-test` (lúc đó HEAD ở `32215d5`)
- Tài liệu báo cáo: `~/Downloads/BaoCaoBTL-Nhom8-word-v1.docx.md` (1273 dòng)
- Kết quả đầy đủ (65 mục, sơ đồ Mermaid, mã minh họa):
  [`docs/kiem-tra-bao-cao-word-v1.md`](kiem-tra-bao-cao-word-v1.md)

## Việc đã làm

1. Đọc toàn bộ báo cáo, đối chiếu từng khẳng định với mã nguồn (controller,
   service, migration, `application.properties/yml`, frontend).
2. Lập danh sách lỗi chia theo chương, mỗi mục gồm số dòng, đoạn sai trích
   nguyên văn và nội dung đúng.
3. Vẽ 2 sơ đồ Mermaid (kiến trúc tổng thể; luồng giữ ghế → thanh toán). Cả
   hai đã render thử bằng `mermaid-cli` 11.17.1, không lỗi cú pháp.
4. Viết mã minh họa rút gọn từ code thật: giữ ghế
   (`ShowtimeServiceImpl`), JWT (`JwtServiceImpl` + `GatewayJwtFilter`),
   webhook SePay (`SepayController` + `PaymentService` + `PaymentCompletedListener`).

## Kết luận quan trọng cần nhớ

- **Báo cáo ĐÚNG** ở 2 chỗ từng bị nghi sai, không được "sửa" lại thành lỗi:
  - Composite FK `booking_details(showtime_seat_id, seat_id)` —
    `database/migrations/001_payments_and_hardening.sql:206-222`.
  - Kiểm tra trùng giờ chiếu trong cùng phòng — `existsOverlappingShowtime` /
    `ShowtimeRepository.java:25-32`.
- **`docs/doi-chieu-bao-cao.md` và `docs/doi-chieu-truoc-sau.md` đã cũ.** Hai
  file này đối chiếu với bản `Bản sao của Nhóm 8 - TTCSN(1).md` và có kết luận
  trái với code hiện tại (ví dụ phủ nhận composite FK). Không dùng làm chuẩn.
- **Không kiểm chứng được từ repo:** CREATE TABLE gốc của 11 bảng đầu chưa có
  trong `database/migrations/` (chỉ có 001–006). Vì vậy chưa khẳng định được
  DEFAULT / CHECK / ON DELETE của các bảng đó; muốn chốt phải chạy `\d <bảng>`
  trên Supabase.
- `database/migrations/` có **file trùng số** (`002_*` ×2, `005_*` ×2). Thứ tự
  áp đúng ghi ở mục 5 của tài liệu kết quả.

## Việc có thể làm tiếp

- Chạy `\d` trên Supabase để chốt mục 4 (danh sách chưa kiểm chứng) trong
  `docs/kiem-tra-bao-cao-word-v1.md`.
- Đối chiếu lại số dòng: nếu file `.docx.md` được sửa thì số dòng sẽ lệch, nên
  tra theo đoạn trích thay vì số dòng.
- File trong `docs/` đang **chưa commit**. Theo `AGENTS.md`, commit cần hiện
  message, hiện danh sách file và chờ người dùng xác nhận.
