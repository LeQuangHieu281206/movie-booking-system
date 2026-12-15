import React, { useEffect, useMemo, useRef, useState } from "react";
import { DataTable } from "../../components/fabricui/data-table.tsx";
import { mount } from "../../lib/fabricui/mount";
import { ContextMenu } from "../../lib/fabricui/context-menu-engine";
import { ClothDrop } from "../../lib/fabricui/cloth-drop";
import "../../components/fabricui/context-menu.css";
import { Icon } from "../../components/UI.jsx";
import { columnText, rowTextOf } from "../../lib/admin.js";

/*
 * Bảng quản trị dùng Fabric Kit DataTable (fabrickit.org/docs/data-table).
 * DataTable tự lo sắp xếp, tìm kiếm (qua ref.search), chọn dòng và phân trang;
 * ở đây chỉ cần đổi resource.columns thành cột của DataTable và gắn lại các
 * nút thao tác trong ô (DataTable vẽ ô bằng HTML string).
 */

const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"]/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char],
  );

const SVG = {
  edit: `<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" /><path d="m14.5 5.5 3 3" />`,
  trash: `<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14" /><path d="M10 11v6m4-6v6" />`,
  search: `<circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4 4" />`,
  more: `<circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" />`,
  check: `<path d="M20 6 9 17l-5-5" />`,
  ban: `<circle cx="12" cy="12" r="8" /><path d="m9 9 6 6m0-6-6 6" />`,
  clock: `<circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" />`,
};

// Biểu tượng cho thao tác nhanh, chọn theo trạng thái mà thao tác đưa vé tới.
const QUICK_ICON = { PAID: SVG.check, CANCELLED: SVG.ban, EXPIRED: SVG.clock };

const icon = (name, size) =>
  `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[name]}</svg>`;

// Trạng thái nào cũng có màu riêng: xanh cho "đang chạy", đỏ cho "đã huỷ".
const TONE_VARIANT = {
  showing: "success",
  active: "success",
  paid: "success",
  admin: "success",
  vip: "success",
  cancelled: "danger",
  expired: "danger",
  ended: "danger",
};

const initialsOf = (name = "") => {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  return (
    (words[0]?.[0] ?? "") +
    (words.length > 1 ? words[words.length - 1][0] : "")
  ).toUpperCase();
};

// Chữ trong ô có thể là "#12" hay "1.200.000 ₫": lấy phần số ra để sắp xếp.
const numericOf = (text) => Number(String(text).replace(/[^\d-]/g, "")) || 0;

// Mọi thao tác của dòng nằm trong menu "⋯" ở cột cuối (giống bảng mẫu của
// Fabric Kit: ô thao tác chỉ có một nút, menu do ContextMenu của Fabric vẽ).
function menuItems(resource, row) {
  const rawKey = String(row[resource.idKey]);
  const quick = (resource.quickActions || []).filter((action) =>
    action.when(row),
  );
  const items = quick.map((action) => ({
    id: `quick:${action.label}`,
    text: action.label,
    icon: QUICK_ICON[action.status] || "",
    act: "quick",
    label: action.label,
    rowKey: rawKey,
  }));
  if (quick.length) items.push({ sep: true });
  if (resource.canEdit !== false)
    items.push({
      id: "edit",
      text: "Sửa",
      icon: SVG.edit,
      act: "edit",
      rowKey: rawKey,
    });
  items.push({
    id: "remove",
    text: "Xoá",
    icon: SVG.trash,
    act: "remove",
    rowKey: rawKey,
    danger: true,
  });
  return items;
}

function actionButtons(resource, row) {
  const key = esc(String(row[resource.idKey]));
  return `<div class="admin-dt-actions"><button type="button" class="fui-btn fui-btn--ghost fui-btn--sm admin-dt-icon" data-act="menu" data-key="${key}" aria-label="Thao tác với dòng" aria-haspopup="menu" title="Thao tác">${icon("more", 16)}</button></div>`;
}

