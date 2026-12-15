import React, { useRef, useState } from "react";
import { useLoad } from "../lib/useLoad.js";
import {
  DEFAULT_PAYMENT_METHOD,
  MAX_SEATS_PER_BOOKING,
  PAYMENT_METHODS,
  date,
  isAdmin,
  isBookable,
  sameId,
  labelOf,
  money,
  time,
} from "../lib/domain.js";
import {
  assertCreatedBooking,
  prepareBooking,
  readInventory,
} from "../booking/flow.js";
import SeatPicker from "../booking/SeatPicker.jsx";
import {
  Button,
  Empty,
  ErrorBox,
  Icon,
  Modal,
  Poster,
} from "../components/UI.jsx";
import { SeatMapSkeleton } from "../components/Skeleton.jsx";
import PaymentPanel from "../components/PaymentPanel.jsx";
import Select from "../components/Select.jsx";

export default function Booking({
  api,
  showtimeId,
  movie: cachedMovie,
  user,
  onLogin,
  onClose,
  onTickets,
}) {
  const result = useLoad(
    (options) => readInventory(api, showtimeId, options),
    [api, showtimeId],
  );
  const [selected, setSelected] = useState([]),
    [step, setStep] = useState(1),
    [method, setMethod] = useState(DEFAULT_PAYMENT_METHOD);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [booking, setBooking] = useState(null),
    [uncertain, setUncertain] = useState(false),
    [agreed, setAgreed] = useState(false);
  const [inventory, setInventory] = useState(null);
  const submitting = useRef(false);
  const { show, seats = [] } = inventory ?? result.data ?? {};
  // Phim từ kết quả tìm kiếm có thể nằm ngoài trang đầu của danh mục.
  const missingMovieId =
    show && !sameId(cachedMovie?.movieId, show.movieId) ? show.movieId : null;
  const details = useLoad(
    (options) =>
      missingMovieId == null ? null : api.movie(missingMovieId, options),
    [api, missingMovieId],
  );
  const movie =
    missingMovieId == null
      ? cachedMovie
      : sameId(details.data?.movieId, missingMovieId)
        ? details.data
        : null;
  const closed = show && !isBookable(show);
  const chosen = selected
    .map((id) => seats.find((seat) => seat.seatId === id))
    .filter(Boolean);
  if (!user)
    return (
      <Modal title="Đăng nhập để đặt vé" onClose={onClose}>
        <Empty title="Bạn chưa đăng nhập">
          Đăng nhập hoặc tạo tài khoản để đặt vé và xem lại vé của mình.
        </Empty>
        <div className="booking-actions">
          <Button primary onClick={onLogin}>
            Đăng nhập / Đăng ký
            <Icon name="arrow" size={16} />
          </Button>
        </div>
      </Modal>
    );
  if (isAdmin(user.role))
    return (
      <Modal title="Không thể đặt vé" onClose={onClose}>
        <Empty title="Tài khoản quản trị không đặt vé">
          Vui lòng đăng xuất và dùng tài khoản khách hàng để đặt vé.
        </Empty>
        <div className="booking-actions">
          <Button primary onClick={onClose}>
            Đóng
          </Button>
        </div>
      </Modal>
    );
  function changeSelection(ids) {
    if (submitting.current) return;
    if (ids.length > MAX_SEATS_PER_BOOKING) {
      setError(
        `Bạn có thể chọn tối đa ${MAX_SEATS_PER_BOOKING} ghế cho mỗi lần đặt.`,
      );
      return;
    }
    setError("");
    setAgreed(false);
    setSelected(ids);
  }

  async function checkSeats(reviewOnly) {
    const prepared = await prepareBooking(api, {
      show,
      seats,
      ids: selected,
      paymentMethod: method,
      reviewOnly,
    });
    setInventory(prepared.inventory);
    setSelected(prepared.ids);
    if (prepared.review) {
      setStep(1);
      setAgreed(false);
      setError(prepared.message);
    }
    return prepared;
  }

  async function handleBooking(action) {
    if (submitting.current || uncertain) return;
    if (action === "submit" && !agreed) return;
    submitting.current = true;
    setBusy(true);
    setError("");
    let posted = false;
    try {
      const prepared = await checkSeats(action !== "submit");
      if (prepared.review || action === "refresh") return;
      if (action === "continue") {
        setAgreed(false);
        setStep(2);
        return;
      }
      if (!prepared.payload) return;
      posted = true;
      const saved = assertCreatedBooking(
        await api.createBooking(prepared.payload),
        { ...prepared.payload, userId: user.userId },
      );
      setBooking(saved);
      // Vé tiền mặt không có bước QR: về ngay Vé của tôi, vé ở trạng thái
      // Chờ thanh toán cho tới khi quản trị viên xác nhận đã thu tiền.
      if (saved.paymentMethod === "CASH") {
        onTickets();
        return;
      }
      setStep(3);
    } catch (error) {
      if (posted && (!error.status || error.status >= 500)) {
        setUncertain(true);
        setError(
          "Chưa xác định được đơn đã được tạo hay chưa. Vui lòng mở mục Vé của tôi để kiểm tra trước khi đặt lại.",
        );
      } else {
        setError(error.message);
        if (posted) {
          setStep(1);
          setAgreed(false);
          // Khách khác có thể đặt sau lần kiểm tra cuối. Chỉ đọc lại,
          // không tự gửi đơn mới cho các ghế còn trống.
          if (error.status === 409) {
            try {
              await checkSeats(true);
            } catch {
              setError(
                "Không thể cập nhật sơ đồ sau khi đặt vé bị từ chối. Hãy tải lại ghế.",
              );
            }
          }
        }
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  return (
    <Modal
      wide
      title={booking ? "Thông tin vé của bạn" : "Đặt vé xem phim"}
      onClose={onClose}
      busy={busy}
    >
      <ol className="booking-steps">
        {["Chọn ghế", "Xác nhận", "Vé & thanh toán"].map((title, index) => (
          <li key={title} className={step >= index + 1 ? "active" : ""}>
            <span>{index + 1}</span>
            {title}
          </li>
        ))}
      </ol>
      {result.loading ? (
        <SeatMapSkeleton />
      ) : result.error ? (
        <ErrorBox message={result.error} onRetry={result.reload} />
      ) : (
        <div className="booking-layout fade-in">
          <div className="booking-main">
            <div className="step-in" key={booking ? "ticket" : step}>
              {step === 1 &&
                (closed ? (
                  <Empty title="Suất chiếu đã đóng bán vé">
                    Vui lòng chọn suất chiếu khác.
                  </Empty>
                ) : (
                  <SeatPicker
                    seats={seats}
                    selected={selected}
                    busy={busy}
                    onChange={changeSelection}
                    onReload={() => handleBooking("refresh")}
                  />
                ))}
              {step === 2 && (
                <>
                  <h3>Thông tin khách hàng</h3>
                  <div className="customer-card">
                    <span className="round-icon">
                      <Icon name="user" />
                    </span>
                    <div>
                      <strong>{user.fullName}</strong>
                      <p>{user.email}</p>
                      <small>
                        Mã khách hàng: <b>#{user.userId}</b>
                      </small>
                    </div>
                  </div>
                  <div className="payment-method">
                    <span>Phương thức thanh toán</span>
                    <Select
                      label="Phương thức thanh toán"
                      value={method}
                      disabled={busy}
                      onChange={(value) => {
                        setMethod(value);
                        setAgreed(false);
                      }}
                      options={PAYMENT_METHODS.map((value) => ({
                        value,
                        label: labelOf(value),
                      }))}
                    />
                  </div>
                  {method === "CASH" && (
                    <p className="hint">
                      Vé tiền mặt được giữ ở trạng thái Chờ thanh toán. Bạn trả
                      tiền tại quầy, nhân viên rạp xác nhận để vé chuyển sang Đã
                      thanh toán.
                    </p>
                  )}
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={agreed}
                      disabled={busy}
                      onChange={(event) => setAgreed(event.target.checked)}
                    />
                    Tôi đã kiểm tra phim, rạp, suất chiếu, ghế và tổng tiền.
                  </label>
                </>
              )}
              {booking && (
                <>
                  <div className="ticket-confirmation">
                    <span className="round-icon">
                      <Icon name="ticket" size={28} />
                    </span>
                    <p>MÃ ĐẶT VÉ</p>
                    <h2>{booking.bookingCode}</h2>
                    <p>
                      Khách hàng #{booking.userId} · Booking #
                      {booking.bookingId}
                    </p>
                  </div>
                  <PaymentPanel
                    api={api}
                    booking={booking}
                    onUpdate={setBooking}
                    onBusy={setBusy}
                    onTickets={onTickets}
                  />
                </>
              )}
              {error && !(closed && step === 1) && <ErrorBox message={error} />}
              <div className="booking-actions">
                {step === 1 &&
                  (closed ? (
                    <Button primary onClick={onClose}>
                      Chọn suất khác
                    </Button>
                  ) : (
                    <>
                      <div className="seat-selection" aria-live="polite">
                        <span>
                          {chosen.length}/{MAX_SEATS_PER_BOOKING} ghế
                        </span>
                        {chosen.map((seat) => (
                          <button
                            type="button"
                            key={seat.seatId}
                            aria-label={`Bỏ ghế ${seat.label}`}
                            disabled={busy}
                            onClick={() =>
                              changeSelection(
                                selected.filter((id) => id !== seat.seatId),
                              )
                            }
                          >
                            {seat.label}
                            <Icon name="close" size={14} />
                          </button>
                        ))}
                      </div>
                      <Button
                        primary
                        disabled={busy || !chosen.length || !movie}
                        onClick={() => handleBooking("continue")}
                      >
                        {busy ? "Đang kiểm tra…" : "Tiếp tục"}
                        {!busy && chosen.length > 0 && (
                          <span className="seat-mobile-total">
                            · {money(Number(show.basePrice) * chosen.length)}
                          </span>
                        )}
                        <Icon name="arrow" size={16} />
                      </Button>
                    </>
                  ))}
                {step === 2 && (
                  <>
                    <Button
                      disabled={busy || uncertain}
                      onClick={() => {
                        setAgreed(false);
                        setError("");
                        setStep(1);
                      }}
                    >
                      Quay lại chọn ghế
                    </Button>
                    <Button
                      primary
                      disabled={!movie || !agreed || busy || uncertain}
                      onClick={() => handleBooking("submit")}
                    >
                      {busy
                        ? "Đang xác nhận…"
                        : method === "CASH"
                          ? "Đặt vé và trả tiền tại quầy"
                          : "Xác nhận đặt vé"}
                    </Button>
                  </>
                )}
                {(booking || uncertain) && (
                  <Button disabled={busy} onClick={onTickets}>
                    Xem Vé của tôi
                    <Icon name="arrow" size={16} />
                  </Button>
                )}
              </div>
            </div>
          </div>
          <aside className="booking-summary">
            {!movie &&
              (details.loading ? (
                <p role="status">Đang tải thông tin phim…</p>
              ) : (
                <ErrorBox
                  message="Chưa tải được thông tin phim."
                  onRetry={details.reload}
                />
              ))}
            {movie && (
              <div className="summary-movie">
                <Poster movie={movie} />
                <div>
                  <h3>{movie.title}</h3>
                  <p>
                    {movie.ageRestriction} · {movie.durationMinutes} phút
                  </p>
                </div>
              </div>
            )}
            <dl>
              <dt>Rạp chiếu</dt>
              <dd>{show.cinemaName}</dd>
              <dt>Phòng chiếu</dt>
              <dd>
                {show.roomName} · {show.roomType}
              </dd>
              <dt>Suất chiếu</dt>
              <dd>
                {time(show.startTime)} · {date(show.startTime)}
              </dd>
              <dt>Ghế của bạn</dt>
              <dd>
                {chosen.length
                  ? chosen.map((seat) => seat.label).join(", ")
                  : "Chưa chọn ghế"}
              </dd>
              <dt>Giá vé / ghế</dt>
              <dd>{money(show.basePrice)}</dd>
            </dl>
            <div className="summary-total">
              <span>Tổng cộng</span>
              <strong>
                {money(
                  booking?.totalAmount ??
                    Number(show.basePrice) * selected.length,
                )}
              </strong>
            </div>
            <p className="hint">{selected.length} vé</p>
          </aside>
        </div>
      )}
    </Modal>
  );
}
