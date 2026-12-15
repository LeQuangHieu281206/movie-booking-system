# Triển khai công khai

Bản đang chạy: **https://cineroom.id.vn** — dựng theo Cách 1 dưới đây (Cloudflare Tunnel
trỏ về máy cá nhân đang chạy `deploy/docker-compose.prod.yml`). Đổi domain thì sửa
`CORS_ALLOWED_ORIGINS` và hostname của tunnel, không cần sửa mã.

Có ba cách: Cloudflare Tunnel (trỏ internet về máy đang chạy Docker, không cần IP công
khai), VPS có domain riêng, và các PaaS. Hướng dẫn chi tiết nhất cho Cloudflare Tunnel
và checklist webhook nằm ở `deploy/README.md`; trang này tóm tắt để tra nhanh.

## Cách 1 — Cloudflare Tunnel (khuyến nghị cho demo)

```bash
cp deploy/.env.prod.example deploy/.env     # điền JWT_SECRET, INTERNAL_TOKEN, SEPAY_*, TUNNEL_TOKEN, CORS_ALLOWED_ORIGINS
docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml up -d --build
```

1. Cloudflare Zero Trust → **Networks → Tunnels → Create a tunnel** → copy `TUNNEL_TOKEN`.
2. **Public Hostname**: subdomain `cineroom`, service **HTTP** → `frontend:80`.
3. `CORS_ALLOWED_ORIGINS=https://cineroom.id.vn` (không có `/` cuối).
4. `VITE_GOOGLE_CLIENT_ID` phải có **trước khi build** vì được nhúng vào bundle lúc build;
   thêm origin thật vào Google Cloud Console.

Đặc điểm: chỉ cần một hostname, không phải mở port, HTTPS do Cloudflare cấp. Máy phải
bật và có internet trong lúc có người dùng.

Nhánh nhanh không cần domain (URL đổi mỗi lần restart, không dùng được cho Google OAuth):

```bash
docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml --profile quick up -d cloudflared-quick
docker logs cineroom-quick 2>&1 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | head -1
```

## Cách 2 — VPS có domain riêng

| Bước | Việc cần làm |
| --- | --- |
| 1 | Cài Docker + Compose trên VPS (`sudo systemctl enable docker`) |
| 2 | Clone repo, tạo `deploy/.env` như cách 1 nhưng bỏ `TUNNEL_TOKEN` |
| 3 | Chạy `docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml up -d --build` |
| 4 | Dựng nginx/Caddy làm reverse proxy `https://cineroom.id.vn` → `127.0.0.1:5173`, xin chứng chỉ Let's Encrypt |
| 5 | Đặt `CORS_ALLOWED_ORIGINS=https://cineroom.id.vn`, recreate gateway và frontend |

Trong compose prod, `frontend` vẫn expose `5173` ra host; nếu chỉ muốn nginx nội bộ
truy cập, bỏ khai báo `ports` của service `frontend` rồi proxy tới `frontend:80` trong
mạng Docker.

## Cách 3 — PaaS (Render, Railway)

Chỉ phù hợp để chạy thử nhanh vì 10 container vượt hạn mức gói free:

- Dựng database như [supabase-setup.md](supabase-setup.md) (không dùng Postgres add-on).
- Mỗi service backend là một **Web Service** dùng `Dockerfile` ở gốc repo, biến
  `SERVICE_NAME`/`-cp` tương ứng (giống `command` trong `docker-compose.yml`).
- Eureka không cần trên PaaS nếu gateway trỏ thẳng URL từng service; cách đơn giản hơn
  là giữ nguyên stack bằng một VM nhỏ.
- Frontend build tĩnh (`npm run build`) rồi deploy thư mục `dist`.

## Biến bắt buộc trước khi mở công khai

| Biến | Ghi chú |
| --- | --- |
| `JWT_SECRET` ≥ 32 ký tự | Gateway và `user-service` dùng cùng giá trị |
| `INTERNAL_TOKEN` ≥ 32 ký tự | Không lộ ra client |
| `SEPAY_WEBHOOK_API_KEY` | Bắt buộc; để trống là webhook mở cho bất kỳ ai |
| `SPRING_DATASOURCE_*` | Trỏ Supabase, `sslmode=require&prepareThreshold=0` |
| `CORS_ALLOWED_ORIGINS` | Đúng domain thật, không dùng `*` |
| `SPRING_JPA_HIBERNATE_DDL_AUTO=validate` | Production không để `none`/`update` |
| `SPRINGDOC_*_ENABLED=false` | Tắt Swagger nếu không muốn công khai tài liệu |

## Khai báo webhook SePay

- URL: `https://<domain>/api/sepayWebhook`
- Xác thực: **API Key** = `SEPAY_WEBHOOK_API_KEY` (SePay gửi `Authorization: Apikey <key>`;
  endpoint cũng nhận `Bearer <key>` và `X-Secret-Key`). Không chọn HMAC/OAuth 2.0.
- Tài khoản: bật "dùng để xác thực thanh toán", để **trống** bộ lọc mã thanh toán để
  giao dịch gõ sai nội dung vẫn về, hệ thống ghi log để đối soát tay.

## Kiểm tra sau khi deploy

```bash
curl -I https://<domain>                          # 200, text/html
curl -s https://<domain>/api/getMovies | head -c 200   # JSON
docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml logs --tail=50 cloudflared
```

`/api/**` trả 502 nghĩa là gateway chưa sẵn sàng — xem `logs -f api-gateway`.

## Vận hành

| Việc | Lệnh |
| --- | --- |
| Cập nhật code | `git pull` rồi chạy lại lệnh compose (Docker dùng cache) |
| Xem log | `docker compose ... logs -f <service>` |
| Dừng | `docker compose ... down` |
| Sao lưu DB | `pg_dump "$SUPABASE_DB_URL" -f backup-$(date +%F).sql` |
| Container tự bật sau reboot | đã đặt `restart: unless-stopped`; cần `systemctl enable docker` |

Lưu ý bảo mật: mặc định RabbitMQ mở `5672/15672` với `guest/guest`. Trên máy nối mạng
công cộng, bỏ khai báo `ports` của `rabbitmq` hoặc chặn bằng firewall.

## Giới hạn đã biết

- Chưa có HTTPS nếu chạy trực tiếp không qua Cloudflare/nginx.
- Chưa có CI/CD: triển khai là thao tác tay như trên.
- Chưa có giám sát (metrics, alerting); chỉ có log container.
