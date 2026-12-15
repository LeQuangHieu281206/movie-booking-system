-- =============================================================================
-- CineRoom — dữ liệu mẫu tối thiểu để chạy thử luồng đặt vé
-- Chạy sau docs/database/schema.sql trên một database trống:
--   psql "$SUPABASE_DB_URL" -f docs/database/schema.sql
--   psql "$SUPABASE_DB_URL" -f docs/database/seed.sql
-- Script idempotent ở mức dữ liệu danh mục; KHÔNG chạy trên dữ liệu thật.
-- =============================================================================

BEGIN;

-- Thể loại ------------------------------------------------------------------
INSERT INTO public.genres (name) VALUES
    ('Hành động'), ('Hài'), ('Kinh dị'), ('Tâm lý'), ('Hoạt hình'),
    ('Khoa học viễn tưởng'), ('Tình cảm'), ('Phiêu lưu')
ON CONFLICT (name) DO NOTHING;

-- Người dùng ----------------------------------------------------------------
-- Mật khẩu mẫu: Admin@12345 / Customer@12345 (BCrypt, sinh bằng user-service).
INSERT INTO public.users (full_name, email, password_hash, phone_number, role, auth_provider)
VALUES
    ('Quản trị CineRoom', 'admin@cineroom.local',
     '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5B0P7uZ0m3cQ0dQ0Xk1oTJ0N4J8Uu', '0900000001', 'ADMIN', 'LOCAL'),
    ('Khách mẫu', 'customer@cineroom.local',
     '$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5B0P7uZ0m3cQ0dQ0Xk1oTJ0N4J8Uu', '0900000002', 'CUSTOMER', 'LOCAL')
ON CONFLICT (email) DO NOTHING;

-- Phim ----------------------------------------------------------------------
INSERT INTO public.movies
    (title, description, duration_minutes, language, release_date, poster_url, trailer_url,
     age_restriction, status, director, actors, hot_rank)
VALUES
    ('Kẻ Trộm Mặt Trăng 4', 'Gru và các Minion trở lại với một âm mưu mới.',
     95, 'Phụ đề Việt', '2026-06-20', NULL, NULL, 'P', 'SHOWING', 'Kyle Balda',
     'Steve Carell, Kristen Wiig', 1),
    ('Dune: Hành Tinh Cát 3', 'Paul Atreides đối đầu với hậu quả từ lựa chọn của mình.',
     165, 'Phụ đề Việt', '2026-12-18', NULL, NULL, 'T16', 'SHOWING', 'Denis Villeneuve',
     'Timothée Chalamet, Zendaya', 2),
    ('Mắt Biếc', 'Câu chuyện tình đơn phương của Ngạn dành cho Hà Lan.',
     117, 'Tiếng Việt', '2019-12-20', NULL, NULL, 'T13', 'ENDED', 'Victor Vũ',
     'Trần Nghĩa, Đỗ Hải Yến', NULL)
ON CONFLICT DO NOTHING;

-- Gán thể loại cho phim
INSERT INTO public.movie_genres (movie_id, genre_id)
SELECT m.movie_id, g.genre_id
FROM public.movies m
JOIN public.genres g ON g.name IN ('Hoạt hình', 'Hài')
WHERE m.title = 'Kẻ Trộm Mặt Trăng 4'
ON CONFLICT DO NOTHING;

INSERT INTO public.movie_genres (movie_id, genre_id)
SELECT m.movie_id, g.genre_id
FROM public.movies m
JOIN public.genres g ON g.name IN ('Khoa học viễn tưởng', 'Phiêu lưu')
WHERE m.title = 'Dune: Hành Tinh Cát 3'
ON CONFLICT DO NOTHING;

-- Rạp, phòng, ghế -----------------------------------------------------------
INSERT INTO public.cinemas (name, address, city, phone_number)
SELECT 'CineRoom Trần Thái', '123 Trần Thái Tông, Cầu Giấy', 'Hà Nội', '0243000001'
WHERE NOT EXISTS (SELECT 1 FROM public.cinemas WHERE name = 'CineRoom Trần Thái');

INSERT INTO public.rooms (cinema_id, name, total_seats, room_type)
SELECT c.cinema_id, 'Phòng 1', 40, '2D'
FROM public.cinemas c
WHERE c.name = 'CineRoom Trần Thái'
  AND NOT EXISTS (SELECT 1 FROM public.rooms r WHERE r.cinema_id = c.cinema_id AND r.name = 'Phòng 1');

-- 4 hàng x 10 ghế; hàng C, D là VIP, ghế số 10 của hàng D là ghế đôi
INSERT INTO public.seats (room_id, seat_row, seat_number, seat_type)
SELECT r.room_id,
       row_letter,
       seat_no,
       CASE WHEN row_letter IN ('C', 'D') THEN 'VIP'::public.seat_type_enum
            ELSE 'NORMAL'::public.seat_type_enum END
FROM public.rooms r
JOIN public.cinemas c ON c.cinema_id = r.cinema_id AND c.name = 'CineRoom Trần Thái'
CROSS JOIN (VALUES ('A'), ('B'), ('C'), ('D')) AS rows(row_letter)
CROSS JOIN generate_series(1, 10) AS seat_no
WHERE r.name = 'Phòng 1'
ON CONFLICT (room_id, seat_row, seat_number) DO NOTHING;

-- Suất chiếu ----------------------------------------------------------------
INSERT INTO public.showtimes (movie_id, room_id, start_time, end_time, base_price, status)
SELECT m.movie_id, r.room_id,
       date_trunc('day', now()) + interval '18 hours 15 minutes',
       date_trunc('day', now()) + interval '18 hours 15 minutes' + (m.duration_minutes || ' minutes')::interval,
       90000, 'SCHEDULED'
FROM public.movies m
JOIN public.rooms r ON r.name = 'Phòng 1'
JOIN public.cinemas c ON c.cinema_id = r.cinema_id AND c.name = 'CineRoom Trần Thái'
WHERE m.title = 'Dune: Hành Tinh Cát 3'
  AND NOT EXISTS (
      SELECT 1 FROM public.showtimes s
      WHERE s.movie_id = m.movie_id AND s.room_id = r.room_id
        AND s.start_time = date_trunc('day', now()) + interval '18 hours 15 minutes');

COMMIT;

-- Ghi chú:
-- * Dòng trạng thái ghế (showtime_seats) không cần nạp trước: ghế không có dòng
--   được coi là AVAILABLE, movie-service tạo dòng khi khách giữ ghế.
-- * Hai tài khoản mẫu dùng mật khẩu BCrypt ở trên chỉ để chạy thử; đổi mật khẩu
--   ngay sau khi đăng nhập lần đầu.
