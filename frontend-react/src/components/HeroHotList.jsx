import React from "react";
import { labelOf } from "../lib/domain.js";

// Phần đầu trang chủ: danh sách phim hot do quản trị viên chọn và xếp hạng.
// Bấm một phim để đổi banner ngay bên dưới; phim đang hiển thị được đánh dấu rõ.
// Không có tiêu đề hiển thị: tên nhóm chỉ còn ở aria-label cho trình đọc màn hình.
export default function HeroHotList({ movies, activeId, onPick }) {
  return (
    <div className="container hot-strip">
      <ol aria-label="Phim hot">
        {movies.map((movie, index) => {
          const active = movie.movieId === activeId;
          return (
            <li key={movie.movieId}>
              <button
                type="button"
                className={active ? "active" : ""}
                aria-pressed={active}
                onClick={() => onPick(movie.movieId)}
              >
                <span className="hot-rank" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="hot-title">{movie.title}</span>
                <span className={`hot-status ${movie.status?.toLowerCase()}`}>
                  {labelOf(movie.status)}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