function cellHtml(row, column, ctx) {
  const text = columnText(row, column, ctx) || "—";
  if (column.badge) {
    const tone = String(column.tone ? column.tone(row) : "").toLowerCase();
    const variant = TONE_VARIANT[tone] ? ` badge--${TONE_VARIANT[tone]}` : "";
    const dot = TONE_VARIANT[tone] ? " badge--dot" : "";
    return `<span class="fui-badge badge${variant}${dot}">${esc(text)}</span>`;
  }
  if (column.person) {
    const name = String(column.value(row, ctx) || "");
    return `<div class="dt__person"><span class="fui-avatar avatar avatar--sm" data-name="${esc(name)}" data-weave role="img" aria-label="${esc(name)}">${esc(initialsOf(name))}</span><span class="dt__who"><span class="dt__name">${esc(name || "—")}</span>${
      column.sub ? `<span class="dt__sub">${esc(column.sub(row, ctx))}</span>` : ""
    }</span></div>`;
  }
  return column.strong ? `<span class="dt__strong">${esc(text)}</span>` : esc(text);
}

export default function ResourceTable({
  resource,
  ctx,
  rows,
  loading = false,
  onEdit,
  onRemove,
  onQuick,
  selected,
  onSelected,
  onBulkRemove,
}) {
  const table = useRef(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const [query, setQuery] = useState("");
  const menuRef = useRef(null);
  const bulkRef = useRef(null);
  const bulkVeil = useRef(null);
  const bulkCount = useRef(null);
  const bulkShown = useRef(false);
  const handlers = useRef({});
  handlers.current = { resource, onEdit, onRemove, onQuick };

  // Menu thao tác của dòng (vẽ ra <body> để thoát overflow của ô bảng) và
  // thanh thao tác khi chọn dòng (nằm dưới bảng) đều do engine của Fabric
  // dựng, nên chỉ tạo một lần.
  useEffect(() => {
    const m = mount(() => {
      const bulk = bulkRef.current;
      const bulkBody = bulk.querySelector(".dt-bulk__body");
      const veil = new ClothDrop({
        root: bulk,
        body: bulkBody,
        inner: bulkBody,
        stage: bulk.querySelector(".cloth"),
        canvas: bulk.querySelector("canvas"),
        tuck: 0,
      });
      veil.popAmount = 0.7;
      const menu = new ContextMenu({
        items: [],
        label: "Thao tác",
        onSelect: (item) => {
          const current = handlers.current;
          const row = rowsRef.current.find(
            (candidate) =>
              String(candidate[current.resource.idKey]) === item.rowKey,
          );
          if (!row) return;
          if (item.act === "edit") current.onEdit(row);
          else if (item.act === "remove") current.onRemove(row);
          else
            current.onQuick(
              row,
              (current.resource.quickActions || []).find(
                (action) => action.label === item.label && action.when(row),
              ),
            );
        },
      });
      // Panel còn ẩn lúc mở nên engine chưa focus được menu; nghe Esc ở
      // document để đóng ngay từ lúc bấm nút, không cần chờ panel hiện.
      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && menu.isOpen) menu.close();
      });
      return { menu, veil };
    });
    menuRef.current = m.instance.menu;
    bulkVeil.current = m.instance.veil;
    return () => {
      menuRef.current = null;
      bulkVeil.current = null;
      m.dispose();
    };
  }, []);

  // Thanh "đã chọn N dòng": rơi xuống như vải khi bắt đầu chọn, rút lên khi bỏ chọn.
  useEffect(() => {
    const veil = bulkVeil.current;
    const count = bulkCount.current;
    if (!veil || !count) return;
    const n = selected.length;
    count.textContent = `${n} đã chọn`;
    if (n && !bulkShown.current) {
      bulkShown.current = true;
      veil.pop();
    } else if (!n && bulkShown.current) {
      bulkShown.current = false;
      veil.unpop();
    }
  }, [selected]);

  // Ô tìm kiếm nằm trong thanh của bảng, tìm qua engine để giữ nguyên trang/sắp xếp.
  useEffect(() => {
    table.current?.search(query);
  }, [query]);

  const idKey = resource.idKey;
  const columns = useMemo(() => {
    const mapped = resource.columns.map((column, index) => ({
      key: `c${index}`,
      label: column.label,
      // Cột nhãn trạng thái và cột số cần đủ chỗ, không thì chữ bị cắt.
      width:
        column.width ||
        (column.badge ? "124px" : column.align === "end" ? "104px" : undefined),
      align: column.align,
      skeleton: column.person ? "person" : column.badge ? "badge" : undefined,
      sort: (row) =>
        column.numeric
          ? numericOf(columnText(row, column, ctx))
          : columnText(row, column, ctx).toLowerCase(),
      html: (row) => cellHtml(row, column, ctx),
    }));
    mapped.push({
      key: "actions",
      width: "72px",
      skeleton: "none",
      html: (row) => actionButtons(resource, row),
    });
    return mapped;
  }, [resource, ctx]);

  const search = useMemo(
    () => (row, needle) => {
      const text = rowTextOf(row, resource, ctx);
      return needle
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean)
        .every((word) => text.includes(word));
    },
    [resource, ctx],
  );

  const empty = (needle) => ({
    icon: icon("search", 22),
    title: needle
      ? "Không tìm thấy bản ghi phù hợp"
      : `Chưa có ${resource.label.toLowerCase()}`,
    sub: needle
      ? "Thử từ khoá khác, hoặc xoá ô tìm kiếm."
      : "Bấm “Thêm mới” để tạo bản ghi đầu tiên.",
  });

  // Mở menu "⋯" ngay dưới nút, đánh dấu cả dòng như bảng mẫu Fabric.
  function openRowMenu(row, button) {
    const menu = menuRef.current;
    if (!menu || !row) return;
    menu.items = menuItems(handlers.current.resource, row);
    menu.set(undefined, {}); // (không khớp item nào: chỉ vẽ lại)
    const rect = button.getBoundingClientRect();
    const width = menu.root.offsetWidth || 236;
    menu.openAt(
      Math.max(8, rect.right - width),
      rect.bottom + 4,
      button.closest("tr") || button,
    );
  }

  function clicked(event) {
    const button = event.target.closest('[data-act="menu"]');
    if (!button) return;
    const row = rowsRef.current.find(
      (item) => String(item[idKey]) === button.dataset.key,
    );
    openRowMenu(row, button);
  }

  return (
    <div className="admin-dt" onClick={clicked}>
      <DataTable
        ref={table}
        rows={rows}
        columns={columns}
        rowId={(row) => String(row[idKey])}
        pageSize={8}
        selectable
        search={search}
        empty={empty}
        toolbar={
          <>
            <span className="dt__title">
              <Icon name={resource.icon} size={15} />
              {resource.label}
              <span className="admin-dt-count">
                {loading ? "đang tải…" : `${rows.length} bản ghi`}
              </span>
            </span>
            <label className="admin-search admin-dt-search">
              <Icon name="search" size={17} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Tìm ${resource.label.toLowerCase()}…`}
                aria-label={`Tìm ${resource.label.toLowerCase()}`}
              />
            </label>
          </>
        }
        summary={(view, from, to) =>
          view.length
            ? `<b>${from}–${to}</b> / ${view.length} bản ghi`
            : `0 / ${rows.length} bản ghi`
        }
        onSelect={onSelected}
      >
        <div
          ref={bulkRef}
          className="dt-bulk"
          role="region"
          aria-label={`Thao tác với ${resource.label.toLowerCase()} đã chọn`}
        >
          <div className="cloth" aria-hidden="true">
            <canvas />
          </div>
          <div className="dt-bulk__body">
            <span
              ref={bulkCount}
              className="dt-bulk__count"
              aria-live="polite"
            />
            <button
              type="button"
              className="fui-btn fui-btn--danger fui-btn--sm"
              onClick={onBulkRemove}
            >
              <Icon name="trash" size={14} />
              Xoá đã chọn
            </button>
            <button
              type="button"
              className="fui-btn fui-btn--sm dt-bulk__close"
              aria-label="Bỏ chọn"
              onClick={() => table.current?.select([])}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>
      </DataTable>
    </div>
  );
}
