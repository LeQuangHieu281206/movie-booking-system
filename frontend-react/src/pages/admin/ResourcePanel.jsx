import React, { useEffect, useMemo, useState } from "react";
import { useLoad } from "../../lib/useLoad.js";
import { filterRows, inDayRange } from "../../lib/admin.js";
import { cityList } from "../../lib/venues.js";
import { sameId } from "../../lib/domain.js";
import {
  Button,
  Empty,
  ErrorBox,
  Icon,
  Modal,
  SearchSelect,
} from "../../components/UI.jsx";
import { TableSkeleton } from "../../components/Skeleton.jsx";
import DateField from "./DateField.jsx";
import ResourceForm from "./ResourceForm.jsx";
import ResourceTable from "./ResourceTable.jsx";

function ConfirmDialog({ title, message, confirmLabel = "Xác nhận", onCancel, onConfirm }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    try {
      await onConfirm();
    } catch (cause) {
      setError(cause.message || "Thao tác chưa thực hiện được. Vui lòng thử lại.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={title}
      onClose={onCancel}
      busy={busy}
      className="admin-dialog admin-confirm-dialog"
    >
      {error ? <ErrorBox message={error} /> : <p className="admin-confirm-text">{message}</p>}
      <div className="admin-form-actions">
        <Button onClick={onCancel} disabled={busy}>
          Để sau
        </Button>
        <Button primary onClick={run} disabled={busy}>
          {busy ? "Đang xử lý…" : confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

const PENDING_ICON = {
  phim: "film",
  "thành phố": "pin",
  "rạp chiếu": "building",
  "phòng chiếu": "room",
  "khoảng ngày": "calendar",
};

export default function ResourcePanel({ api, resource, ctx, onRefsChanged }) {
  // Chọn theo cấp: phim → thành phố → rạp → phòng (mục nào cần thì hiện).
  const [state, setState] = useState({
    movieId: "",
    city: "",
    cinemaId: "",
    roomId: "",
    from: "",
    to: "",
  });
  const [form, setForm] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState([]);
  const hasFilter = Object.values(state).some(Boolean);

  const cascading =
    resource.requiresRoom ||
    resource.requiresCinema ||
    resource.requiresCity ||
    resource.filtersCinema;
  const cities = cityList(ctx.cinemas, "city");
  const cityCinemas = state.city
    ? ctx.cinemas.filter((cinema) => cinema.city === state.city)
    : [];
  const cinemaRooms = state.cinemaId
    ? ctx.rooms.filter((room) => sameId(room.cinemaId, state.cinemaId))
    : [];
  // Danh sách chỉ hiện khi đã chọn đủ các cấp lọc của mục đang mở.
  const pending = [
    resource.requiresMovie && !state.movieId && "phim",
    cascading && !state.city && "thành phố",
    (resource.requiresRoom || resource.requiresCinema || resource.filtersCinema) &&
      !state.cinemaId &&
      "rạp chiếu",
    resource.requiresRoom && !state.roomId && "phòng chiếu",
    resource.filtersDate && (!state.from || !state.to) && "khoảng ngày",
  ].filter(Boolean);

  const listPath =
    typeof resource.listPath === "function"
      ? resource.listPath(state)
      : resource.listPath;
  const result = useLoad(
    (options) => (listPath ? api.admin.list(listPath, options) : Promise.resolve([])),
    [api, listPath],
  );
  const rows = useMemo(() => {
    let filtered = filterRows(result.data || [], "", resource, ctx);
    if (resource.filtersDate)
      filtered = filtered.filter((row) =>
        inDayRange(row.startTime, state.from, state.to),
      );
    // /getShowtimes chỉ lọc được theo phim, nên rạp/thành phố lọc tại đây.
    if (!resource.filtersCinema || (!state.city && !state.cinemaId))
      return filtered;
    const cinemaIds = new Set(
      state.cinemaId
        ? [String(state.cinemaId)]
        : ctx.cinemas
            .filter((cinema) => cinema.city === state.city)
            .map((cinema) => String(cinema.cinemaId)),
    );
    return filtered.filter((row) => cinemaIds.has(String(row.cinemaId)));
  }, [
    result.data,
    resource,
    ctx,
    state.cinemaId,
    state.city,
    state.from,
    state.to,
  ]);

  // Giữ bảng cũ trên màn hình trong lúc tải lại để không chớp về khung xương.
  // Chỉ theo dõi result.data: rows là mảng mới sau mỗi lần tính lại, đưa vào
  // dependency sẽ lặp vô hạn.
  const [lastRows, setLastRows] = useState([]);
  useEffect(() => {
    if (result.data) setLastRows(rows);
  }, [result.data]);
  const shownRows = result.data ? rows : lastRows;

  function changed(message) {
    setNotice(message);
    result.reload();
    onRefsChanged();
  }

  function resetFilters() {
    setState({
      movieId: "",
      city: "",
      cinemaId: "",
      roomId: "",
      from: "",
      to: "",
    });
  }

  function remove(row) {
    setForm(null);
    setConfirm({
      title: `Xoá ${resource.label.toLowerCase()}?`,
      message: `Thao tác này không thể hoàn tác. Bản ghi #${row[resource.idKey]} sẽ bị xoá khỏi hệ thống.`,
      confirmLabel: "Xoá",
      run: async () => {
        await api.admin.remove(resource.removePath, row[resource.idKey]);
        setConfirm(null);
        changed("Đã xoá bản ghi.");
      },
    });
  }

  function quick(row, action) {
    if (!action) return;
    setConfirm({
      title: `${action.label}?`,
      message: action.note
        ? action.note(row)
        : `Chuyển vé ${row.bookingCode} sang trạng thái ${action.status}.`,
      confirmLabel: action.label,
      run: async () => {
        // Một số thao tác (xác nhận tiền mặt) dùng endpoint riêng thay vì
        // /updateBooking, vì PAID không được đặt qua API cập nhật thường.
        if (action.path)
          await api.admin.create(
            `${action.path}?id=${row[resource.idKey]}`,
            {},
          );
        else
          await api.admin.update(resource.updatePath, row[resource.idKey], {
            status: action.status,
          });
        setConfirm(null);
        changed(`Đã cập nhật vé ${row.bookingCode}.`);
      },
    });
  }

  function removeSelected() {
    const ids = [...selected];
    setConfirm({
      title: `Xoá ${ids.length} bản ghi?`,
      message: `Thao tác này không thể hoàn tác. ${ids.length} bản ghi đang chọn sẽ bị xoá khỏi hệ thống.`,
      confirmLabel: `Xoá ${ids.length}`,
      run: async () => {
        for (const rowId of ids) await api.admin.remove(resource.removePath, rowId);
        setConfirm(null);
        setSelected([]);
        changed(`Đã xoá ${ids.length} bản ghi.`);
      },
    });
  }

  return (
    <section className="admin-panel fade-in" aria-labelledby="admin-title">
      <header className="admin-panel-head">
        <div>
          <span className="admin-eyebrow">{resource.group}</span>
          <h1 id="admin-title">{resource.title}</h1>
        </div>
        <div className="admin-panel-actions">
          <Button onClick={() => result.reload()} disabled={result.loading}>
            <Icon name="refresh" size={15} />
            Tải lại
          </Button>
          {resource.canCreate !== false && (
            <Button primary onClick={() => setForm({ row: null })}>
              <Icon name="plus" size={17} />
              Thêm mới
            </Button>
          )}
        </div>
      </header>

      {/* Bộ lọc cấp phim → thành phố → rạp → phòng và khoảng ngày. Mục nào
          không có bộ lọc nào thì bỏ luôn thanh này. */}
      {(resource.requiresMovie || cascading || resource.filtersDate) && (
      <div className="admin-toolbar">
        <div className="admin-toolbar-head">
          <span>Bộ lọc</span>
          {hasFilter && (
            <button
              type="button"
              className="admin-filters-reset"
              onClick={resetFilters}
            >
              <Icon name="close" size={14} />
              Xoá bộ lọc
            </button>
          )}
        </div>
        {(resource.requiresMovie || cascading) && (
          <div className="admin-filters">
            {resource.requiresMovie && (
              <div className="admin-room-picker admin-movie-picker">
                Phim
                <SearchSelect
                  label="Tìm phim"
                  placeholder="Tìm phim…"
                  options={ctx.movies.map((movie) => ({
                    id: movie.movieId,
                    label: movie.title,
                  }))}
                  value={state.movieId}
                  onChange={(movieId) =>
                    setState((current) => ({
                      ...current,
                      movieId,
                      city: "",
                      cinemaId: "",
                      roomId: "",
                    }))
                  }
                />
              </div>
            )}
            {cascading && (
              <>
                <label className="admin-room-picker">
                  Thành phố
                  <select
                    value={state.city}
                    disabled={resource.requiresMovie && !state.movieId}
                    onChange={(event) =>
                      setState((current) => ({
                        ...current,
                        city: event.target.value,
                        cinemaId: "",
                        roomId: "",
                      }))
                    }
                  >
                    <option value="">— Chọn thành phố —</option>
                    {cities.map((city) => (
                      <option key={city}>{city}</option>
                    ))}
                  </select>
                </label>
                {(resource.requiresRoom ||
                  resource.requiresCinema ||
                  resource.filtersCinema) && (
                  <label className="admin-room-picker">
                    Rạp chiếu
                    <select
                      value={state.cinemaId}
                      disabled={!state.city}
                      onChange={(event) =>
                        setState((current) => ({
                          ...current,
                          cinemaId: event.target.value,
                          roomId: "",
                        }))
                      }
                    >
                      <option value="">— Chọn rạp —</option>
                      {cityCinemas.map((cinema) => (
                        <option key={cinema.cinemaId} value={cinema.cinemaId}>
                          {cinema.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {resource.requiresRoom && (
                  <label className="admin-room-picker">
                    Phòng chiếu
                    <select
                      value={state.roomId}
                      disabled={!state.cinemaId}
                      onChange={(event) =>
                        setState((current) => ({
                          ...current,
                          roomId: event.target.value,
                        }))
                      }
                    >
                      <option value="">— Chọn phòng —</option>
                      {cinemaRooms.map((room) => (
                        <option key={room.roomId} value={room.roomId}>
                          {room.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
          </div>
        )}
        {resource.filtersDate && (
          <div className="admin-toolbar-search">
            <>
              <div className="admin-room-picker admin-date-picker">
                <span>Từ ngày</span>
                <DateField
                  label="Từ ngày"
                  value={state.from}
                  onChange={(from) =>
                    setState((current) => ({
                      ...current,
                      from,
                      // Giữ khoảng ngày luôn hợp lệ.
                      to: current.to && from && current.to < from ? from : current.to,
                    }))
                  }
                />
              </div>
              <div className="admin-room-picker admin-date-picker">
                <span>Đến ngày</span>
                <DateField
                  label="Đến ngày"
                  value={state.to}
                  onChange={(to) =>
                    setState((current) => ({
                      ...current,
                      to,
                      from:
                        current.from && to && current.from > to
                          ? to
                          : current.from,
                    }))
                  }
                />
              </div>
            </>
          </div>
        )}
      </div>
      )}

      {notice && (
        <div className="success-note" role="status">
          <Icon name="check" size={18} />
          {notice}
        </div>
      )}

      {pending.length ? (
        <Empty
          icon={PENDING_ICON[pending[0]] || "ticket"}
          title={`Chọn ${pending[0]}`}
        >
          Chọn {pending[0]} ở bộ lọc phía trên để xem danh sách{" "}
          {resource.label.toLowerCase()}.
        </Empty>
      ) : result.error && !result.data ? (
        <ErrorBox message={result.error} onRetry={result.reload} />
      ) : result.loading && !result.data ? (
        <TableSkeleton columns={resource.columns.length + 1} />
      ) : (
        <ResourceTable
          resource={resource}
          ctx={ctx}
          rows={shownRows}
          loading={result.loading}
          selected={selected}
          onSelected={setSelected}
          onEdit={(row) => setForm({ row })}
          onRemove={remove}
          onQuick={quick}
          onBulkRemove={removeSelected}
        />
      )}

      {form && (
        <ResourceForm
          key={form.row?.[resource.idKey] || "new"}
          api={api}
          resource={resource}
          row={form.row}
          ctx={ctx}
          state={state}
          onClose={() => setForm(null)}
          onSaved={(message) => {
            setForm(null);
            changed(message);
          }}
        />
      )}
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          message={confirm.message}
          confirmLabel={confirm.confirmLabel}
          onCancel={() => setConfirm(null)}
          onConfirm={confirm.run}
        />
      )}
    </section>
  );
}

