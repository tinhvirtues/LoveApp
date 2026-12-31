-- Tạo bảng lưu cấu hình & nội dung Chúc Mừng Năm Mới cho từng cặp đôi.
CREATE TABLE IF NOT EXISTS "NewYearGreetings" (
    "Id" uuid PRIMARY KEY,
    "CoupleId" uuid NOT NULL UNIQUE REFERENCES "Couples"("Id") ON DELETE CASCADE,
    "IsEnabled" boolean NOT NULL DEFAULT TRUE,
    "UnlockAtUtc" timestamp with time zone NULL,
    "YearLabel" character varying(20) NOT NULL DEFAULT '2027',
    "Title" character varying(200) NOT NULL DEFAULT 'Chúc Mừng Năm Mới 2027 🎆',
    "Subtitle" character varying(300) NOT NULL DEFAULT 'Món quà năm mới đặc biệt dành riêng cho em',
    "SenderDisplayName" character varying(100) NOT NULL DEFAULT 'Tinhger',
    "ReceiverDisplayName" character varying(100) NOT NULL DEFAULT 'Dương Lê',
    "LetterBody" text NOT NULL DEFAULT '',
    "Signature" character varying(200) NOT NULL DEFAULT 'Mãi thương em ♥',
    "HighlightTitle" character varying(300) NOT NULL DEFAULT 'Một năm thật đáng nhớ bên nhau ✨',
    "FireworkSubline" character varying(500) NOT NULL DEFAULT 'Chúc hai đứa mình một năm mới bình an, rực rỡ và luôn nắm chặt tay nhau!',
    "FireworkTheme" character varying(30) NOT NULL DEFAULT 'gold-rose',
    "WishesJson" text NOT NULL DEFAULT '[]',
    "PhotosJson" text NOT NULL DEFAULT '[]',
    "LuckyEnvelopesJson" text NOT NULL DEFAULT '[]',
    "LanternsJson" text NOT NULL DEFAULT '[]',
    "UpdatedAtUtc" timestamp with time zone NOT NULL DEFAULT NOW()
);
