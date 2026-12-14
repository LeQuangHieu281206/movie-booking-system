import { useEffect, useRef, useState } from "react";
import { Button, Empty, Icon } from "../components/UI.jsx";
import { labelOf, MAX_SEATS_PER_BOOKING } from "../lib/domain.js";
import { seatRows, suggestSeats } from "./seatSelection.js";
import "./seat-picker.css";

const isHeld = (seat) => seat.status === "HOLDING" || seat.status === "HELD";

function seatDescription(seat) {
  const status =
    seat.status === "AVAILABLE"
      ? "Còn trống"
      : isHeld(seat)
        ? "Đang giữ"
        : "Đã đặt";
  return `Ghế ${seat.label}, ${labelOf(seat.seatType || "NORMAL")}, ${status}`;
}

function AdjacentSeats({ rows, selected, onChange, busy }) {
  const [count, setCount] = useState(2);
  const group = suggestSeats(rows, count);
  const applied =
    selected.length === count &&
    group.length === count &&
    group.every((seat) => selected.includes(seat.seatId));
  const range = group.length
    ? count === 1
      ? group[0].label
      : `${group[0].label}–${group.at(-1).label}`
    : "";
  return (
    <div className="seat-suggestion">
      <span>
        <Icon name="seat" size={18} />
        Ghế liền nhau
      </span>
      <div className="seat-quantity" role="group" aria-label="Số ghế cần tìm">
        <button
          type="button"
          aria-label="Giảm số ghế"
          disabled={busy || count === 1}
          onClick={() => setCount(count - 1)}
        >
          −
        </button>
        <output aria-label="Số ghế">{count}</output>
        <button
          type="button"
          aria-label="Tăng số ghế"
          disabled={busy || count === MAX_SEATS_PER_BOOKING}
          onClick={() => setCount(count + 1)}
        >
          +
        </button>
      </div>
      <div className="seat-proposal" aria-live="polite">
        {group.length ? (
          <Button
            className="small"
            disabled={busy || applied}
            onClick={() => onChange(group)}
          >
            {applied ? "Đã chọn" : selected.length ? "Đổi sang" : "Chọn"}{" "}
            {range}
          </Button>
        ) : (
          <span>Không còn {count} ghế liền nhau</span>
        )}
      </div>
    </div>
  );
}

export default function SeatPicker({
  seats,
  selected,
  busy,
  onChange,
  onReload,
}) {
  const map = useRef(null);
  const [scrollable, setScrollable] = useState(false);
  const rows = seatRows(seats);
  const available = seats.filter((seat) => seat.status === "AVAILABLE").length;
  const held = seats.filter(isHeld).length;

  useEffect(() => {
    const viewport = map.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => {
      setScrollable(viewport.scrollWidth > viewport.clientWidth);
    });
    observer.observe(viewport);
    observer.observe(viewport.firstElementChild);
    return () => observer.disconnect();
  }, [seats]);

  function applyGroup(group) {
    onChange(group.map((seat) => seat.seatId));
    // Trên điện thoại, dãy gợi ý có thể nằm ngoài phần sơ đồ đang nhìn thấy.
    const middle = group[Math.floor(group.length / 2)];
    map.current
      .querySelector(`[data-seat-id="${middle.seatId}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }

  return (
    <div className="seat-picker" aria-busy={busy}>
      <div className="subheading">
        <h3>Chọn vị trí yêu thích</h3>
        <Button className="small" onClick={onReload} disabled={busy}>
          <Icon name="refresh" size={14} />
          Tải lại ghế
        </Button>
      </div>
      {!seats.length ? (
        <Empty title="Suất chiếu chưa có ghế">
          Suất chiếu này chưa có sơ đồ ghế. Vui lòng chọn suất khác.
        </Empty>
      ) : (
        <>
          {available > 0 ? (
            <AdjacentSeats
              rows={rows}
              selected={selected}
              onChange={applyGroup}
              busy={busy}
            />
          ) : (
            <p className="notice" role="status">
              Suất chiếu này đã hết ghế trống.
            </p>
          )}
          <div className="seat-map-scroll" ref={map}>
            <div className="seat-map">
              <div className="screen">
                <span>MÀN HÌNH</span>
              </div>
              {rows.map((row) => (
                <div className="seat-row" key={row[0].seatRow}>
                  <span className="row-label">{row[0].seatRow}</span>
                  <div className="seat-row-inner">
                    {row.map((seat) => {
                      const chosen = selected.includes(seat.seatId);
                      const description = seatDescription(seat);
                      return (
                        <button
                          type="button"
                          key={seat.seatId}
                          data-seat-id={seat.seatId}
                          disabled={seat.status !== "AVAILABLE"}
                          aria-disabled={busy || undefined}
                          className={`seat ${seat.seatType === "VIP" ? "vip" : ""} ${chosen ? "selected" : ""} ${isHeld(seat) ? "held" : ""}`}
                          aria-label={description}
                          aria-pressed={chosen}
                          title={description}
                          onClick={() =>
                            onChange(
                              chosen
                                ? selected.filter((id) => id !== seat.seatId)
                                : [...selected, seat.seatId],
                            )
                          }
                        >
                          {seat.seatNumber}
                        </button>
                      );
                    })}
                  </div>
                  <span className="row-label">{row[0].seatRow}</span>
                </div>
              ))}
            </div>
          </div>
          {scrollable && (
            <p className="seat-scroll-hint">Cuộn ngang để xem hết hàng ghế</p>
          )}
          <div className="seat-legend">
            <span>
              <i />
              Trống ({available})
            </span>
            <span>
              <i className="vip" />
              VIP
            </span>
            <span>
              <i className="selected" />
              Đang chọn
            </span>
            <span>
              <i className="held" />
              Đang giữ ({held})
            </span>
            <span>
              <i className="booked" />
              Đã đặt ({seats.length - available - held})
            </span>
          </div>
        </>
      )}
    </div>
  );
}
