import React, { useState } from "react";
import { hotMovies, labelOf } from "../lib/domain.js";
import { Button, ErrorBox, Icon, Loading, Poster } from "../components/UI.jsx";

const MAX = 5;

export default function AdminHot({ api, catalog }) {
  // Giữ ở đây vì Picker bị gỡ ra trong lúc danh mục tải lại sau khi lưu.
  const [saved, setSaved] = useState(false);
  return (
    <div>
      <span className="admin-eyebrow">Trang chủ</span>
      <h1>Chọn top {MAX} phim hot</h1>
      {catalog.loading ? (
        <Loading />
      ) : catalog.error ? (
        <ErrorBox message={catalog.error} onRetry={catalog.reload} />
      ) : (
        <Picker
          api={api}
          catalog={catalog}
          saved={saved}
          onSaved={setSaved}
        />
      )}
    </div>
  );
}

function Picker({ api, catalog, saved, onSaved }) {
  const available = catalog.data.movies.filter((m) => m.status !== "ENDED");
  const [ids, setIds] = useState(() =>
    hotMovies(catalog.data.movies).map((m) => m.movieId),
  );
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  // Bản đã lưu, để biết có gì cần lưu hay không.
  const [applied, setApplied] = useState(ids.join(","));
  const [query, setQuery] = useState("");
  const selected = ids
    .map((id) => available.find((m) => m.movieId === id))
    .filter(Boolean);
  const pool = available
    .filter((movie) => !ids.includes(movie.movieId))
    .filter((movie) =>
      movie.title?.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const full = selected.length >= MAX,
    dirty = ids.join(",") !== applied;

  function change(next) {
    setIds(next);
    onSaved(false);
    setError("");
  }
  function move(index, step) {
    const next = [...ids];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    change(next);
  }
  async function save() {
    setSaving(true);
    setError("");
    try {
      await api.setHotMovies(ids);
      setApplied(ids.join(","));
      onSaved(true);
      // Tải lại danh mục để trang chủ nhận thứ hạng mới.
      catalog.reload();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="hot-admin">
      <section className="hot-card hot-chosen" aria-labelledby="hot-chosen">
        <header className="hot-card-head">
          <h2 id="hot-chosen">
            Đã chọn
            <span className="hot-count">{selected.length}/{MAX}</span>
          </h2>
          <Button
            primary
            className="small"
            disabled={saving || !dirty}
            onClick={save}
          >
            {saving ? "Đang lưu…" : dirty ? "Lưu danh sách" : "Đã lưu"}
          </Button>
        </header>
        {selected.length ? (
          <ol className="hot-slots">
            {selected.map((movie, index) => (
              <li key={movie.movieId} className="hot-slot">
                <span className="hot-slot-rank" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <Poster movie={movie} className="hot-slot-poster" />
                <span className="hot-slot-info">
                  <span className="hot-title" title={movie.title}>
                    {movie.title}
                  </span>
                  <small>{labelOf(movie.status)}</small>
                </span>
                <span className="hot-slot-tools">
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Đưa ${movie.title} lên`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                  >
                    <Icon name="arrow" size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-button down"
                    aria-label={`Đưa ${movie.title} xuống`}
                    disabled={index === selected.length - 1}
                    onClick={() => move(index, 1)}
                  >
                    <Icon name="arrow" size={16} />
                  </button>
                  <Button
                    className="small ghost"
                    aria-label={`Bỏ ${movie.title}`}
                    onClick={() =>
                      change(ids.filter((id) => id !== movie.movieId))
                    }
                  >
                    Bỏ
                  </Button>
                </span>
              </li>
            ))}
            {/* Ô trống cho đủ chỗ, để thấy còn bao nhiêu suất. */}
            {Array.from({ length: MAX - selected.length }, (_, gap) => (
              <li
                key={`gap-${gap}`}
                className="hot-slot is-gap"
                aria-hidden="true"
              >
                <span className="hot-slot-rank">
                  {String(selected.length + gap + 1).padStart(2, "0")}
                </span>
                <span>Ô trống</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="hint">
            Chưa chọn phim nào. Trang chủ sẽ hiện một phim đang chiếu.
          </p>
        )}
        {error && <ErrorBox message={error} />}
        {saved && (
          <p role="status" className="hot-saved">
            <Icon name="check" size={15} />
            Đã lưu danh sách phim hot.
          </p>
        )}
      </section>

      <section className="hot-card hot-pool" aria-labelledby="hot-pool">
        <header className="hot-card-head">
          <h2 id="hot-pool">
            Phim có thể chọn <span className="hot-count">{pool.length}</span>
          </h2>
        </header>
        <label className="hot-search">
          <Icon name="search" size={16} />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm phim theo tên…"
            aria-label="Tìm phim theo tên"
          />
        </label>
        {pool.length ? (
          <ul className="hot-pool-list">
            {pool.map((movie) => (
              <li key={movie.movieId}>
                <Poster movie={movie} className="hot-pool-poster" />
                <span className="hot-pool-info">
                  <span className="hot-title" title={movie.title}>
                    {movie.title}
                  </span>
                  <small>{labelOf(movie.status)}</small>
                </span>
                <Button
                  className="small"
                  disabled={full}
                  title={full ? `Đã đủ ${MAX} phim` : undefined}
                  aria-label={
                    full ? `Đã đủ ${MAX} phim` : `Thêm ${movie.title}`
                  }
                  onClick={() => change([...ids, movie.movieId])}
                >
                  <Icon name="plus" size={14} />
                  Thêm
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">
            {query
              ? `Không có phim nào khớp “${query}”.`
              : "Mọi phim đang chiếu đều đã có trong danh sách."}
          </p>
        )}
      </section>
    </div>
  );
}
