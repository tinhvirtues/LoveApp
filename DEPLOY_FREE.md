# Hướng dẫn Publish LoveTogether miễn phí (\$0/tháng)

Kiến trúc miễn phí khuyến nghị:
- **Database PostgreSQL:** [Neon](https://neon.tech) (gói Free, chọn region **Singapore**, không bị hết hạn sau 30 ngày) — hoặc [Supabase](https://supabase.com).
- **Web App (Vue 3 + ASP.NET Core 10 + SignalR):** [Render](https://render.com) (gói Free, region **Singapore**, dùng sẵn `Dockerfile` và `render.yaml` trong repo) — hoặc **Google Cloud Run**.

---

## Bước 1: Tạo PostgreSQL miễn phí trên Neon

1. Đăng ký tài khoản miễn phí tại https://neon.tech (đăng nhập bằng GitHub/Google).
2. Tạo Project mới:
   - **Database name:** `love_together`
   - **Region:** `AWS Asia Pacific (Singapore)` (gần Việt Nam nhất).
3. Vào mục **Connection Details**, copy chuỗi kết nối dạng URI:
   ```text
   postgresql://<user>:<password>@<host>/love_together?sslmode=require
   ```
   *(Backend đã được cập nhật trong `Program.cs` để nhận trực tiếp chuỗi `postgresql://...` này.)*

---

## Bước 2: Đưa dữ liệu (Database) đang có từ máy dev lên Neon

> Dữ liệu hiện tại nằm trong PostgreSQL trên máy dev của bạn (không nằm trong GitHub repo). Bạn chỉ cần chạy 2 lệnh sau trên máy Windows đang có PostgreSQL:

### 2.1. Export toàn bộ schema + dữ liệu từ máy local
Mở PowerShell (đảm bảo `pg_dump` và `psql` có trong PATH, thường nằm ở `C:\Program Files\PostgreSQL\<version>\bin`):

```powershell
pg_dump -h localhost -p 5432 -U postgres -d love_together --no-owner --no-acl -f love_together_backup.sql
```
*(Nhập mật khẩu PostgreSQL local khi được hỏi.)*

### 2.2. Import lên Neon
Thay `<NEON_CONNECTION_URI>` bằng chuỗi bạn copy ở Bước 1:

```powershell
psql "<NEON_CONNECTION_URI>" -f love_together_backup.sql
```

Kiểm tra nhanh dữ liệu đã lên đủ chưa:
```powershell
psql "<NEON_CONNECTION_URI>" -c "\dt"
```

---

## Bước 3: Deploy Web lên Render (Free, 1-click Blueprint)

1. Đăng ký / đăng nhập https://render.com bằng tài khoản GitHub của bạn.
2. Bấm **New +** -> **Blueprint**.
3. Chọn repo **`tinhvirtues/LoveApp`** (Render sẽ tự đọc file `render.yaml` và `Dockerfile`).
4. Điền các biến môi trường khi Render hỏi:

| Biến môi trường | Giá trị |
|---|---|
| `ConnectionStrings__PostgreSql` | Dán nguyên chuỗi `postgresql://...` từ Neon ở Bước 1 |
| `Jwt__Key` | Render tự sinh ngẫu nhiên (hoặc tự đặt chuỗi dài >= 32 ký tự) |
| `WebPush__Subject` | URL web của bạn sau khi deploy, ví dụ `https://lovetogether.onrender.com` *(có thể điền tạm rồi cập nhật lại sau khi có URL)* |
| `WebPush__PublicKey` | Copy từ `WebPush.PublicKey` trong `appsettings.json` (hoặc tạo cặp VAPID mới) |
| `WebPush__PrivateKey` | Copy từ `WebPush.PrivateKey` trong `appsettings.json` |
| `PasswordManagement__SetupKey` | Render tự sinh ngẫu nhiên |
| `Gifts__ManagerUserId` | Copy từ `Gifts.ManagerUserId` trong `appsettings.json` (`0297a2f4-20d1-468b-9f66-0aa6cc0bb4dd`) |

5. Bấm **Apply** -> đợi Render build Docker image (~3–5 phút).
6. Khi trạng thái chuyển sang **Live**, mở `https://<ten-app>.onrender.com/health`:
   - Thấy `{"status":"ok","database":"PostgreSQL",...}` là thành công!
   - Mở `https://<ten-app>.onrender.com` để đăng nhập bằng tài khoản đã import ở Bước 2.

---

## Lưu ý quan trọng khi chạy gói Free

1. **Tự ngủ (Sleep) trên Render Free:**
   - Sau 15 phút không có truy cập, Render Free sẽ tạm ngủ; lần mở lại đầu tiên mất ~30–50 giây để khởi động.
   - Nếu muốn wake-up nhanh hơn (~2–5 giây) mà vẫn \$0/tháng, bạn có thể dùng **Google Cloud Run** (cùng `Dockerfile` này).
2. **Ảnh upload (`wwwroot/uploads`):**
   - Hiện tại `MomentsController` và `CouplesController` lưu ảnh upload trực tiếp vào thư mục `wwwroot/uploads` trên ổ đĩa container.
   - Trên Render Free và Cloud Run, **ổ đĩa container là tạm thời** — mỗi lần restart/redeploy các file trong `wwwroot/uploads` sẽ bị mất.
   - **Cách xử lý:** Nếu bạn dùng tính năng upload ảnh Moments / hình nền lâu dài, nên chuyển lưu file sang object storage miễn phí như **Cloudflare R2** (10GB free) hoặc **Supabase Storage** (1GB free).
3. **Bảo mật `appsettings.json`:**
   - Khi đã chuyển lên cloud và cấu hình đủ biến môi trường trên Render/Cloud Run, bạn nên đổi lại `Jwt__Key` và mật khẩu DB khác với bản local đang có trong `appsettings.json`.
