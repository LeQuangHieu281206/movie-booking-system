// sweep.js — the app's way into Liquid Glass Sweep (`sweepPage`).
//
// The kit's files (`glass-sweep.js` and the five it brings) are vendored as
// they are, ~300 KB of source nobody needs until a page actually turns. This
// module is the only thing the app imports: the wave's colours, how it is
// called from React, and the lazy load that keeps the kit out of the bundle
// until the first payment lands.
//
// Docs: https://liquidglass.onemorethink.dev/docs/sweep
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

// Bốn màu của sóng, từ đuôi tới đầu: đậm, rực, sáng, nhạt. Đổi bộ ngay tại đây
// là đổi cho mọi lượt; `colors` của từng lần gọi vẫn thắng mặc định này.
const WAVE_COLORS = ["#18c8ff", "#2f6bff", "#5b3dff", "#19e0c4"];

let kit = null;
let loading = null;

/**
 * Nạp bộ Sweep (một lần là đủ). Trả null khi máy không chạy được hiệu ứng
 * (tắt chuyển động, thiếu WebGL2 hoặc View Transitions) — khi đó không cần
 * tải gì về.
 */
export function loadSweep() {
  if (kit) return Promise.resolve(kit);
  loading ||= import("./glass-sweep.js")
    .then((module) => {
      const { SWEEP } = module;
      // Sóng tràn lên từ mép dưới màn hình, đúng kiểu "Sweep from bottom" của bộ
      // Liquid Glass, thay vì mở vòng tròn từ nút vừa bấm.
      SWEEP.from = "bottom";
      SWEEP.colors = WAVE_COLORS;
      const plain =
        matchMedia("(prefers-reduced-motion: reduce)").matches ||
        !document.startViewTransition ||
        typeof WebGL2RenderingContext === "undefined";
      kit = plain ? { plain } : module;
      return kit;
    })
    .catch(() => {
      loading = null;
      return null;
    });
  return loading;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const nextFrame = () =>
  new Promise((resolve) => requestAnimationFrame(() => resolve()));

/**
 * Chuyển trang bằng sóng Sweep, cho một việc đã xong (thanh toán được xác
 * nhận). Sóng mở từ `origin` (nút QR, nút Cập nhật…) và vẽ `change` dưới nó;
 * `change` phải gọi `flushSync` khi cập nhật state.
 *
 * `onSettled` chạy ngay trước khi trang nghiêng: lúc đó đổi nút sang trạng
 * thái đã thanh toán.
 *
 * Trả về promise: `true` khi sóng đã chạy, `false` khi máy không chạy được
 * hoặc bộ Sweep không tải được. Khi đó `change` chưa được gọi và caller tự
 * chuyển trang; `onSettled` vẫn đã chạy để nút không nằm mãi ở trạng thái đang
 * chờ.
 */
export async function sweepAfterPayment({ origin, onSettled, change, colors }) {
  // Chờ một nhịp ngắn: ví và app ngân hàng thường đưa người dùng về trang này
  // ngay sau khi nhận được tiền, nên nếu sóng có chờ sẵn thứ gì khác thì mọi
  // việc cùng xong một lúc. Nhịp này cũng đủ để dấu hiệu đã thanh toán của nút
  // hiện ra trước khi cả trang nghiêng đi.
  const work = wait(320).then(() => {
    onSettled?.();
    return nextFrame();
  });
  const loaded = await loadSweep();
  if (!loaded || loaded.plain) return false;
  const { sweepFrom, sweepPage } = loaded;
  // Điểm neo vẫn là nút vừa bấm (để sóng khớp với nút), nhưng hướng sóng là
  // from: "bottom" — dòng sóng đi lên từ đáy màn hình.
  return sweepPage({
    ...(origin?.isConnected
      ? sweepFrom(origin, "bottom")
      : { at: { x: innerWidth / 2, y: innerHeight }, from: "bottom" }),
    ...(colors ? { colors } : null),
    work,
    change,
  });
}

/**
 * Dựng sẵn ảnh của trang và shader của sóng trước lượt chuyển trang đầu, khi
 * trang đang rảnh: làm ở giữa lượt bấm thì lượt sóng đầu rơi khung hình.
 */
export function useWarmSweep(originRef) {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (settled) return undefined;
    let alive = true;
    // Được đặt khi warmSweep kịp chạy; nếu lượt nạp xong sau khi effect đã bị
    // dọn (Strict Mode chạy effect hai lần), nó được gọi ngay trong .then.
    let stop = null;
    const quiet = () => {
      const release = stop;
      stop = null;
      release?.();
    };
    const idle =
      window.requestIdleCallback ||
      ((fn) => setTimeout(() => fn({ timeRemaining: () => 0 }), 1200));
    const cancel = window.cancelIdleCallback || clearTimeout;
    const handle = idle(async () => {
      const loaded = await loadSweep();
      if (!alive) return;
      if (!loaded || loaded.plain) {
        setSettled(true);
        return;
      }
      const origin = originRef.current;
      stop = loaded.warmSweep(
        origin?.isConnected ? origin : undefined,
        "bottom",
      );
      setSettled(true);
    });
    return () => {
      alive = false;
      cancel(handle);
      quiet();
    };
  }, [originRef, settled]);
}
