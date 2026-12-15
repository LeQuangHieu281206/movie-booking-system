# Deploy hệ thống lên internet bằng máy của bạn + Cloudflare Tunnel

Cách này cho ra một địa chỉ **https://tên-miền-của-bạn** trỏ về máy đang chạy Docker,
**không cần IP công khai, không cần mở port, không cần VPS**. Phù hợp để demo đồ án.
Điều kiện duy nhất: máy phải bật và kết nối internet trong lúc có người dùng.

```
Người dùng ──https──> Cloudflare ──tunnel (outbound)──> cloudflared (container)
                                                          └─> frontend (nginx) ──/api/**──> api-gateway ──> 7 service ──> Supabase
```

Vì `frontend/nginx.conf` đã proxy `/api/**` sang gateway, **toàn hệ thống chỉ cần một
hostname duy nhất**. Frontend và API cùng origin nên không phải lo CORS.

---

## 0. Chuẩn bị

**Cách C — chưa có domain: quick tunnel (0 đồng, 1 phút)**

Cloudflare cấp một URL `https://<tên-ngẫu-nhiên>.trycloudflare.com` trỏ thẳng vào hệ thống,
không cần domain, không cần token:

```bash
docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml --profile quick up -d cloudflared-quick
docker logs cineroom-quick 2>&1 | grep -oE 'https://[a-z0-9-]+\.trycloudflare\.com' | head -1
```

Đợi khoảng 30–60 giây sau khi lấy URL thì DNS mới có hiệu lực. Đặt trong `deploy/.env`:

```
CORS_ALLOWED_ORIGINS=http://localhost:*,https://*.trycloudflare.com
```

Hạn chế phải biết:
- URL **đổi mỗi lần container restart** → không dùng được cho Google OAuth (origin cố định),
  và mỗi lần đổi phải khai báo lại webhook SePay.
- Cloudflare có thể ngắt quick tunnel bất kỳ lúc nào; đây là kênh để demo, không phải production.
- Tunnel có token (`cloudflared`) và quick tunnel (`cloudflared-quick`) chạy song song được.

**Lưu ý chung:** mọi biến trong `x-common-env` của `docker-compose.yml` được chia sẻ cho cả
10 container, nên sửa `CORS_ALLOWED_ORIGINS` hay `JWT_SECRET` sẽ khiến compose **recreate toàn
bộ stack** và hệ thống mất khoảng 60–90 giây để các service đăng ký lại với Eureka.

- Docker Engine/Desktop đang chạy (`docker info` không lỗi).
- Một domain đã trỏ DNS về Cloudflare (dùng bản free là đủ).
- Tài khoản Cloudflare đã bật **Zero Trust** (lần đầu vào sẽ được yêu cầu chọn team name, free).

## 1. Tạo tunnel

**Cách A — bằng dashboard (khuyến nghị, không cần cài cloudflared):**

1. Vào <https://one.dash.cloudflare.com> → **Networks → Tunnels → Create a tunnel**.
2. Chọn **Cloudflared** → đặt tên (ví dụ `cineroom`) → **Save tunnel**.
3. Màn hình **Install connector** hiện lệnh có `--token eyJ...`. **Copy nguyên token đó**
   (chuỗi dài sau `--token`), dán vào `TUNNEL_TOKEN` trong `deploy/.env`.
4. Sang tab **Public Hostname → Add a public hostname**:
   - Subdomain: `cineroom` — Domain: `tenmien.com`
   - Service: **Type = HTTP**, **URL = `frontend:80`**
   - Save. (Dùng `frontend` vì cloudflared chạy trong cùng Docker network của compose.)

**Cách B — bằng file cấu hình:** xem `deploy/cloudflared/config.yml`, cần mount file và
chạy `tunnel --config /etc/cloudflared/config.yml run`.

## 2. Điền biến môi trường

```bash
cp deploy/.env.prod.example deploy/.env
```

Điền vào `deploy/.env`:

| Biến | Giá trị |
| --- | --- |
| `JWT_SECRET` | `openssl rand -base64 48` |
| `INTERNAL_TOKEN` | `openssl rand -hex 32` |
| `DB_URL` / `DB_USERNAME` / `DB_PASSWORD` | chuỗi kết nối Supabase (Project Settings → Database). Thiếu là 5 service CSDL dừng ngay lúc khởi động |
| `SEPAY_WEBHOOK_API_KEY` | `openssl rand -hex 32` (nhớ dùng lại khi khai báo webhook SePay) |
| `TUNNEL_TOKEN` | token ở bước 1 |
| `CORS_ALLOWED_ORIGINS` | `https://cineroom.tenmien.com` (đúng domain đã gán, không có `/` cuối) |

`deploy/.env` đã nằm trong `.gitignore` — **không commit**.

## 3. Google Client ID phải có trước khi build

