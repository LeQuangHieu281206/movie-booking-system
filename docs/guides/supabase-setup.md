# Tạo và cấu hình Supabase cho CineRoom

Hệ thống dùng **một** database PostgreSQL trên Supabase cho cả 6 service. Quyết định
này và hệ quả của nó: [../architecture/decisions/001-chon-supabase.md](../architecture/decisions/001-chon-supabase.md).

## 1. Tạo project

1. Đăng nhập <https://supabase.com> → **New project**.
2. Chọn organization, đặt tên (ví dụ `cineroom`), chọn region gần nhất
   (`Southeast Asia (Singapore)`), đặt mật khẩu database và lưu lại.
3. Đợi project khởi tạo xong (1–2 phút).

## 2. Lấy thông tin kết nối

Vào **Project Settings → Database → Connection string**:

| Thông số | Lấy ở đâu | Dùng cho |
| --- | --- | --- |
| Host pooler | `aws-0-<region>.pooler.supabase.com` | `SPRING_DATASOURCE_URL` |
| Cổng | `6543` (transaction pooler) | bắt buộc cho Hikari + nhiều service |
| Database | `postgres` | |
| User | `postgres.<project-ref>` | `SPRING_DATASOURCE_USERNAME` |
| Password | mật khẩu đã đặt ở bước 1 | `SPRING_DATASOURCE_PASSWORD` |

URL đầy đủ cần có hai tham số:

```
jdbc:postgresql://aws-0-ap-southeast-2.pooler.supabase.com:6543/postgres?sslmode=require&prepareThreshold=0
```

- `sslmode=require`: Supabase từ chối kết nối không TLS.
- `prepareThreshold=0`: tránh lỗi prepared statement khi đi qua transaction pooler.
  Bỏ tham số này sẽ gặp lỗi `prepared statement "S_1" already exists` khi nhiều service
  cùng chạy.

Điền vào `.env`:

```bash
SPRING_DATASOURCE_URL=jdbc:postgresql://aws-0-<region>.pooler.supabase.com:6543/postgres?sslmode=require&prepareThreshold=0
SPRING_DATASOURCE_USERNAME=postgres.<project-ref>
SPRING_DATASOURCE_PASSWORD=<mật khẩu>
```

## 3. Dựng schema

Cách A — dùng bản gộp (database mới, nhanh nhất):

```bash
psql "$SUPABASE_DB_URL" -f docs/database/schema.sql
psql "$SUPABASE_DB_URL" -f docs/database/seed.sql     # tuỳ chọn: dữ liệu mẫu
```

Cách B — dùng bộ migration gốc, chạy đúng thứ tự:

```bash
for f in database/migrations/*.sql; do
  echo "== $f"; psql "$SUPABASE_DB_URL" -f "$f" || break
done
```

Các script đều idempotent nên chạy lại không lỗi. Sau khi áp schema, khởi động lại
backend để Hibernate đọc metadata mới.

Kiểm tra nhanh:

```sql
select table_name from information_schema.tables
where table_schema = 'public' order by 1;                -- 12 bảng
select enumtypid::regtype, enumlabel from pg_enum
join pg_type on pg_type.oid = enumtypid order by 1, enumsortorder;
```

## 4. Bật/tắt RLS

Supabase bật Row Level Security cho các bảng tạo qua dashboard, nhưng backend kết nối
bằng user `postgres` (có `BYPASSRLS`) nên không bị ảnh hưởng. Với bộ schema này RLS
**không cần thiết**: mọi truy cập đều đi qua service, không có client nào gọi trực tiếp
Supabase.

Nếu muốn bật RLS để phòng thủ (ví dụ sau này thêm Supabase client ở frontend), phải tạo
policy cho từng bảng và cấp quyền cho role tương ứng; nếu chỉ bật mà không tạo policy,
backend vẫn chạy nhưng client trực tiếp sẽ không đọc được gì.

## 5. Sao lưu và dọn dẹp

- **Backup:** Supabase free tier có backup hằng ngày; trước khi chạy migration phá huỷ
  cấu trúc, tải dump: `pg_dump "$SUPABASE_DB_URL" -f backup.sql`.
- **Free tier tự pause** project sau 7 ngày không hoạt động. Khi bị pause, mọi service
  lỗi kết nối — vào dashboard bấm **Restore**.
- **Connection limit** của free tier khá thấp: giữ Hikari pool nhỏ (cấu hình trong
  `x-common-env` của `docker-compose.yml`) và không tăng `maximum-pool-size` tuỳ tiện.

## 6. Lỗi thường gặp

| Lỗi | Nguyên nhân | Cách sửa |
| --- | --- | --- |
| `The connection attempt failed` | Sai host/cổng hoặc project bị pause | Kiểm tra lại URL, restore project |
| `no pg_hba.conf entry ... SSL off` | Thiếu `sslmode=require` | Thêm vào URL |
| `prepared statement already exists` | Thiếu `prepareThreshold=0` | Thêm vào URL |
| `too many connections` | Tổng pool các service vượt hạn mức | Giảm `maximum-pool-size`, giảm số container debug |
| `relation "..." does not exist` | Chưa áp schema | Chạy lại bước 3 |
| Enum không nhận giá trị mới | Cột đang là `varchar` + check cũ | Chạy `005_enum_columns.sql` / `006_payment_status_enum.sql` |

## 7. Ghi chú bảo mật

- Không commit `.env` hoặc URL có mật khẩu. `application.yml`/`application.properties`
  của từng service chỉ nên để placeholder.
- Dùng service key/anon key của Supabase chỉ khi thật sự cần client trực tiếp; backend
  dùng chuỗi JDBC ở trên.
- Nếu lộ mật khẩu database: **Settings → Database → Reset database password**, sau đó
  cập nhật `.env` và recreate các service.
