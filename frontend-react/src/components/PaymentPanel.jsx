import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button, ErrorBox, Icon } from "./UI.jsx";
import { statusText, money, labelOf } from "../lib/domain.js";
import {
  sweepAfterPayment,
  useWarmSweep,
} from "../lib/liquid-glass/sweep.js";

// Không hard-code tài khoản nhận tiền ở đây: ngân hàng/số tài khoản lấy từ qrUrl
// (server dựng từ SEPAY_*), còn tên chủ tài khoản chỉ có trong response
// /createPayment. Để trống thì hàng đó được ẩn thay vì hiện tên của người khác.
// Đếm lùi trên thanh trạng thái sau khi webhook báo PAID, để vé kịp đổi sang
// Đã thanh toán trước khi trang chuyển sang Vé của tôi.
const PAID_PAUSE = 1400;

function parseQrParams(qrUrl, bookingId) {
  const fallback = {
    bankName: "",
    accountNumber: "",
    accountName: "",
    referenceCode: `DH${bookingId}`,
  };
  if (!qrUrl) return fallback;
  try {
    const url = new URL(qrUrl);
    return {
      bankName: url.searchParams.get("bank") || fallback.bankName,
      accountNumber: url.searchParams.get("acc") || fallback.accountNumber,
      // qrUrl không mang tên chủ tài khoản; giữ giá trị đã biết từ response.
      accountName: "",
      referenceCode: url.searchParams.get("des") || fallback.referenceCode,
    };
  } catch {
    return fallback;
  }
}

