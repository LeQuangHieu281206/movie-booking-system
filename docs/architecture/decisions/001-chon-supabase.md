# ADR 001 — Dùng PostgreSQL trên Supabase làm cơ sở dữ liệu dùng chung

- **Trạng thái:** đã chấp nhận
- **Ngày:** 2026-11
- **Người quyết định:** nhóm 8

## Bối cảnh

Sáu service đều cần dữ liệu quan hệ (phim, suất chiếu, ghế theo suất, đơn vé,
thanh toán) với ràng buộc toàn vẹn chặt: ghế chỉ được giữ một lần cho mỗi suất
chiếu, chi tiết vé phải trỏ đúng ghế của phòng, số tiền phải khớp đơn.

Môi trường nhóm không có server riêng, cần một PostgreSQL dùng chung truy cập được
từ nhiều máy và từ Docker Compose, đồng thời không đòi hỏi cài đặt trên từng máy
thành viên.

## Quyết định

Dùng một project Supabase (PostgreSQL 15) làm cơ sở dữ liệu dùng chung. Kết nối qua
pooler cổng 6543 với `sslmode=require&prepareThreshold=0`. Toàn bộ DDL nằm trong
`database/migrations/` và được áp theo thứ tự tên file.

## Lý do

- Không cần vận hành máy chủ; mọi thành viên trỏ cùng một URL.
- Có sẵn TLS qua pooler — phù hợp môi trường demo, không phải mở cổng 5432 công khai.
- Postgres cho phép ràng buộc mạnh: `UNIQUE (showtime_id, seat_id)`, kiểu `ENUM`,
  khoá ngoại — đúng thứ cần cho bài toán giữ ghế.
- Script DDL nằm trong repo nên dựng lại môi trường chỉ là chạy lại migration.

## Hệ quả

- Vi phạm ranh giới dữ liệu của SOA: các service đọc chung một schema. Chấp nhận cho
  phạm vi đồ án; hướng khắc phục là tách schema/user DB theo service.
- `prepareThreshold=0` phải giữ để tránh lỗi prepared statement khi đi qua pooler.
- Chia sẻ credential trong file cấu hình là rủi ro khi repo mở; production phải
  chuyển sang biến môi trường/vault.
- Khi Supabase gián đoạn, toàn hệ thống ngừng — không có bản sao cục bộ.

## Phương án đã xét

| Phương án | Lý do không chọn |
| --- | --- |
| PostgreSQL trong Docker Compose | Thành viên ngoài LAN không truy cập được; mất dữ liệu khi xoá volume |
| MySQL | Cần thêm công sức với khoá ngoại/`ENUM` và các truy vấn `ON CONFLICT` dùng để giữ ghế |
| Mỗi service một database | Đúng SOA nhưng tăng khối lượng vận hành và sao lưu, vượt thời gian đồ án |
