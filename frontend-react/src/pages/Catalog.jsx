import React, { useState } from "react";
import { labelOf, youtubeEmbed } from "../lib/domain.js";
import {
  Button,
  Empty,
  ErrorBox,
  Icon,
  LoadMore,
  Modal,
  Poster,
  SearchSelect,
} from "../components/UI.jsx";
import { usePagedList } from "../lib/usePagedList.js";
import { useDebounced } from "../lib/useDebounced.js";
import { useMovieSearch } from "../lib/useMovieSearch.js";
import {
  MOVIE_FIRST_PAGE,
  MOVIE_PAGE_SIZE,
} from "../lib/pagination.js";
import { MovieGridSkeleton } from "../components/Skeleton.jsx";
import Select from "../components/Select.jsx";
import ScheduleBoard from "../components/ScheduleBoard.jsx";
import { DiscoverButton } from "../components/block/discover-button.jsx";
import {
  catalogEmptyState,
  catalogResultLabel,
  hasActiveCatalogFilters,
} from "../lib/catalog.js";

export function MovieGrid({ movies, onMovie }) {
  return (
    <div className="movie-grid">
      {movies.map((movie) => (
        <article className="movie-card" key={movie.movieId}>
          <button
            className="poster-link"
            onClick={() => onMovie(movie)}
            aria-label={`Xem ${movie.title}`}
          >
            <Poster movie={movie} />
            <span className="poster-action">
              <Icon name="ticket" />
              Khám phá phim
            </span>
          </button>
          <div className="movie-meta">
            <span>
              {movie.genres
                ?.map((genre) => genre.name)
                .slice(0, 2)
                .join(" / ") || "Điện ảnh"}
            </span>
            <span>{movie.durationMinutes} phút</span>
          </div>
          <button className="title-button" onClick={() => onMovie(movie)}>
            {movie.title}
          </button>
          <div className="movie-bottom">
            <span
              className={`status-dot ${movie.status === "UPCOMING" ? "upcoming" : ""}`}
            >
              {labelOf(movie.status)}
            </span>
            <button className="text-button" onClick={() => onMovie(movie)}>
              {movie.status === "SHOWING" ? "Đặt vé" : "Chi tiết"}
              <Icon name="arrow" size={16} />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}

export function Catalog({ api, genres = [], onMovie, home = false }) {
  const [status, setStatus] = useState("SHOWING"),
    [query, setQuery] = useState(""),
    [genre, setGenre] = useState("");
  // Server lọc và cắt trang: mỗi lần chỉ tải 8 phim (2 dòng), gõ tìm kiếm thì
  // chờ 300ms rồi mới gọi để không bắn một request mỗi phím.
  const search = useDebounced(query, 300).trim();
  const list = usePagedList(
    ({ offset, size, signal }) =>
      api.moviesPage(
        { status, genreId: genre, title: search, offset, size },
        { signal },
      ),
    [api, status, genre, search],
    { firstSize: MOVIE_FIRST_PAGE, nextSize: MOVIE_PAGE_SIZE },
  );
  const movies = list.items;
  const hasFilters = hasActiveCatalogFilters({ query, genre });
  function resetFilters() {
    setQuery("");
    setGenre("");
  }
  const emptyState = catalogEmptyState({ status, search, genre });
  const resultLabel = catalogResultLabel({
    loading: list.loading,
    error: list.error,
    total: list.total,
  });
  return (
    <section
      className={`catalog section ${home ? "" : "page-section"}`}
      id="phim"
    >
      <div className="section-heading">
        <div>
          <h2>{home ? "Hôm nay xem gì?" : "Khám phá điện ảnh"}</h2>
        </div>
        <div className="segmented">
          <button
            onClick={() => setStatus("SHOWING")}
            className={status === "SHOWING" ? "active" : ""}
          >
            Đang chiếu
          </button>
          <button
            onClick={() => setStatus("UPCOMING")}
            className={status === "UPCOMING" ? "active" : ""}
          >
            Sắp chiếu
          </button>
        </div>
      </div>
      <div className="catalog-filters">
        <label className="search-field">
          <Icon name="search" size={18} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm bộ phim bạn yêu thích…"
            aria-label="Tìm phim"
          />
          {query && (
            <button
              type="button"
              className="search-clear"
              aria-label="Xóa từ khóa tìm kiếm"
              onClick={() => setQuery("")}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        <Select
          label="Thể loại"
          value={genre}
          onChange={setGenre}
          options={[
            { value: "", label: "Tất cả thể loại" },
            ...(genres || []).map((genre) => ({
              value: genre.genreId,
              label: genre.name,
            })),
          ]}
        />
        {hasFilters && (
          <button
            type="button"
            className="button small filter-reset"
            onClick={resetFilters}
          >
            <Icon name="close" size={14} />
            Xóa bộ lọc
          </button>
        )}
        {resultLabel && <span className="result-count">{resultLabel}</span>}
      </div>
      {list.loading ? (
        <MovieGridSkeleton />
      ) : list.error ? (
        <ErrorBox message={list.error} onRetry={list.reload} />
      ) : movies.length ? (
        <>
          <MovieGrid movies={movies} onMovie={onMovie} />
          {list.moreError && <p className="hint">{list.moreError}</p>}
          <LoadMore
            shown={movies.length}
            total={list.total}
            onMore={list.loadMore}
            loading={list.loadingMore}
            ariaLabel="Xem thêm phim"
          />
        </>
      ) : (
        <Empty title={emptyState.title}>
          {emptyState.hint}
          {emptyState.canReset && (
            <div className="empty-action">
              <Button className="small" onClick={resetFilters}>
                Xóa bộ lọc
              </Button>
            </div>
          )}
        </Empty>
      )}
    </section>
  );
}

export function Home({ api, catalog, onMovie, onNavigate, onSchedule }) {
  const hero = catalog.data?.movies.find((movie) => movie.status === "SHOWING");
  const [quickId, setQuickId] = useState("");
  // Ô chọn phim tìm trên server theo tên, không tải sẵn toàn bộ danh sách phim.
  const movieSearch = useMovieSearch(api);
  return (
    <>
      <section className="hero">
        <div className="hero-orbit" />
        {hero && (
          <div className="hero-art">
            <Poster movie={hero} />
          </div>
        )}
        <div className="hero-shade" />
        <div className="container hero-content">
          <h1>{hero ? hero.title : "Một thế giới cảm xúc."}</h1>
          <div className="hero-meta">
            <span className="outline-tag">
              {hero?.ageRestriction || "CINEROOM"}
            </span>
            <span>
              {hero?.genres?.map((genre) => genre.name).join(" · ") ||
                "Điểm hẹn của người yêu điện ảnh"}
            </span>
            {hero && (
              <span>
                <Icon name="clock" size={14} />
                {hero.durationMinutes} phút
              </span>
            )}
          </div>
          <p className="hero-description">
            {hero?.description ||
              "Tìm bộ phim yêu thích, chọn một chỗ ngồi thật vừa ý và tận hưởng câu chuyện trên màn ảnh lớn."}
          </p>
          <div className="button-row">
            <DiscoverButton
              label="Đặt vé ngay"
              onClick={() => (hero ? onMovie(hero) : onNavigate("showtimes"))}
            />
            {hero && (
              <Button onClick={() => onMovie(hero)}>Thông tin phim</Button>
            )}
          </div>
        </div>
      </section>
      <div className="container">
        <form
          className="quick-book"
          onSubmit={(event) => {
            event.preventDefault();
            onSchedule(quickId);
          }}
        >
          <div className="quick-label">
            <Icon name="ticket" size={26} />
            <div>
              <strong>Chọn phim</strong>
            </div>
          </div>
          <div className="quick-field">
            <SearchSelect
              label="Chọn phim"
              options={movieSearch.options}
              onQueryChange={movieSearch.search}
              value={quickId}
              onChange={setQuickId}
              placeholder="Tìm phim bạn muốn xem…"
              emptyText={
                movieSearch.loading
                  ? "Đang tìm phim…"
                  : "Không tìm thấy phim đang chiếu"
              }
            />
          </div>
          <Button primary type="submit">
            Tìm suất chiếu
            <Icon name="arrow" size={17} />
          </Button>
        </form>
        <Catalog
          api={api}
          genres={catalog.data?.genres}
          home
          onMovie={onMovie}
        />
        <section className="experience">
          <div>
            <h2>
              Rời màn hình nhỏ.
              <br />
              Bước vào câu chuyện lớn.
            </h2>
            <DiscoverButton
              label="Khám phá hệ thống rạp"
              onClick={() => onNavigate("cinemas")}
            />
          </div>
          <div className="experience-art">
            <Icon name="seat" size={64} />
            <div>
              <strong>Chỗ ngồi dành riêng cho bạn</strong>
            </div>
            <span className="decorative-ticket">
              CINEROOM
              <br />
              <small>ENJOY THE MOMENT</small>
            </span>
          </div>
        </section>
      </div>
    </>
  );
}

export function MovieDetail({ movie, api, onClose, onSelect }) {
  const trailer = youtubeEmbed(movie.trailerUrl);
  const [trailerOpen, setTrailerOpen] = useState(false);
  return (
    <Modal wide title={movie.title} onClose={onClose}>
      <div className="movie-detail">
        <Poster movie={movie} />
        <div>
          <div className="detail-tags">
            <span className="outline-tag">{movie.ageRestriction || "P"}</span>
            <span>{movie.durationMinutes} phút</span>
            <span>{movie.language}</span>
          </div>
          <p>{movie.description || "Nội dung phim đang được cập nhật."}</p>
          <dl>
            <dt>Thể loại</dt>
            <dd>
              {movie.genres?.map((genre) => genre.name).join(", ") ||
                "Đang cập nhật"}
            </dd>
            <dt>Đạo diễn</dt>
            <dd>{movie.director || "Đang cập nhật"}</dd>
            <dt>Diễn viên</dt>
            <dd>{movie.actors || "Đang cập nhật"}</dd>
            <dt>Khởi chiếu</dt>
            <dd>{movie.releaseDate || "Đang cập nhật"}</dd>
          </dl>
          {trailer && (
            <Button className="small" onClick={() => setTrailerOpen(true)}>
              <Icon name="play" size={16} />
              Xem trailer
            </Button>
          )}
        </div>
      </div>
      <div className="subheading">
        <h3>Lịch chiếu & đặt vé</h3>
      </div>
      {movie.status === "UPCOMING" ? (
        <Empty title="Phim sắp ra mắt">Lịch chiếu sẽ được cập nhật sau.</Empty>
      ) : (
        <ScheduleBoard
          api={api}
          movieId={movie.movieId}
          movieTitle={movie.title}
          movies={[movie]}
          onSelect={(show) => onSelect(show, movie)}
        />
      )}
      {trailerOpen && (
        <Modal
          wide
          title={`Trailer · ${movie.title}`}
          onClose={() => setTrailerOpen(false)}
        >
          <div className="trailer-frame">
            <iframe
              src={`${trailer}?autoplay=1&rel=0`}
              title={`Trailer ${movie.title}`}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        </Modal>
      )}
    </Modal>
  );
}