`VITE_GOOGLE_CLIENT_ID` được nhúng vào bundle JS **lúc build**, không đọc lúc chạy. Nên:

```bash
# frontend-react/.env (file này đã gitignore)
VITE_GOOGLE_CLIENT_ID=<client-id>.apps.googleusercontent.com
```

Trong Google Cloud Console → **APIs & Services → Credentials → OAuth client (Web)**:
- **Authorized JavaScript origins**: thêm `https://cineroom.tenmien.com`
- Giữ `http://localhost:5173` nếu vẫn muốn dev ở máy.

## 4. Chạy

```bash
docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml up -d --build
```

- Lần đầu build 3–6 phút (Maven + npm trong Docker).
- Theo dõi service khởi động: `docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml ps`
- Xem log: `... logs -f api-gateway` (hoặc `payment-service`, `frontend`, `cloudflared`).

Đợi khoảng 45–90 giây rồi mở `https://cineroom.tenmien.com`.

## 5. Khai báo webhook SePay

Bên SePay (Cấu hình → Webhooks), đặt:

- URL: `https://cineroom.tenmien.com/api/sepayWebhook`
- Xác thực: chọn **API Key** và dán `SEPAY_WEBHOOK_API_KEY`. Dashboard SePay gửi
  `Authorization: Apikey <key>`; endpoint cũng chấp nhận `Bearer <key>` và header
  `X-Secret-Key: <key>`. Không chọn HMAC-SHA256 hay OAuth 2.0 (code chưa hỗ trợ).
- Bước Tài khoản: bật **Dùng để xác thực thanh toán**, nhưng để **trống** bộ lọc mã
  thanh toán để giao dịch gõ sai nội dung vẫn về (hệ thống ghi log để đối soát tay).

Đường đi: Cloudflare → `frontend:80` → nginx `/api/` → `api-gateway` → `payment-service`.
Endpoint này đã được mở public ở `GatewayAuthorizationRules` và route `/api/sepayWebhook`.

## 6. Kiểm tra sau khi deploy

```bash
curl -I https://cineroom.tenmien.com                       # 200 + text/html
curl -s https://cineroom.tenmien.com/api/getMovies | head  # JSON, không phải HTML lỗi
docker compose --env-file deploy/.env -f deploy/docker-compose.prod.yml logs --tail=50 cloudflared
```

Nếu `/api/**` trả 502: gateway chưa lên xong, xem `logs -f api-gateway`.

## 7. Vận hành

- **Máy tự bật container sau khi reboot**: file prod đã đặt `restart: unless-stopped`
  (cần Docker daemon tự chạy khi khởi động máy: `sudo systemctl enable docker`).
- **Cập nhật code**: `git pull` rồi chạy lại lệnh ở bước 4 (Docker dùng cache, chỉ build phần đổi).
- **Tắt máy/tắt mạng = web sập.** Nếu cần online 24/7 mà không phụ thuộc máy cá nhân,
  chuyển sang Oracle Cloud Always Free: dùng đúng 2 file compose này, chỉ khác là chạy trên VM.
- **Nâng cấp lần đầu từ bản chưa có DLQ**: queue cũ trên broker chưa có args dead-letter, khai báo
  mới sẽ bị `PRECONDITION_FAILED` lúc khởi động. Trước khi deploy bản này, dừng booking-service và
  notification-service, xoá 2 queue `q.payment-completed.booking` / `q.payment-completed.notification`
  (RabbitMQ UI → Queues → Delete, hoặc `docker compose exec rabbitmq rabbitmqctl delete_queue <tên>`),
  rồi bật lại — hai queue sẽ được tạo lại kèm dead-letter.
- **Event lỗi (DLQ)**: queue `q.payment-completed.booking` và `q.payment-completed.notification`
  đều khai báo dead-letter exchange `mb.dlx.exchange`. Message xử lý lỗi được thử lại 3 lần
  (1s → 2s → 4s) rồi nằm ở `q.payment-completed.<service>.dlq`. Kiểm tra:
  RabbitMQ UI (`http://<host>:15673`, `guest/guest`) → Queues → chọn queue `.dlq` → **Get messages**.
  Chạy lại: copy payload → **Publish message** vào `mb.topic.exchange` với routing key
  `payment.completed`, xong **Purge** queue DLQ. Queue DLQ không có consumer nên message nằm
  lại vĩnh viễn cho tới khi purge.
- **Bảo mật**: mặc định RabbitMQ mở port `5672/15672` ra máy host với `guest/guest`.
  Nếu máy nối mạng công cộng, bỏ 2 dòng `ports` của service `rabbitmq` hoặc chặn bằng firewall.
- **RAM**: `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=60` đã đặt trong `docker-compose.yml`;
  nếu máy 8 GB mà thấy chậm, đặt `JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=40` trong
  `deploy/.env` để hạ heap, hoặc thêm `mem_limit` cho từng service trong overlay.
