import React, { useState } from "react";
import { useLoad } from "../lib/useLoad.js";
import { cityList, sameId, telHref } from "../lib/venues.js";
import { Button, Empty, ErrorBox, Icon, LoadMore } from "../components/UI.jsx";
import { usePagedList } from "../lib/usePagedList.js";
import {
  CINEMA_FIRST_PAGE,
  CINEMA_PAGE_SIZE,
} from "../lib/pagination.js";
import {
  CinemaGridSkeleton,
  ScheduleSkeleton,
} from "../components/Skeleton.jsx";
import ScheduleBoard from "../components/ScheduleBoard.jsx";
import Select from "../components/Select.jsx";

export function Cinemas({ api, onSchedule }) {
  // Danh sách thành phố là dữ liệu nhỏ; danh sách rạp thì tải từng đoạn.
  const cityResult = useLoad((options) => api.cities(options), [api]);
  const [chosenCity, setCity] = useState("");
  const cities = cityList((cityResult.data || []).map((city) => ({ city })));
  // Nếu thành phố đã chọn không còn trong dữ liệu mới tải thì quay về "Tất cả".
  const city = cities.includes(chosenCity) ? chosenCity : "";
  // Lọc thành phố và cắt trang ở server: mỗi lần chỉ tải 6 rạp đầu rồi +3.
  const list = usePagedList(
    ({ offset, size, signal }) =>
      api.cinemasPage({ city, offset, size }, { signal }),
    [api, city],
    { firstSize: CINEMA_FIRST_PAGE, nextSize: CINEMA_PAGE_SIZE },
  );
  const cinemas = list.items;
  return (
    <section className="container page-section">
      <div className="section-heading">
        <div>
          <h1>Hệ thống rạp</h1>
        </div>
        <Select
          label="Lọc thành phố"
          value={city}
          onChange={setCity}
          options={[
            { value: "", label: "Tất cả thành phố" },
            ...cities.map((value) => ({ value, label: value })),
          ]}
        />
      </div>
      {list.loading ? (
        <CinemaGridSkeleton />
      ) : list.error ? (
        <ErrorBox message={list.error} onRetry={list.reload} />
      ) : !cinemas.length ? (
        <Empty title="Chưa có rạp phù hợp">
          {city
            ? "Hãy chọn thành phố khác."
            : "Danh sách rạp đang được cập nhật. Vui lòng quay lại sau."}
        </Empty>
      ) : (
        <>
          <div className="cinema-grid">
            {cinemas.map((cinema, index) => {
              const phone = telHref(cinema.phoneNumber);
              return (
                <article className="cinema-card" key={cinema.cinemaId}>
                  {/* Màu thẻ theo vị trí trong danh sách gốc, không đổi khi lọc thành phố. */}
                  <div className={`cinema-art tone-${index % 3}`}>
                    <span>
                      CINE<span>ROOM</span>
                    </span>
                    <Icon name="seat" size={64} />
                    <b>{cinema.city || "Việt Nam"}</b>
                  </div>
                  <div className="cinema-info">
                    <h2>{cinema.name}</h2>
                    <p>
                      <Icon name="pin" size={17} />
                      {cinema.address || "Địa chỉ đang được cập nhật"}
                    </p>
                    <p>
                      {cinema.phoneNumber ? (
                        phone ? (
                          <>
                            Liên hệ: <a href={phone}>{cinema.phoneNumber}</a>
                          </>
                        ) : (
                          `Liên hệ: ${cinema.phoneNumber}`
                        )
                      ) : (
                        "Lịch chiếu được cập nhật theo rạp"
                      )}
                    </p>
                    <Button
                      onClick={() => onSchedule("", cinema.cinemaId)}
                      className="full"
                    >
                      Xem lịch chiếu
                      <Icon name="arrow" size={16} />
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
          {list.moreError && <p className="hint">{list.moreError}</p>}
          <LoadMore
            shown={cinemas.length}
            total={list.total}
            onMore={list.loadMore}
            loading={list.loadingMore}
            ariaLabel="Xem thêm rạp"
          />
        </>
      )}
    </section>
  );
}

export function Showtimes({
  api,
  movies,
  initialMovieId,
  initialCinemaId,
  onSelect,
}) {
  const [chosenMovieId, setMovieId] = useState(String(initialMovieId || ""));
  // /getShowtimes không lọc sẽ trả toàn bộ lịch của rạp (rất lớn), nên luôn
  // chọn sẵn một phim đang chiếu thay vì gọi không tham số.
  const movieId =
    chosenMovieId ||
    String(movies.find((movie) => movie.status === "SHOWING")?.movieId ?? "");
  const [cinemaId, setCinemaId] = useState(String(initialCinemaId || ""));
  // Chỉ tải danh sách rạp khi đang lọc theo rạp, để hiện tên rạp thay vì "#id".
  const filteringCinema = Boolean(cinemaId);
  const cinemas = useLoad(
    (options) => (filteringCinema ? api.cinemas(options) : []),
    [api, filteringCinema],
  );
  const cinemaName = (cinemas.data || []).find((cinema) =>
    sameId(cinema.cinemaId, cinemaId),
  )?.name;
  return (
    <section className="container page-section">
      <div className="section-heading">
        <div>
          <h1>Lịch chiếu</h1>
        </div>
      </div>
      {cinemaId && (
        <p className="hint cinema-filter">
          Đang xem lịch của <strong>{cinemaName || `rạp #${cinemaId}`}</strong>.{" "}
          <button
            type="button"
            className="link-button"
            onClick={() => setCinemaId("")}
          >
            Xem tất cả rạp
          </button>
        </p>
      )}
      {movieId ? (
        <ScheduleBoard
          key={movieId}
          api={api}
          movieId={movieId}
          cinemaId={cinemaId}
          cinemaName={cinemaName}
          movies={movies}
          moviePicker
          onMovieChange={setMovieId}
          onSelect={onSelect}
          onClearCinema={() => setCinemaId("")}
        />
      ) : (
        <ScheduleSkeleton />
      )}
    </section>
  );
}
