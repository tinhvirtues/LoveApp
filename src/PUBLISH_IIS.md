# Publish LoveTogether - Vue + ASP.NET Core 10 + PostgreSQL Windows

## Kiến trúc production đề xuất

Vì website chỉ có 2 người sử dụng, cách đơn giản nhất là publish Vue và ASP.NET Core thành **một website duy nhất**:

```text
Browser
   |
   | HTTPS
   v
IIS
   |
   v
ASP.NET Core 10
   |-- /            -> Vue build trong wwwroot
   |-- /api/*       -> Web API
   |-- /hubs/love   -> SignalR WebSocket
   |
   v
PostgreSQL
```

Ưu điểm:

- FE và BE cùng domain.
- Không cần CORS ở production.
- Không cần hard-code `localhost:5075` trong Vue.
- SignalR tự dùng cùng domain.
- Chỉ cần mở port 443 ra Internet.
- PostgreSQL có thể giữ ở `localhost:5432`, không public DB ra Internet.

---

## 1. Những dữ liệu đã bỏ hard-code / seed

Backend production **không còn gọi `DatabaseSeeder`** và **không tự insert user/demo data khi start**.

Các dữ liệu cá nhân được đọc từ PostgreSQL:

### Users

```text
Username
PasswordHash
DisplayName
Avatar
```

### Couples

```text
StartDate
SiteName
HeaderText
HeroTitle
LoveQuote
SidebarNote
BackgroundImageUrl
```

### InteractionTypes

```text
Code
Label
Icon
Description
DefaultMessage
SortOrder
IsQuickAction
IsActive
```

Frontend không còn hard-code danh sách:

```text
Nhớ
Chọc
Yêu thương
Tặng quà
Ôm ảo
...
```

`GET /api/couples/me` trả luôn cấu hình dashboard + `InteractionTypes`, vì vậy **không cần thêm API cấu hình riêng**.

Bạn muốn đổi nội dung chỉ cần sửa PostgreSQL và reload web.

---

## 2. Database hiện có từ bản demo

Nếu DB hiện tại đã có:

```text
Users
Couples
Interactions
```

thì **không xóa dữ liệu**.

Mở pgAdmin -> `love_together` -> Query Tool và chạy:

```text
database/03-upgrade-existing-schema.sql
```

Sau đó chỉnh nội dung bằng:

```text
database/04-configure-content.sql
```

Kiểm tra bằng:

```text
database/05-check-data.sql
```

Từ thời điểm này, các user cũ trong DB là dữ liệu thật. Backend không seed lại nữa.

---

## 3. Database hoàn toàn mới

Nếu tạo database mới:

1. Chạy `database/01-create-database.sql` khi đang kết nối DB `postgres`.
2. Chuyển Query Tool sang `love_together`.
3. Chạy `database/02-create-schema-fresh.sql`.
4. Tạo đúng 2 user + một Couple bằng `database/06-create-two-users-template.sql`.
5. Chạy `database/04-configure-content.sql` để cấu hình InteractionTypes.

### Password không lưu plain text

Tạo PasswordHash bằng tool đi kèm:

```powershell
dotnet run --project tools\PasswordHashGenerator -- "MAT_KHAU_MOI"
```

Copy chuỗi hash trả ra và đặt vào `PasswordHash` trong PostgreSQL.

---

## 4. Không đưa các secret sau vào PostgreSQL

Các giá trị sau **không nên lưu trong bảng cấu hình DB**:

```text
PostgreSQL connection string / DB password
JWT signing key
```

Lý do: backend phải biết connection string **trước khi kết nối được DB**, nên không thể lấy DB password từ chính DB đó.

Các secret này nên đặt ở:

- Development: `.NET User Secrets`.
- Production: Windows Environment Variables / IIS configuration có ACL phù hợp.

`appsettings.json` trong project đã không còn chứa password DB và JWT key.

---

## 5. Cấu hình local development

Tại thư mục:

```text
backend/LoveTogether.Api
```

Nếu chưa khởi tạo User Secrets:

```powershell
dotnet user-secrets init
```

Đặt connection string:

