import React, { useEffect, useRef, useState } from "react";
import { date, labelOf, money, statusText, time } from "../lib/domain.js";
import { Button, Empty, ErrorBox, Icon, LoadMore } from "../components/UI.jsx";
import { usePagedList } from "../lib/usePagedList.js";
import {
  TICKET_FIRST_PAGE,
  TICKET_PAGE_SIZE,
} from "../lib/pagination.js";
import { TicketListSkeleton } from "../components/Skeleton.jsx";
import PaymentPanel from "../components/PaymentPanel.jsx";

function TicketList({ api, user, movies, revision }) {
  // Server trả từng đoạn vé: lần đầu 4 vé, mỗi lần "Xem thêm" thêm 3 vé.
  const list = usePagedList(
    ({ offset, size, signal }) =>
      api.bookingsPage(user.userId, { offset, size }, { signal }),
    [api, user.userId, revision],
    { firstSize: TICKET_FIRST_PAGE, nextSize: TICKET_PAGE_SIZE },
  );
  const tickets = list.items;
  // Chỉ tải suất chiếu và tên phim của chính các vé đang hiện: /getShowtimes
  // không lọc trả về toàn bộ lịch của rạp (dữ liệu thật rất lớn).
  const [shows, setShows] = useState({});
  const [titles, setTitles] = useState({});
  const showsRef = useRef({});
  const titlesRef = useRef({});
  const [showsError, setShowsError] = useState("");
  useEffect(() => {
    const ids = [...new Set(tickets.map((booking) => booking.showtimeId))].filter(
      (id) => id !== null && id !== undefined && !(id in showsRef.current),
    );
    if (!ids.length) return undefined;
    let active = true;
    const controller = new AbortController();
    Promise.allSettled(
      ids.map((id) =>
        api.showtime(id, { signal: controller.signal }).then((show) => [id, show]),
      ),
    )
      .then((results) => {
        if (!active) return null;
        const map = { ...showsRef.current };
        let failed = false;
        for (const item of results) {
          if (item.status === "fulfilled") map[item.value[0]] = item.value[1];
          else if (item.reason?.name !== "AbortError") failed = true;
        }
        showsRef.current = map;
        setShows(map);
        setShowsError(failed ? "Một số suất chiếu của vé không tải được." : "");
        // Tên phim của vé có thể nằm ngoài trang phim đã tải: hỏi theo id.
        const known = new Set(movies.map((movie) => String(movie.movieId)));
        const missing = [
          ...new Set(
            Object.values(map)
              .map((show) => show.movieId)
              .filter((id) => id !== null && id !== undefined)
              .filter((id) => !known.has(String(id)) && !(String(id) in titlesRef.current)),
          ),
        ];
        if (!missing.length) return null;
        return Promise.allSettled(
          missing.map((id) =>
            api.movie(id, { signal: controller.signal }).then((movie) => [id, movie.title]),
          ),
        );
      })
      .then((results) => {
        if (!active || !results) return;
        const map = { ...titlesRef.current };
        for (const item of results) {
          if (item.status === "fulfilled") map[item.value[0]] = item.value[1];
        }
        titlesRef.current = map;
        setTitles(map);
      })
      .catch(() => {});
    return () => {
      active = false;
      controller.abort();
    };
  }, [api, tickets, movies]);
  const [updates, setUpdates] = useState({}),
    [expanded, setExpanded] = useState(null);
  const titleOf = (booking) => {
    const show = shows[booking.showtimeId];
    const movie = movies.find((item) => item.movieId === show?.movieId);
    return (
      movie?.title ||
      titles[show?.movieId] ||
      `Suất chiếu #${booking.showtimeId}`
    );
  };
  if (list.loading) return <TicketListSkeleton />;
  if (list.error) return <ErrorBox message={list.error} onRetry={list.reload} />;
  if (!tickets.length)
    return (
      <Empty title="Bạn chưa có vé nào">
        Chọn một bộ phim và đặt chỗ cho cuộc hẹn tiếp theo.
      </Empty>
    );
  return (
    <>
      <div className="subheading">
        <h3>{list.total} vé đã đặt</h3>
        <Button
          className="small"
          onClick={() => {
            setUpdates({});
            list.reload();
          }}
        >
          <Icon name="refresh" size={15} />
          Tải lại danh sách
        </Button>
      </div>
      {showsError && <p className="hint">{showsError}</p>}
      <div className="tickets-list">
        {tickets.map((original) => {
            const booking = updates[original.bookingId] || original;
            const show = shows[booking.showtimeId];
            return (
              <article className="ticket-card" key={booking.bookingId}>
                <div className="ticket-card-main">
                  <span className="ticket-cut">
                    <Icon name="ticket" size={29} />
                  </span>
                  <div>
                    <span className="eyebrow">{booking.bookingCode}</span>
                    <h3>{titleOf(booking)}</h3>
                    <p>
                      {show
                        ? `${show.cinemaName} · ${show.roomName} · ${time(show.startTime)} ${date(show.startTime)}`
                        : `Booking #${booking.bookingId}`}
                    </p>
                    {booking.seatLabels?.length > 0 && (
                      <p className="ticket-seats">
                        Ghế {booking.seatLabels.join(", ")}
                      </p>
                    )}
                    <small>
                      Đặt ngày {date(booking.bookingTime)} ·{" "}
                      {time(booking.bookingTime)} · Thanh toán:{" "}
                      {labelOf(booking.paymentMethod)}
                    </small>
                  </div>
                  <div className="ticket-card-side">
                    <span className={`ticket-badge ${booking.status.toLowerCase()}`}>
                      {statusText(booking.status)}
                    </span>
                    <strong>{money(booking.totalAmount)}</strong>
                    <Button
                      className="small"
                      onClick={() =>
                        setExpanded(
                          expanded === booking.bookingId
                            ? null
                            : booking.bookingId,
                        )
                      }
                    >
                      {expanded === booking.bookingId
                        ? "Thu gọn"
                        : "Chi tiết vé"}
                    </Button>
                  </div>
                </div>
                {expanded === booking.bookingId && (
                  <PaymentPanel
                    key={booking.bookingId}
                    api={api}
                    booking={booking}
                    onUpdate={(latest) =>
                      setUpdates((current) => ({
                        ...current,
                        [latest.bookingId]: latest,
                      }))
                    }
                    // Vé vừa thanh toán xong: cập nhật tại chỗ và mở sẵn chi
                    // tiết để thấy vé ở trạng thái Đã thanh toán khi trang
                    // chuyển sang đây. Không tải lại danh sách: `reload` xoá vé
                    // đi rồi hiện khung chờ trong lúc lượt chuyển trang đang
                    // chụp hình.
                    onTickets={() => {
                      setUpdates({ [booking.bookingId]: booking });
                      setExpanded(booking.bookingId);
                    }}
                  />
                )}
              </article>
            );
          })}
      </div>
      {list.moreError && <p className="hint">{list.moreError}</p>}
      <LoadMore
        shown={tickets.length}
        total={list.total}
        onMore={list.loadMore}
        loading={list.loadingMore}
        ariaLabel="Xem thêm vé"
      />
    </>
  );
}

export default function Tickets({ api, user, onLogin, movies, revision }) {
  return (
    <section className="container page-section">
      <h1>Vé của tôi</h1>
      {user ? (
        <TicketList
          key={user.userId}
          api={api}
          user={user}
          movies={movies}
          revision={revision}
        />
      ) : (
        <>
          <Empty title="Đăng nhập để xem vé">
            Vé được gắn với tài khoản đã đặt, không tra cứu được bằng mã khách
            hàng.
          </Empty>
          <div className="booking-actions">
            <Button primary onClick={onLogin}>
              Đăng nhập / Đăng ký
              <Icon name="arrow" size={16} />
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
