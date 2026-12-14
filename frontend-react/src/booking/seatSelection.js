import { MAX_SEATS_PER_BOOKING } from "../lib/domain.js";

// joinSeats đã sắp ghế theo hàng và số ghế. Giữ cả ghế bị khóa để
// tính tâm hàng đúng với vị trí các nút trên sơ đồ.
export function seatRows(seats) {
  const rows = new Map();
  for (const seat of seats) {
    if (!rows.has(seat.seatRow)) rows.set(seat.seatRow, []);
    rows.get(seat.seatRow).push(seat);
  }
  return [...rows.values()];
}

export function suggestSeats(rows, count) {
  if (!Number.isInteger(count) || count < 1 || count > MAX_SEATS_PER_BOOKING)
    return [];

  let best = [];
  let bestDistance = Infinity;
  rows.forEach((row, rowIndex) => {
    let run = 0;
    for (let i = 0; i < row.length; i++) {
      const seat = row[i];
      if (seat.status !== "AVAILABLE") {
        run = 0;
        continue;
      }
      if (run && Number(seat.seatNumber) !== Number(row[i - 1].seatNumber) + 1)
        run = 0;
      run++;
      if (run < count) continue;

      // Xét từng dãy đủ chỗ, ưu tiên tâm dãy gần giữa phòng nhất.
      const x = i - (count - 1) / 2 - (row.length - 1) / 2;
      const y = rowIndex - (rows.length - 1) / 2;
      const distance = x * x + y * y;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = row.slice(i - count + 1, i + 1);
      }
    }
  });
  return best;
}
