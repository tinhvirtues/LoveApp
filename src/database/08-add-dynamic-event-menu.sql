-- Bổ sung cấu hình Menu Sự kiện / Dịp lễ động cho bảng NewYearGreetings.
ALTER TABLE "NewYearGreetings"
    ADD COLUMN IF NOT EXISTS "MenuEnabled" boolean NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS "MenuLabel" character varying(40) NOT NULL DEFAULT 'Năm mới',
    ADD COLUMN IF NOT EXISTS "MenuIcon" character varying(16) NOT NULL DEFAULT '🧧',
    ADD COLUMN IF NOT EXISTS "EventType" character varying(30) NOT NULL DEFAULT 'new-year';