```powershell
dotnet user-secrets set "ConnectionStrings:PostgreSql" "Host=localhost;Port=5432;Database=love_together;Username=postgres;Password=MAT_KHAU_DB;Pooling=true;Timeout=15;Command Timeout=30"
```

Đặt JWT key đủ dài:

```powershell
dotnet user-secrets set "Jwt:Key" "MOT_CHUOI_NGAU_NHIEN_DAI_IT_NHAT_32_KY_TU"
```

Chạy BE:

```powershell
dotnet run
```

FE development đã có:

```text
frontend/.env.development
```

với:

```env
VITE_API_URL=http://localhost:5075
```

Chạy FE:

```powershell
cd frontend
npm install
npm run dev
```

---

## 6. Build production

Từ root project chạy:

```powershell
.\publish.ps1
```

Script thực hiện:

```text
npm install
    ↓
npm run build
    ↓
frontend/dist
    ↓
copy vào backend/LoveTogether.Api/wwwroot
    ↓
dotnet publish -c Release
    ↓
publish/
```

Kết quả cuối cùng nằm ở:

```text
LoveTogether_Production/publish
```

Production Vue để `VITE_API_URL` rỗng, nên browser tự gọi:

```text
https://domain-cua-ban/api/...
https://domain-cua-ban/hubs/love
```

Không còn dùng `localhost:5075` khi publish.

---

# 7. Chuẩn bị Windows Server / Windows VPS

Cài:

1. IIS.
2. IIS `Static Content`.
3. IIS `WebSocket Protocol`.
4. ASP.NET Core Hosting Bundle tương ứng với .NET 10 runtime.
5. PostgreSQL nếu DB đặt cùng server.

Nếu PostgreSQL và IIS nằm cùng máy, nên để:

```text
Host=localhost
Port=5432
```

và **không mở port 5432 trên router/firewall Internet**.

---

## 8. Copy file publish lên server

Ví dụ tạo:

```text
C:\Sites\LoveTogether
```

Copy toàn bộ nội dung trong:

```text
publish\
```

vào:

```text
C:\Sites\LoveTogether
```

Không copy source Vue lên server nếu không cần build trên server.

---

# 9. Cấu hình secret trên Windows production

Mở PowerShell bằng quyền Administrator.

### Connection string

```powershell
[Environment]::SetEnvironmentVariable(
  "ConnectionStrings__PostgreSql",
  "Host=localhost;Port=5432;Database=love_together;Username=postgres;Password=MAT_KHAU_DB;Pooling=true;Timeout=15;Command Timeout=30",
  "Machine"
)
```

### JWT key

```powershell
[Environment]::SetEnvironmentVariable(
  "Jwt__Key",
  "MOT_CHUOI_RANDOM_RAT_DAI_VA_KHONG_DUNG_LAI_O_NOI_KHAC",
  "Machine"
)
```

Sau đó restart IIS/server để worker process nhận environment mới.

Có thể kiểm tra bằng PowerShell:

```powershell
[Environment]::GetEnvironmentVariable("ConnectionStrings__PostgreSql", "Machine")
```

Không commit các secret này lên Git.

---

# 10. Tạo website trên IIS

Mở **IIS Manager**.

### Application Pool

Tạo App Pool:

```text
LoveTogether
```

Thiết lập:

```text
.NET CLR Version: No Managed Code
Managed pipeline: Integrated
```

### Website

`Sites -> Add Website`:

```text
Site name: LoveTogether
Physical path: C:\Sites\LoveTogether
Application Pool: LoveTogether
Port: 80
Host name: love.domain.com   (nếu có domain)
```

Sau khi có SSL certificate thì thêm binding:

```text
https
port 443
host: love.domain.com
```

Sau đó nên redirect HTTP -> HTTPS.

---

# 11. SignalR trên IIS

SignalR cần WebSocket để hoạt động tốt.

Trong Windows Features / Server Manager đảm bảo IIS có:

```text
WebSocket Protocol
```

Sau khi publish HTTPS:

```text
https://love.domain.com
```

SignalR sẽ tự kết nối tới:

```text
wss://love.domain.com/hubs/love
```

Không cần cấu hình URL riêng trong Vue.

---

# 12. Test sau khi publish

Trước tiên kiểm tra:

```text
https://love.domain.com/health
```

