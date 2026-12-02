import { useEffect, useState } from "react";

/** Giữ giá trị cũ trong `delay` ms để gõ tìm kiếm không gọi API mỗi phím. */
export function useDebounced(value, delay = 300) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    if (value === settled) return undefined;
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay, settled]);
  return settled;
}
