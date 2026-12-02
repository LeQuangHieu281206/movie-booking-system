import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Gợi ý phim đang chiếu cho ô chọn phim: mỗi lần gõ gọi API tìm theo tên
 * (tối đa `size` phim) nên không phải tải sẵn toàn bộ danh sách phim.
 */
export function useMovieSearch(api, { size = 8, enabled = true } = {}) {
  const [options, setOptions] = useState([]);
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);
  const controller = useRef(null);

  const search = useCallback(
    (query = "") => {
      clearTimeout(timer.current);
      controller.current?.abort();
      if (!enabled) return;
      const request = new AbortController();
      controller.current = request;
      setLoading(true);
      timer.current = setTimeout(() => {
        api
          .moviesPage(
            { status: "SHOWING", title: String(query).trim(), offset: 0, size },
            { signal: request.signal },
          )
          .then((page) => {
            if (request.signal.aborted) return;
            setOptions(
              page.items.map((movie) => ({
                id: movie.movieId,
                label: movie.title,
              })),
            );
          })
          .catch((error) => {
            if (!request.signal.aborted && error.name !== "AbortError")
              setOptions([]);
          })
          .finally(() => {
            if (!request.signal.aborted) setLoading(false);
          });
      }, 250);
    },
    [api, size, enabled],
  );

  // Chỉ hỏi server khi người dùng mở ô chọn hoặc gõ tìm, không tải sẵn.
  useEffect(
    () => () => {
      clearTimeout(timer.current);
      controller.current?.abort();
    },
    [],
  );

  return { options, loading, search };
}
