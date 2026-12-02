// Kích thước từng lần tải: lần đầu hiện một lượng, mỗi lần "Xem thêm" tải thêm
// một lượng. Server cắt danh sách theo offset nên client chỉ nhận đúng phần hiện.
export const MOVIE_FIRST_PAGE = 8; // 2 dòng đầu của lưới 4 cột
export const MOVIE_PAGE_SIZE = 8; // +2 dòng mỗi lần
export const CINEMA_FIRST_PAGE = 6;
export const CINEMA_PAGE_SIZE = 3;
export const TICKET_FIRST_PAGE = 4;
export const TICKET_PAGE_SIZE = 3;

/**
 * Tham số cho lần tải tiếp theo: bắt đầu ngay sau phần đã có, giữ tối đa
 * `nextSize` mục và không vượt quá tổng số mục.
 */
export function nextPageRequest({ loaded = 0, total = 0, nextSize = 3 } = {}) {
  const offset = Math.max(Number(loaded) || 0, 0);
  const remaining = Math.max((Number(total) || 0) - offset, 0);
  const want = Math.max(Number(nextSize) || 0, 1);
  return { offset, size: Math.max(Math.min(want, remaining), 1), hasMore: remaining > 0 };
}
