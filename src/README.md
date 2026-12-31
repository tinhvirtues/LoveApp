# LoveTogether - Production-oriented

Stack:

- Vue 3 + Vite + Pinia + Axios + SignalR client
- ASP.NET Core 10 Web API + SignalR + JWT
- PostgreSQL Windows
- IIS production hosting

## Khác với bản demo cũ

- Không còn `DatabaseSeeder`.
- App không tự tạo user `anh/em`.
- Login không còn button/demo account hard-code.
- Dashboard lấy nội dung từ bảng `Couples`.
- Danh sách interaction lấy từ bảng `InteractionTypes`.
- `POST /api/interactions` kiểm tra loại interaction trực tiếp từ DB.
- Không thêm API settings/admin; cấu hình được trả kèm `GET /api/couples/me`.
- Production Vue và API chạy cùng domain.
- `appsettings.json` không chứa DB password/JWT key.

## Database

Nếu nâng cấp từ DB demo hiện tại:

```text
database/03-upgrade-existing-schema.sql
database/04-configure-content.sql
```

Nếu DB mới hoàn toàn:

```text
database/01-create-database.sql
database/02-create-schema-fresh.sql
database/06-create-two-users-template.sql
database/04-configure-content.sql
```

## Build production

```powershell
.\publish.ps1
```

Xem hướng dẫn đầy đủ:

```text
PUBLISH_IIS.md
```
