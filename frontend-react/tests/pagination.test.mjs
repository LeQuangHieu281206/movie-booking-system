import test from "node:test";
import assert from "node:assert/strict";
import {
  CINEMA_FIRST_PAGE,
  CINEMA_PAGE_SIZE,
  MOVIE_FIRST_PAGE,
  MOVIE_PAGE_SIZE,
  TICKET_FIRST_PAGE,
  TICKET_PAGE_SIZE,
  nextPageRequest,
} from "../src/lib/pagination.js";

test("Phim: tải 8 phim (2 dòng lưới 4 cột), mỗi lần thêm 8", () => {
  assert.equal(MOVIE_FIRST_PAGE, 8);
  assert.equal(MOVIE_PAGE_SIZE, 8);
  assert.deepEqual(nextPageRequest({ loaded: 8, total: 50, nextSize: MOVIE_PAGE_SIZE }), {
    offset: 8,
    size: 8,
    hasMore: true,
  });
  assert.deepEqual(nextPageRequest({ loaded: 16, total: 50, nextSize: MOVIE_PAGE_SIZE }), {
    offset: 16,
    size: 8,
    hasMore: true,
  });
});

test("Rạp: 6 rạp đầu, mỗi lần thêm 3", () => {
  assert.equal(CINEMA_FIRST_PAGE, 6);
  assert.equal(CINEMA_PAGE_SIZE, 3);
  assert.deepEqual(nextPageRequest({ loaded: 6, total: 50, nextSize: CINEMA_PAGE_SIZE }), {
    offset: 6,
    size: 3,
    hasMore: true,
  });
});

test("Vé: 4 vé đầu, mỗi lần thêm 3 (offset không chia hết cho size)", () => {
  assert.equal(TICKET_FIRST_PAGE, 4);
  assert.equal(TICKET_PAGE_SIZE, 3);
  assert.deepEqual(nextPageRequest({ loaded: 4, total: 12, nextSize: TICKET_PAGE_SIZE }), {
    offset: 4,
    size: 3,
    hasMore: true,
  });
  assert.deepEqual(nextPageRequest({ loaded: 7, total: 12, nextSize: TICKET_PAGE_SIZE }), {
    offset: 7,
    size: 3,
    hasMore: true,
  });
});

test("Lần cuối chỉ xin đúng số còn lại rồi dừng", () => {
  assert.deepEqual(nextPageRequest({ loaded: 10, total: 12, nextSize: 3 }), {
    offset: 10,
    size: 2,
    hasMore: true,
  });
  assert.deepEqual(nextPageRequest({ loaded: 12, total: 12, nextSize: 3 }), {
    offset: 12,
    size: 1,
    hasMore: false,
  });
});

test("Dữ liệu lỗi không tạo request sai", () => {
  assert.deepEqual(nextPageRequest(), { offset: 0, size: 1, hasMore: false });
  assert.deepEqual(nextPageRequest({ loaded: -5, total: 9, nextSize: 0 }), {
    offset: 0,
    size: 1,
    hasMore: true,
  });
});
