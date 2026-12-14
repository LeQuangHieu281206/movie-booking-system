import test from "node:test";
import assert from "node:assert/strict";
import {
  catalogEmptyState,
  catalogResultLabel,
  hasActiveCatalogFilters,
  profileNavigationTarget,
  resolveBookingMovie,
} from "../src/lib/catalog.js";

test("hasActiveCatalogFilters phát hiện đúng từ khóa và thể loại", () => {
  assert.equal(hasActiveCatalogFilters({ query: "", genre: "" }), false);
  assert.equal(hasActiveCatalogFilters({ query: "   ", genre: "" }), false);
  assert.equal(hasActiveCatalogFilters({ query: "Mai", genre: "" }), true);
  assert.equal(hasActiveCatalogFilters({ query: "", genre: 3 }), true);
  assert.equal(hasActiveCatalogFilters({ query: "", genre: "3" }), true);
});

test("catalogEmptyState trả đúng thông báo theo bộ lọc và trạng thái", () => {
  assert.deepEqual(
    catalogEmptyState({ status: "SHOWING", search: "dora", genre: "" }),
    {
      title: "Không tìm thấy phim phù hợp",
      hint: "Thử đổi từ khóa hoặc chọn thể loại khác.",
      canReset: true,
    },
  );
  assert.deepEqual(
    catalogEmptyState({ status: "UPCOMING", search: "", genre: 2 }),
    {
      title: "Không tìm thấy phim phù hợp",
      hint: "Thử đổi từ khóa hoặc chọn thể loại khác.",
      canReset: true,
    },
  );
  assert.deepEqual(
    catalogEmptyState({ status: "UPCOMING", search: "", genre: "" }),
    {
      title: "Hiện chưa có phim sắp chiếu",
      hint: "Phim mới sẽ xuất hiện ở đây ngay khi có lịch khởi chiếu.",
      canReset: false,
    },
  );
  assert.deepEqual(
    catalogEmptyState({ status: "SHOWING", search: "", genre: "" }),
    {
      title: "Hiện chưa có phim đang chiếu",
      hint: "Các suất chiếu mới sẽ được cập nhật sớm.",
      canReset: false,
    },
  );
});

test("catalogResultLabel không hiển thị 0 bộ phim khi đang tải hoặc lỗi", () => {
  assert.equal(catalogResultLabel({ loading: true, total: 0 }), "Đang tìm…");
  assert.equal(
    catalogResultLabel({ loading: false, error: "Mất kết nối", total: 12 }),
    "",
  );
  assert.equal(
    catalogResultLabel({ loading: false, error: "", total: 14 }),
    "14 bộ phim",
  );
});

test("resolveBookingMovie giữ được phim chọn từ trang 2 trở đi và fallback an toàn", () => {
  const page1 = [{ movieId: 1, title: "Phim 1" }];
  const page2Movie = { movieId: 15, title: "Phim trang 2" };
  const staleMovie = { movieId: 9, title: "Phim cũ" };

  assert.equal(
    resolveBookingMovie({
      selectedMovie: page2Movie,
      movies: page1,
      showtime: { showtimeId: 88, movieId: "15" },
    }),
    page2Movie,
  );
  assert.equal(
    resolveBookingMovie({
      selectedMovie: staleMovie,
      movies: page1,
      showtime: { showtimeId: 89, movieId: 1 },
    }),
    page1[0],
  );
  assert.equal(
    resolveBookingMovie({
      selectedMovie: page2Movie,
      movies: page1,
      showtime: null,
    }),
    undefined,
  );
});

test("profileNavigationTarget điều hướng đúng theo vai trò tài khoản", () => {
  assert.deepEqual(profileNavigationTarget(null), {
    route: "auth",
    label: "Đăng nhập hoặc đăng ký",
  });
  assert.deepEqual(
    profileNavigationTarget({ fullName: "Lê Quang Hiếu", role: "ADMIN" }),
    {
      route: "admin",
      label: "Trang quản trị của Lê Quang Hiếu",
    },
  );
  assert.deepEqual(
    profileNavigationTarget({ fullName: "Hoàng Giáp", role: "CUSTOMER" }),
    {
      route: "tickets",
      label: "Vé của Hoàng Giáp",
    },
  );
});
