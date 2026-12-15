-- =============================================================================
-- CineRoom — schema cơ sở dữ liệu (PostgreSQL 15, Supabase)
--
-- File này là bản gộp để đọc và dựng lại nhanh một database trống:
--   1. Khối A: kiểu ENUM + 12 bảng gốc (nguồn: docs/database/data-dictionary.md).
--   2. Khối B: nội dung database/migrations/*.sql áp theo thứ tự tên file.
-- Nguồn chuẩn để chạy trên môi trường thật vẫn là database/migrations/:
--   psql "$SUPABASE_DB_URL" -f database/migrations/001_payments_and_hardening.sql
--   ... lần lượt 002 → 006
-- Kiểm tra: docs/guides/supabase-setup.md
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- KHỐI A — Kiểu ENUM
-- ---------------------------------------------------------------------------
CREATE TYPE public.user_role_enum        AS ENUM ('CUSTOMER', 'ADMIN');
CREATE TYPE public.age_restriction_enum  AS ENUM ('P', 'K', 'T13', 'T16', 'T18');
CREATE TYPE public.movie_status_enum     AS ENUM ('UPCOMING', 'SHOWING', 'ENDED');
CREATE TYPE public.room_type_enum        AS ENUM ('2D', '3D', 'IMAX', '4DX');
CREATE TYPE public.seat_type_enum        AS ENUM ('NORMAL', 'VIP', 'COUPLE');
CREATE TYPE public.showtime_status_enum  AS ENUM ('SCHEDULED', 'ONGOING', 'ENDED', 'CANCELLED');
CREATE TYPE public.seat_status_enum      AS ENUM ('AVAILABLE', 'HOLDING', 'BOOKED');
CREATE TYPE public.booking_status_enum   AS ENUM ('PENDING', 'PAID', 'CANCELLED', 'EXPIRED');
CREATE TYPE public.payment_method_enum   AS ENUM ('CASH', 'BANK_TRANSFER');
CREATE TYPE public.payment_status_enum   AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED');

-- ---------------------------------------------------------------------------
-- KHỐI A — Bảng gốc
-- ---------------------------------------------------------------------------
CREATE TABLE public.users (
    user_id       bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name     text        NOT NULL,
    email         text        NOT NULL UNIQUE,
    password_hash text,
    phone_number  varchar(12),
    role          public.user_role_enum NOT NULL DEFAULT 'CUSTOMER',
    auth_provider varchar(20) NOT NULL DEFAULT 'LOCAL'
                  CONSTRAINT users_auth_provider_check CHECK (auth_provider IN ('LOCAL', 'GOOGLE')),
    google_id     varchar(255) UNIQUE,
    created_at    timestamptz NOT NULL DEFAULT now(),
    updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.movies (
    movie_id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title            text    NOT NULL,
    description      text,
    duration_minutes smallint CONSTRAINT movies_duration_check CHECK (duration_minutes > 0),
    language         text,
    release_date     date,
    poster_url       text,
    trailer_url      text,
    age_restriction  public.age_restriction_enum,
    status           public.movie_status_enum NOT NULL DEFAULT 'UPCOMING',
    director         text,
    actors           text,
    hot_rank         smallint,             -- migration 005_hot_movies.sql
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.genres (
    genre_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name     text NOT NULL UNIQUE
);

CREATE TABLE public.movie_genres (
    movie_id bigint NOT NULL REFERENCES public.movies (movie_id) ON DELETE CASCADE,
    genre_id bigint NOT NULL REFERENCES public.genres (genre_id) ON DELETE CASCADE,
    PRIMARY KEY (movie_id, genre_id)
);

CREATE TABLE public.cinemas (
    cinema_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name         text NOT NULL,
    address      text NOT NULL,
    city         text NOT NULL,
    phone_number varchar(12),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.rooms (
    room_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    cinema_id   bigint NOT NULL REFERENCES public.cinemas (cinema_id),
    name        text   NOT NULL,
    total_seats smallint CONSTRAINT rooms_total_seats_check CHECK (total_seats >= 0),
    room_type   public.room_type_enum NOT NULL DEFAULT '2D',
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.seats (
    seat_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    room_id     bigint NOT NULL REFERENCES public.rooms (room_id),
    seat_row    text   NOT NULL,
    seat_number smallint NOT NULL CONSTRAINT seats_number_check CHECK (seat_number > 0),
    seat_type   public.seat_type_enum NOT NULL DEFAULT 'NORMAL',
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT seats_room_row_number_uk UNIQUE (room_id, seat_row, seat_number)
);

CREATE TABLE public.showtimes (
    showtime_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    movie_id    bigint NOT NULL REFERENCES public.movies (movie_id),
    room_id     bigint NOT NULL REFERENCES public.rooms (room_id),
    start_time  timestamptz NOT NULL,
    end_time    timestamptz NOT NULL,
    base_price  numeric(12, 0) NOT NULL CONSTRAINT showtimes_price_check CHECK (base_price >= 0),
    status      public.showtime_status_enum NOT NULL DEFAULT 'SCHEDULED',
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT showtimes_time_check CHECK (end_time > start_time)
);

-- Nguồn duy nhất xác định trạng thái ghế của một suất chiếu.
CREATE TABLE public.showtime_seats (
    showtime_seat_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    showtime_id      bigint NOT NULL REFERENCES public.showtimes (showtime_id),
    seat_id          bigint NOT NULL REFERENCES public.seats (seat_id),
    status           public.seat_status_enum NOT NULL DEFAULT 'AVAILABLE',
    hold_by          text,
    hold_until       timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    updated_at       timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT showtime_seats_showtime_seat_uk UNIQUE (showtime_id, seat_id)
);

CREATE TABLE public.bookings (
    booking_id     bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id        bigint NOT NULL REFERENCES public.users (user_id),
    showtime_id    bigint NOT NULL REFERENCES public.showtimes (showtime_id),
    booking_code   text   NOT NULL UNIQUE,
    total_amount   numeric(12, 0) NOT NULL CONSTRAINT bookings_total_check CHECK (total_amount >= 0),
    status         public.booking_status_enum NOT NULL DEFAULT 'PENDING',
    payment_method public.payment_method_enum,
    booking_time   timestamptz NOT NULL DEFAULT now(),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.booking_details (
    booking_detail_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id        bigint NOT NULL REFERENCES public.bookings (booking_id) ON DELETE CASCADE,
    seat_id           bigint NOT NULL REFERENCES public.seats (seat_id),
    showtime_seat_id  bigint NOT NULL REFERENCES public.showtime_seats (showtime_seat_id),
    price             numeric(12, 0) NOT NULL CONSTRAINT booking_details_price_check CHECK (price >= 0),
    created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.payments (
    payment_id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    booking_id      bigint NOT NULL,
    amount          numeric(12, 0) NOT NULL CONSTRAINT payments_amount_check CHECK (amount >= 0),
    currency        varchar(8) NOT NULL DEFAULT 'VND',
    status          public.payment_status_enum NOT NULL DEFAULT 'PENDING',
    provider        varchar(32) NOT NULL DEFAULT 'SEPAY',
    provider_txn_id text,
    reference_code  text,
    qr_url          text,
    raw_payload     jsonb,
    failure_reason  text,
    paid_at         timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT uk_payments_provider_txn UNIQUE (provider, provider_txn_id)
);

-- ---------------------------------------------------------------------------
-- KHỐI A — Chỉ mục
-- ---------------------------------------------------------------------------
CREATE INDEX idx_bookings_status_time   ON public.bookings (status, booking_time);
CREATE INDEX idx_bookings_user          ON public.bookings (user_id);
CREATE INDEX idx_bookings_showtime      ON public.bookings (showtime_id);
CREATE INDEX idx_booking_details_booking ON public.booking_details (booking_id);
CREATE INDEX idx_booking_details_seat    ON public.booking_details (seat_id);
CREATE INDEX idx_booking_details_showtime_seat ON public.booking_details (showtime_seat_id);
CREATE INDEX idx_payments_booking       ON public.payments (booking_id);
CREATE INDEX idx_payments_status        ON public.payments (status);
CREATE INDEX idx_payments_reference     ON public.payments (reference_code);
CREATE INDEX idx_showtimes_movie_start  ON public.showtimes (movie_id, start_time);
CREATE INDEX idx_showtimes_room_start   ON public.showtimes (room_id, start_time);
CREATE INDEX idx_showtime_seats_seat    ON public.showtime_seats (seat_id);
CREATE INDEX idx_seats_room             ON public.seats (room_id);
CREATE INDEX idx_rooms_cinema           ON public.rooms (cinema_id);
CREATE INDEX idx_movie_genres_genre     ON public.movie_genres (genre_id);
CREATE INDEX idx_users_google_id        ON public.users (google_id);

COMMENT ON TABLE public.payments IS 'Lịch sử giao dịch thanh toán do payment-service ghi nhận';
COMMENT ON COLUMN public.payments.provider_txn_id IS 'ID giao dịch phía cổng thanh toán, dùng để chống xử lý trùng webhook';
COMMENT ON COLUMN public.payments.reference_code IS 'Nội dung đối soát, ví dụ DH19';

COMMIT;

-- ---------------------------------------------------------------------------
-- KHỐI B — Migration bổ sung
-- Nội dung từng file nằm trong database/migrations/, chạy theo thứ tự:
--   001_payments_and_hardening.sql        bảng payments, FK, index, hardening
--   002_enums_and_text.sql                ENUM native, nới kiểu text
--   002_remove_card_ewallet_payment_methods.sql  bỏ CARD/E_WALLET
--   003_phone_varchar12.sql               phone_number varchar(12)
--   004_google_oauth_support.sql           auth_provider, google_id
--   005_enum_columns.sql                  chuyển cột sang ENUM
--   005_hot_movies.sql                    movies.hot_rank
--   006_payment_status_enum.sql           payments.status sang ENUM
-- Khối A đã bao gồm kết quả cuối của các migration này, nên database mới chỉ cần
-- chạy Khối A rồi nạp dữ liệu mẫu: docs/database/seed.sql
-- ---------------------------------------------------------------------------