Kết quả mong muốn:

```json
{
  "status": "ok",
  "database": "PostgreSQL"
}
```

Sau đó mở website bằng 2 browser/profile khác nhau:

```text
Chrome       -> User 1
Edge/mobile  -> User 2
```

User 1 gửi `Chọc`.

Luồng mong muốn:

```text
User 1
  ↓
POST /api/interactions
  ↓
PostgreSQL
  ↓
SignalR
  ↓
User 2 nhận popup/toast realtime
```

---

# 13. Nếu publish từ máy ở nhà thay vì VPS

Muốn người yêu truy cập qua Internet thì máy chạy IIS phải có thể được Internet truy cập.

Thông thường cần:

```text
Domain/DDNS
Public IP hoặc cơ chế tunnel
Router port forwarding 443
Windows Firewall cho HTTPS
HTTPS certificate
Máy phải chạy 24/7
```

Không nên public trực tiếp:

```text
5432 PostgreSQL
5075 ASP.NET Core dev port
5173 Vite dev port
```

Internet chỉ nên thấy:

```text
443 HTTPS
```

Nếu ISP dùng CGNAT thì port forwarding có thể không hoạt động. Khi đó Windows VPS/cloud server thường dễ quản lý hơn.

---

# 14. Chỉnh dữ liệu trực tiếp trong PostgreSQL

Vì chỉ có 2 người, không cần làm trang admin/API settings.

Ví dụ đổi tên hiển thị:

```sql
UPDATE "Users"
SET "DisplayName" = 'Tên muốn hiển thị'
WHERE "Username" = 'user1';
```

Đổi avatar emoji / URL text:

```sql
UPDATE "Users"
SET "Avatar" = '🥰'
WHERE "Username" = 'user2';
```

Đổi ngày bắt đầu:

```sql
UPDATE "Couples"
SET "StartDate" = TIMESTAMPTZ '2024-10-19 00:00:00+07';
```

Đổi câu trên Dashboard:

```sql
UPDATE "Couples"
SET
  "HeroTitle" = 'Nội dung mới',
  "LoveQuote" = 'Câu quote mới 💕';
```

Đổi message mặc định của nút Nhớ:

```sql
UPDATE "InteractionTypes"
SET "DefaultMessage" = 'Nhớ em nhiều lắm ❤️'
WHERE "Code" = 'miss';
```

Tắt một chức năng:

```sql
UPDATE "InteractionTypes"
SET "IsActive" = FALSE
WHERE "Code" = 'gift';
```

Đổi thứ tự:

```sql
UPDATE "InteractionTypes"
SET "SortOrder" = 5
WHERE "Code" = 'hug';
```

Đưa vào nhóm thao tác nhanh:

```sql
UPDATE "InteractionTypes"
SET "IsQuickAction" = TRUE
WHERE "Code" = 'goodnight';
```

Sau khi sửa, reload web là Vue lấy dữ liệu mới từ `/api/couples/me`.

---

# 15. Những gì vẫn nên để trong code

Không cần đưa toàn bộ UI vào DB. Các nội dung sau nên giữ trong Vue:

```text
Tên menu: Trang chủ / Tương tác / Lịch sử
Text nút: Đăng xuất / Gửi ngay
Layout
CSS
Router
Thông báo lỗi kỹ thuật
```

DB chỉ nên chứa **dữ liệu thay đổi của hai người và cấu hình nghiệp vụ**.

---

# 16. Checklist trước production

- [ ] `DatabaseSeeder.cs` không còn trong project.
- [ ] `Program.cs` không gọi Seed/EnsureCreated.
- [ ] Đã chạy script schema phù hợp.
- [ ] PostgreSQL có đúng 2 Users.
- [ ] Có đúng 1 Couple liên kết 2 user.
- [ ] `InteractionTypes` có dữ liệu.
- [ ] `appsettings.json` không chứa DB password.
- [ ] `appsettings.json` không chứa JWT secret.
- [ ] Production dùng HTTPS.
- [ ] IIS đã bật WebSocket Protocol.
- [ ] PostgreSQL port 5432 không public Internet.
- [ ] `/health` trả status ok.
- [ ] Test bằng hai tài khoản trên hai browser/profile.
