# Tài liệu dự án CineRoom

Điểm vào duy nhất cho tài liệu. Mỗi thư mục trả lời một loại câu hỏi.

**Bản chạy trực tuyến:** <https://cineroom.id.vn> — API cùng domain tại
`https://cineroom.id.vn/api/...`, Swagger UI `https://cineroom.id.vn/swagger-ui.html`.
Cách dựng lại: [guides/deployment.md](guides/deployment.md).

| Thư mục | Trả lời câu hỏi | Đọc trước |
| --- | --- | --- |
| [architecture/](architecture/overview.md) | Hệ thống gồm những gì, vì sao tách service, quyết định thiết kế nào đã chốt | [overview.md](architecture/overview.md) |
| [database/](database/data-dictionary.md) | Bảng nào, cột nào, quan hệ nào, script nào | [erd.png](database/erd.png), [data-dictionary.md](database/data-dictionary.md) |
| [api/](api/openapi.yaml) | Endpoint, mã lỗi, giới hạn, bộ Postman | [openapi.yaml](api/openapi.yaml), [error-codes.md](api/error-codes.md) |
| [requirements/](requirements/user-stories.md) | Người dùng cần gì, use case, yêu cầu phi chức năng | [user-stories.md](requirements/user-stories.md) |
| [flows/](flows/seat-locking.md) | Luồng đặt vé, thanh toán, giữ ghế diễn ra thế nào | [booking-sequence.png](flows/booking-sequence.png) |
| [guides/](guides/setup-local.md) | Làm sao chạy, cấu hình, kiểm thử, triển khai | [setup-local.md](guides/setup-local.md) |
| [contributing/](contributing/coding-convention.md) | Quy ước mã, branch, commit, phân công | [coding-convention.md](contributing/coding-convention.md) |
| [report/](report/) | Báo cáo bài tập lớn và các bảng đối chiếu, kiểm thử | [bao-cao-chuong-1-2-4.md](report/bao-cao-chuong-1-2-4.md) |
| [assets/](assets/diagrams-source/) | Nguồn sơ đồ (Mermaid) và ảnh chụp màn hình | — |

## Lộ trình đọc theo nhu cầu

**Tôi vừa clone repo, muốn chạy thử**
1. [guides/setup-local.md](guides/setup-local.md)
2. [guides/supabase-setup.md](guides/supabase-setup.md) nếu phải dựng database mới
3. [guides/testing.md](guides/testing.md)

**Tôi cần sửa một chức năng**
1. [architecture/overview.md](architecture/overview.md) — service nào chịu trách nhiệm
2. [api/openapi.yaml](api/openapi.yaml) — endpoint liên quan
3. [flows/seat-locking.md](flows/seat-locking.md) nếu chạm vào ghế hoặc đơn
4. [contributing/coding-convention.md](contributing/coding-convention.md) trước khi commit

**Tôi cần hiểu để bảo vệ đồ án**
1. [report/bao-cao-chuong-1-2-4.md](report/bao-cao-chuong-1-2-4.md)
2. [architecture/decisions/](architecture/decisions/) — lý do chọn Supabase, cơ chế giữ ghế
3. [database/data-dictionary.md](database/data-dictionary.md)
4. [requirements/non-functional.md](requirements/non-functional.md)

**Tôi cần triển khai công khai**
1. [guides/deployment.md](guides/deployment.md)
2. `deploy/README.md` — hướng dẫn Cloudflare Tunnel đầy đủ

## Bản đồ sơ đồ

| Sơ đồ | File nguồn (sửa ở đây) | Ảnh |
| --- | --- | --- |
| Ngữ cảnh hệ thống | [assets/diagrams-source/system-context.mmd](assets/diagrams-source/system-context.mmd) | [architecture/system-context.png](architecture/system-context.png) |
| Các service và giao tiếp | [assets/diagrams-source/service-diagram.mmd](assets/diagrams-source/service-diagram.mmd) | [architecture/service-diagram.png](architecture/service-diagram.png) |
| Thực thể liên kết (ERD) | [assets/diagrams-source/erd.mmd](assets/diagrams-source/erd.mmd) | [database/erd.png](database/erd.png) |
| Luồng đặt vé | [assets/diagrams-source/booking-sequence.mmd](assets/diagrams-source/booking-sequence.mmd) | [flows/booking-sequence.png](flows/booking-sequence.png) |
| Luồng thanh toán | [assets/diagrams-source/payment-sequence.mmd](assets/diagrams-source/payment-sequence.mmd) | [flows/payment-sequence.png](flows/payment-sequence.png) |
| Biểu đồ lớp | [assets/diagrams-source/class-diagram.mmd](assets/diagrams-source/class-diagram.mmd) | [assets/diagrams-source/class-diagram.png](assets/diagrams-source/class-diagram.png) |

Sinh lại ảnh từ nguồn Mermaid:

```bash
npx -y @mermaid-js/mermaid-cli@11 -i docs/assets/diagrams-source/erd.mmd -o docs/database/erd.png -w 2000 -b white
```

## Quy ước tài liệu

- Tên file tiếng Anh, chữ thường, nối bằng `-`; nội dung tiếng Việt.
- Mỗi file mở đầu bằng một câu nói file này trả lời câu hỏi gì.
- Đường dẫn trong tài liệu là **tương đối**, để đọc được trên GitHub và trong editor.
- Sơ đồ: sửa file `.mmd` rồi sinh lại ảnh, không sửa trực tiếp file `.png`.
- Khi thêm quyết định kiến trúc mới, tạo `architecture/decisions/NNN-<chủ-đề>.md`.
