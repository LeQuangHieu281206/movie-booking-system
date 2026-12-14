import { isAdmin } from "./domain.js";

/**
 * Kiểm tra người dùng có đang nhập từ khóa hoặc chọn thể loại lọc hay không.
 */
export function hasActiveCatalogFilters({ query = "", genre = "" } = {}) {
  return Boolean(String(query || "").trim() || String(genre ?? "").trim());
}

/**
 * Trả về tiêu đề, gợi ý và khả năng xóa bộ lọc khi danh sách phim trống.
 */
export function catalogEmptyState({
  status = "SHOWING",
  search = "",
  genre = "",
} = {}) {
  if (String(search || "").trim() || String(genre ?? "").trim()) {
    return {
      title: "Không tìm thấy phim phù hợp",
      hint: "Thử đổi từ khóa hoặc chọn thể loại khác.",
      canReset: true,
    };
  }
  if (status === "UPCOMING") {
    return {
      title: "Hiện chưa có phim sắp chiếu",
      hint: "Phim mới sẽ xuất hiện ở đây ngay khi có lịch khởi chiếu.",
      canReset: false,
    };
  }
  return {
    title: "Hiện chưa có phim đang chiếu",
    hint: "Các suất chiếu mới sẽ được cập nhật sớm.",
    canReset: false,
  };
}

/**
 * Nhãn đếm số lượng phim ở thanh bộ lọc; tránh hiện "0 bộ phim" khi đang tải hoặc lỗi.
 */
export function catalogResultLabel({
  loading = false,
  error = "",
  total = 0,
} = {}) {
  if (loading) return "Đang tìm…";
  if (error) return "";
  return `${Math.max(Number(total) || 0, 0)} bộ phim`;
}

/**
 * Ưu tiên phim người dùng vừa mở chi tiết (kể cả từ trang 2+) trước khi tìm trong trang đầu.
 */
export function resolveBookingMovie({
  selectedMovie = null,
  movies = [],
  showtime = null,
} = {}) {
  if (!showtime || showtime.movieId == null) return undefined;
  const targetId = String(showtime.movieId);
  if (
    selectedMovie &&
    selectedMovie.movieId != null &&
    String(selectedMovie.movieId) === targetId
  ) {
    return selectedMovie;
  }
  return (movies || []).find(
    (item) => item && item.movieId != null && String(item.movieId) === targetId,
  );
}

/**
 * Đích điều hướng khi bấm nút tên tài khoản trên header theo vai trò.
 */
export function profileNavigationTarget(user) {
  if (!user) {
    return { route: "auth", label: "Đăng nhập hoặc đăng ký" };
  }
  if (isAdmin(user.role)) {
    return {
      route: "admin",
      label: `Trang quản trị của ${user.fullName || "quản trị viên"}`,
    };
  }
  return {
    route: "tickets",
    label: `Vé của ${user.fullName || "tài khoản"}`,
  };
}