// SePay: tạo QR chuyển khoản, hiển thị chi tiết chuyển khoản + sao chép nhanh + lịch sử giao dịch.
// Khi webhook báo đã nhận tiền: báo vé đã thanh toán, sóng Sweep mở từ nút QR
// và trang chuyển sang Vé của tôi (`onTickets`).
export default function PaymentPanel({
  api,
  booking,
  onUpdate,
  onBusy = () => {},
  onTickets,
}) {
  const [qr, setQr] = useState("");
  // Trạng thái mã QR tự tạo sau khi vé được xác nhận: idle → loading → ready,
  // hoặc failed để người dùng bấm Thử lại.
  const [qrState, setQrState] = useState("idle");
  const [meta, setMeta] = useState(() => parseQrParams("", booking.bookingId));
  const [history, setHistory] = useState([]);
  const [copiedField, setCopiedField] = useState("");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [confirmCancel, setConfirmCancel] = useState(false);
  const lock = useRef(false);
  const update = useRef(onUpdate);
  update.current = onUpdate;
  const qrImage = useRef(null);
  const refreshButton = useRef(null);
  const // Vé đã chuyển sang PAID: đếm lùi rồi rời trang.
    landed = useRef(false),
    [handoff, setHandoff] = useState(null),
    [countdown, setCountdown] = useState(0);

  function markPaid(latest) {
    setQr("");
    setNotice(
      "Đã nhận thanh toán. Vé của bạn đã sẵn sàng trong mục Vé của tôi.",
    );
    update.current(latest);
  }

  // Vé đã PAID thì QR không còn nghĩa, và lượt chuyển trang cũng không được
  // mở lại (mở panel khác, React Strict Mode remount giữa lượt…).
  useEffect(() => {
    if (booking.status === "PAID") landed.current = true;
  }, [booking.status]);

  // Nạp sẵn bộ Sweep và ảnh của trang lúc rảnh, để lượt bấm đầu tiên không
  // phải chờ tải mã rồi vẽ lại ở giữa lượt.
  useWarmSweep(qrImage);

  // Sóng mở từ chính hình QR, không phải từ cả panel: một lượt Sweep chiếm
  // trọn màn hình, và những gì nó giữ lại cho tới khi xong chỉ nên là thứ
  // người dùng vừa bấm.
  useEffect(() => {
    if (!handoff) return;
    let alive = true;
    const origin =
      (qrImage.current?.isConnected && qrImage.current) ||
      (refreshButton.current?.isConnected && refreshButton.current);
    // `change` chạy bên trong view transition, nên phải cập nhật state đồng bộ.
    const change = () => flushSync(() => onTickets?.());
    sweepAfterPayment({
      origin,
      onSettled: () => {
        setCountdown(0);
        markPaid(handoff);
      },
      change,
    }).then((played) => {
      // Máy không chạy được hiệu ứng (tắt chuyển động, không có WebGL2 hay View
      // Transitions) hoặc bộ Sweep không tải được: vé đã PAID rồi thì chuyển
      // trang ngay như bình thường.
      if (!played && alive) change();
    });
    return () => {
      alive = false;
    };
  }, [handoff]);

  // Đếm lùi trên thanh trạng thái trong lúc chờ lượt chuyển trang.
  useEffect(() => {
    if (!handoff) return;
    const timer = setInterval(
      () => setCountdown((step) => Math.max(0, step - 1)),
      1000,
    );
    return () => clearInterval(timer);
  }, [handoff]);


  async function loadPaymentHistory(bookingId) {
    if (typeof api.payments !== "function") return [];
    try {
      const items = await api.payments(bookingId);
      if (Array.isArray(items)) {
        setHistory(items);
        const pendingItem = items.find(
          (item) => item.status === "PENDING" && item.qrUrl,
        );
        if (pendingItem && !qr) {
          setQr(pendingItem.qrUrl);
          const parsed = parseQrParams(pendingItem.qrUrl, bookingId);
          setMeta((prev) => ({
            bankName: parsed.bankName || prev.bankName,
            accountNumber: parsed.accountNumber || prev.accountNumber,
            // Lịch sử giao dịch không có tên chủ tài khoản: giữ tên lấy từ
            // /createPayment, không ghi đè bằng giá trị mặc định.
            accountName: prev.accountName || parsed.accountName,
            referenceCode: pendingItem.referenceCode || prev.referenceCode,
          }));
        }
        return items;
      }
    } catch {
      /* Bỏ qua nếu dịch vụ lịch sử chưa phản hồi */
    }
    return [];
  }

  // Tạo mã QR của vé đang chờ chuyển khoản, trả về mã vừa tạo; "" khi đơn đã
  // đổi trạng thái trong lúc chờ.
  async function requestQr() {
    const latest = await api.booking(booking.bookingId);
    update.current(latest);
    if (latest.status !== "PENDING") return "";
    const payment = await api.createPayment(latest.bookingId);
    const parsed = parseQrParams(payment.qrUrl, latest.bookingId);
    setQr(payment.qrUrl);
    setMeta({
      bankName: payment.bankName || parsed.bankName,
      accountNumber: payment.accountNumber || parsed.accountNumber,
      accountName: payment.accountName || parsed.accountName,
      referenceCode: payment.referenceCode || parsed.referenceCode,
    });
    await loadPaymentHistory(latest.bookingId);
    return payment.qrUrl;
  }

  useEffect(() => {
    setMeta(parseQrParams(qr, booking.bookingId));
    loadPaymentHistory(booking.bookingId);
  }, [booking.bookingId]);

  // Vé đã xác nhận thì mã QR tự hiện: không bấm thêm nút nào. Ưu tiên mã còn
  // chờ trong lịch sử giao dịch (vừa tải ở trên) để không tạo thêm mã trùng.
  useEffect(() => {
    if (
      booking.paymentMethod === "CASH" ||
      booking.status !== "PENDING" ||
      qr ||
      qrState !== "idle"
    )
      return;
    let active = true;
    setQrState("loading");
    loadPaymentHistory(booking.bookingId)
      .then((items) => {
        if (!active) return;
        const pending = items.find(
          (item) => item.status === "PENDING" && item.qrUrl,
        );
        return pending?.qrUrl || requestQr();
      })
      .then((url) => {
        if (active) setQrState(url ? "ready" : "idle");
      })
      .catch((error) => {
        if (!active || landed.current) return;
        setQrState("failed");
        // Lỗi hiện ngay chỗ khung QR thay vì thêm một hộp lỗi nữa ở cuối.
        setError(error.message || "Chưa tạo được mã QR thanh toán.");
      });
    return () => {
      active = false;
    };
  }, [booking.status, booking.paymentMethod, booking.bookingId]);

  async function copyValue(key, value) {
    try {
      await navigator.clipboard?.writeText(String(value));
      setCopiedField(key);
      setTimeout(() => {
        setCopiedField((curr) => (curr === key ? "" : curr));
      }, 1800);
    } catch {
      /* Clipboard không khả dụng */
    }
  }

  async function run(action) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    onBusy(true);
    setError("");
    setNotice("");
    try {
      await action();
    } catch (error) {
      setError(error.message);
    } finally {
      lock.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  // "Làm mới mã QR": tạo mã mới rồi tải lại lịch sử giao dịch của vé.
  function createQr() {
    return run(async () => {
      await requestQr();
      setQrState("ready");
    });
  }

  // "Thử lại" sau khi tự tạo mã thất bại.
  function retryQr() {
    return run(async () => {
      setQrState("loading");
      await requestQr();
      setQrState("ready");
    });
  }

  function settle(latest) {
    if (!latest || latest.status !== "PAID" || landed.current) return;
    landed.current = true;
    // Bỏ QR lại trên màn hình một nhịp để vé hiện "Đã thanh toán" trước khi
    // rời trang.
    setHandoff(latest);
    setCountdown(Math.ceil(PAID_PAUSE / 1000));
  }

  function refresh() {
    return run(async () => {
      const [latest] = await Promise.all([
        api.booking(booking.bookingId),
        loadPaymentHistory(booking.bookingId),
      ]);
      if (latest.status === "PAID") return settle(latest);
      update.current(latest);
      if (latest.status === "PENDING")
        setNotice(
          "Booking vẫn đang chờ. Nếu vừa chuyển khoản, chờ webhook SePay vài giây rồi cập nhật lại.",
        );
    });
  }

  function cancel() {
    return run(async () => {
      const latest = await api.booking(booking.bookingId);
      if (latest.status !== "PENDING") {
        update.current(latest);
        return;
      }
      update.current(await api.cancel(booking.bookingId));
      setConfirmCancel(false);
    });
  }

  // Tự hỏi trạng thái tối đa 3 phút sau khi hiện QR, chờ webhook chuyển khoản.
  // Webhook về là vé đã PAID ở lần hỏi kế tiếp, nên hiệu ứng và lượt chuyển
  // sang Vé của tôi chạy ngay ở đó, không đợi người dùng bấm Cập nhật.
  useEffect(() => {
    if (!qr || booking.status !== "PENDING" || handoff) return;
    let alive = true,
      misses = 0;
    const timer = setInterval(async () => {
      if (++misses > 36) {
        clearInterval(timer);
        if (alive)
          setNotice(
            "Chưa nhận được xác nhận thanh toán. Hãy chuyển khoản đúng nội dung trong mã QR rồi bấm Cập nhật trạng thái.",
          );
        return;
      }
      try {
        const latest = await api.booking(booking.bookingId);
        if (!alive || handoff || landed.current) return;
        if (latest.status === "PAID") {
          clearInterval(timer);
          settle(latest);
          return;
        }
        update.current(latest);
        await loadPaymentHistory(booking.bookingId);
      } catch {
        /* Bỏ qua lần hỏi lỗi, lần sau thử lại. */
      }
    }, 5000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [qr, booking.status, api, booking.bookingId, handoff]);

  const latestFailed = history.find(
    (item) => item.status === "FAILED" && item.failureReason,
  );

  return (
    <section className="payment-panel">
      <div className="subheading">
        <h3>Trạng thái vé</h3>
        <span className={`ticket-badge ${booking.status.toLowerCase()}`}>
          {statusText(booking.status)}
        </span>
      </div>
      <p className="hint">
        Phương thức thanh toán: {labelOf(booking.paymentMethod)}
      </p>
      {booking.status === "PAID" ? (
        <div className="success-note">
          <Icon name="check" />
          Booking đã xác nhận thanh toán.
        </div>
      ) : handoff ? (
        <div className="sepay-paid" role="status" aria-live="polite">
          <span className="sepay-paid-mark">
            <Icon name="check" size={26} />
          </span>
          <strong>Đã nhận thanh toán</strong>
          <p>
            {money(handoff.totalAmount)} · mã {handoff.bookingCode}
          </p>
          <span className="sepay-live-pill done">
            <span className="spinner" />
            Đang mở Vé của tôi{countdown > 0 ? ` · ${countdown}s` : "…"}
          </span>
        </div>
      ) : booking.status === "PENDING" ? (
        booking.paymentMethod === "CASH" ? (
          <>
            <p>
              Số tiền cần trả: <strong>{money(booking.totalAmount)}</strong> ·
              thanh toán tiền mặt tại quầy.
            </p>
            <div className="notice">
              Vé đang ở trạng thái Chờ thanh toán. Sau khi bạn trả tiền mặt tại
              quầy, nhân viên rạp xác nhận và vé chuyển sang Đã thanh toán.
            </div>
          </>
        ) : (
          <>
            <p>
              Số tiền cần chuyển: <strong>{money(booking.totalAmount)}</strong> ·
              thanh toán tự động qua SePay (VietQR 24/7).
            </p>
            {latestFailed && (
              <ErrorBox
                message={`Giao dịch gần nhất chưa hợp lệ: ${latestFailed.failureReason}`}
              />
            )}
            {qr ? (
              <div className="sepay-checkout-grid">
                <div className="qr-box">
                  <img
                    ref={qrImage}
                    src={qr}
                    alt="Mã QR chuyển khoản SePay"
                  />
                  <span className="sepay-live-pill">
                    <span className="spinner" />
                    Đang chờ xác nhận tự động từ SePay…
                  </span>
                </div>
                <div className="sepay-transfer-card">
                  <div className="sepay-transfer-head">
                    <span className="eyebrow">THÔNG TIN CHUYỂN KHOẢN</span>
                    <p className="hint">
                      Quét mã QR hoặc chuyển khoản thủ công chính xác theo thông
                      tin dưới đây:
                    </p>
                  </div>
                  <div className="sepay-transfer-rows">
                    <div className="sepay-row">
                      <span>Ngân hàng</span>
                      <strong>{meta.bankName}</strong>
                    </div>
                    {meta.accountName && (
                      <div className="sepay-row">
                        <span>Chủ tài khoản</span>
                        <strong>{meta.accountName}</strong>
                      </div>
                    )}
                    <div className="sepay-row">
                      <span>Số tài khoản</span>
                      <div className="sepay-copy-group">
                        <strong>{meta.accountNumber}</strong>
                        <button
                          type="button"
                          className="sepay-copy-btn"
                          onClick={() => copyValue("acc", meta.accountNumber)}
                        >
                          {copiedField === "acc" ? "Đã chép" : "Sao chép"}
                        </button>
                      </div>
                    </div>
                    <div className="sepay-row">
                      <span>Số tiền</span>
                      <div className="sepay-copy-group">
                        <strong className="sepay-highlight">
                          {money(booking.totalAmount)}
                        </strong>
                        <button
                          type="button"
                          className="sepay-copy-btn"
                          onClick={() => copyValue("amount", booking.totalAmount)}
                        >
                          {copiedField === "amount" ? "Đã chép" : "Sao chép"}
                        </button>
                      </div>
                    </div>
                    <div className="sepay-row">
                      <span>Nội dung CK (bắt buộc)</span>
                      <div className="sepay-copy-group">
                        <strong className="sepay-code">
                          {meta.referenceCode}
                        </strong>
                        <button
                          type="button"
                          className="sepay-copy-btn"
                          onClick={() => copyValue("des", meta.referenceCode)}
                        >
                          {copiedField === "des" ? "Đã chép" : "Sao chép"}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              // Vé vừa được xác nhận: mã QR do hệ thống tạo, không bấm nút.
              <div
                className={`sepay-auto ${qrState === "failed" ? "failed" : ""}`}
                role="status"
                aria-live="polite"
              >
                {qrState === "failed" ? (
                  <>
                    <span>Chưa tạo được mã QR thanh toán. Kiểm tra kết nối rồi thử lại.</span>
                    <Button className="small" disabled={busy} onClick={retryQr}>
                      <Icon name="refresh" size={15} />
                      {busy ? "Đang tạo mã…" : "Thử lại"}
                    </Button>
                  </>
                ) : (
                  <>
                    <span className="spinner" />
                    <span>Đang tạo mã QR thanh toán…</span>
                  </>
                )}
              </div>
            )}
          </>
        )
      ) : (
        <p>
          Vé {booking.status === "CANCELLED" ? "đã hủy" : "đã hết hạn"}. Bạn có
          thể chọn suất chiếu và đặt vé mới.
        </p>
      )}
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {error && <ErrorBox message={error} />}
      <div className="button-row payment-secondary">
        <Button
          ref={refreshButton}
          className="small"
          disabled={busy}
          onClick={refresh}
        >
          <Icon name="refresh" size={15} />
          Cập nhật trạng thái
        </Button>
        {booking.status === "PENDING" && qr && !handoff && (
          <Button className="small" disabled={busy} onClick={createQr}>
            Tạo lại mã QR
          </Button>
        )}
        {booking.status === "PENDING" && !handoff && !confirmCancel && (
          <Button
            disabled={busy}
            className="small danger"
            onClick={() => setConfirmCancel(true)}
          >
            Hủy vé đang chờ
          </Button>
        )}
      </div>
      {confirmCancel && (
        <div className="notice">
          <p>Hủy vé này và trả ghế về sơ đồ?</p>
          <div className="button-row">
            <Button disabled={busy} className="small danger" onClick={cancel}>
              Xác nhận hủy vé
            </Button>
            <Button
              disabled={busy}
              className="small"
              onClick={() => setConfirmCancel(false)}
            >
              Giữ vé
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
