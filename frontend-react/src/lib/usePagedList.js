import { useCallback, useEffect, useRef, useState } from "react";
import { nextPageRequest } from "./pagination.js";

const EMPTY = { items: [], total: 0, hasMore: false, loading: true, error: "" };

/**
 * Danh sách tải từng đoạn: lần đầu gọi API cho `firstSize` mục, mỗi lần
 * `loadMore` gọi API tiếp cho `nextSize` mục. Không tải sẵn cả danh sách.
 *
 * `loader({ offset, size, signal })` phải trả `{ items, total, hasMore }`
 * (xem `paged()` trong services/api.js).
 */
export function usePagedList(loader, dependencies, options = {}) {
  const { firstSize = 8, nextSize = firstSize } = options;
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const [state, setState] = useState(EMPTY);
  const [revision, setRevision] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const stateRef = useRef(EMPTY);
  stateRef.current = state;
  // Mỗi lần đổi bộ lọc hoặc tải lại sẽ tăng runId: phản hồi cũ bị bỏ qua.
  const runRef = useRef(0);
  const busyRef = useRef(false);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    runRef.current += 1;
    const runId = runRef.current;
    busyRef.current = false;
    setState(EMPTY);
    setLoadingMore(false);
    setMoreError("");
    Promise.resolve()
      .then(() =>
        loaderRef.current({ offset: 0, size: firstSize, signal: controller.signal }),
      )
      .then((page) => {
        if (!active || runId !== runRef.current) return;
        setState({
          items: page.items,
          total: page.total,
          hasMore: page.hasMore,
          loading: false,
          error: "",
        });
      })
      .catch((error) => {
        if (!active || error.name === "AbortError") return;
        setState({
          items: [],
          total: 0,
          hasMore: false,
          loading: false,
          error: error.message,
        });
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [...dependencies, revision, firstSize]);

  const loadMore = useCallback(() => {
    if (busyRef.current) return;
    const runId = runRef.current;
    const { items, total, hasMore } = stateRef.current;
    if (!hasMore) return;
    const request = nextPageRequest({ loaded: items.length, total, nextSize });
    busyRef.current = true;
    setLoadingMore(true);
    setMoreError("");
    Promise.resolve()
      .then(() => loaderRef.current(request))
      .then((page) => {
        if (runId !== runRef.current) return;
        setState((current) => ({
          ...current,
          // Đoạn mới nối sau phần đang có (server đã cắt đúng vị trí).
          items: [...current.items, ...page.items],
          total: page.total,
          hasMore: page.hasMore,
        }));
      })
      .catch((error) => {
        if (runId === runRef.current && error.name !== "AbortError")
          setMoreError(error.message);
      })
      .finally(() => {
        if (runId !== runRef.current) return;
        busyRef.current = false;
        setLoadingMore(false);
      });
  }, [nextSize]);

  return {
    ...state,
    loadingMore,
    moreError,
    loadMore,
    reload: () => setRevision((value) => value + 1),
  };
}
