# Fabric Kit (bên thứ ba)

Hai thành phần lấy từ [Fabric Kit](https://fabrickit.org), cài thủ công vì dự án
không dùng shadcn/Tailwind:

- `components/fabricui/data-table.tsx` + `.css` + `lib/fabricui/data-table-engine.js`
  — nguồn: <https://fabrickit.org/r/data-table.json> (docs: /docs/data-table)
- `components/fabricui/chart.tsx` + `.css` + `lib/fabricui/chart-engine.js`
  — nguồn: <https://fabrickit.org/r/chart.json> (docs: /docs/chart)
- `lib/fabricui/context-menu-engine.js` + `components/fabricui/context-menu.css`
  — nguồn: <https://fabrickit.org/r/context-menu.json> (docs: /docs/context-menu),
  dùng cho menu thao tác của từng dòng trong bảng quản trị (mở từ nút `⋯`).

Kèm theo là các engine và component phụ mà hai thành phần trên cần (đúng danh
sách `registryDependencies` của họ): `mount.js`, `goo-slide.js`, `dither.js`,
`skeleton-engine.js`, `avatar-engine.js`, `badge-engine.js`, `cloth-drop.js`,
`button`, `checkbox`, `skeleton`, `badge`, `avatar`.

## Lưu ý khi cập nhật

- Giữ nguyên đường dẫn `components/fabricui/…` và `lib/fabricui/…`: các file
  `.tsx` import engine qua `@/lib/fabricui/...`, đã map sang `src/` trong
  `vite.config.js` (alias `/^@\//`).
- File là TypeScript (`.tsx`) nguyên bản của thư viện; Vite dùng esbuild bỏ kiểu
  nên không cần tsconfig. Đừng đổi tên sang `.jsx` mà không bỏ chú thích kiểu.
- Theme (`--fabric-*`) nằm ở `src/styles/fabric.css`, tạo từ
  <https://fabrickit.org/r/theme.json>. Chỉ thêm theme này **một lần**.
- Phần tuỳ biến của Cineroom nằm ngoài thư mục này:
  `src/pages/admin/ResourceTable.jsx` (bảng quản trị) và
  `src/components/dashboard/SalesDashboard.jsx` (biểu đồ doanh số), CSS chỉnh
  trong `src/styles/16-admin-fabric.css`.
