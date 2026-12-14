import test from "node:test";
import assert from "node:assert/strict";
import { seatRows, suggestSeats } from "../src/booking/seatSelection.js";
import { MAX_SEATS_PER_BOOKING } from "../src/lib/domain.js";

function row(name, size, unavailable = {}) {
  return Array.from({ length: size }, (_, index) => ({
    seatRow: name,
    seatNumber: index + 1,
    label: `${name}${index + 1}`,
    status: unavailable[index + 1] || "AVAILABLE",
  }));
}

const labels = (seats, count) =>
  suggestSeats(seatRows(seats), count).map((seat) => seat.label);

test("Gợi ý ghế giữa hàng gần tâm phòng, không thay đổi sơ đồ", () => {
  const seats = [...row("A", 6), ...row("B", 6), ...row("C", 6)];
  const before = structuredClone(seats);
  assert.deepEqual(labels(seats, 2), ["B3", "B4"]);
  assert.deepEqual(labels(seats, 1), ["B3"]);
  assert.deepEqual(seats, before);
});

test("Không ghép qua ghế đang giữ, đã đặt hoặc có trạng thái lạ", () => {
  for (const status of ["HOLDING", "HELD", "BOOKED", "UNKNOWN"]) {
    const seats = row("A", 6, { 3: status });
    assert.deepEqual(labels(seats, 3), ["A4", "A5", "A6"]);
    assert.deepEqual(labels(seats, 4), []);
  }
});

test("Không nối dãy giữa hai hàng hoặc qua vị trí bị thiếu", () => {
  const seats = [...row("A", 4), ...row("B", 2)];
  seats.splice(2, 1);
  assert.deepEqual(labels(seats, 3), []);
  assert.deepEqual(labels(seats, 2), ["B1", "B2"]);
});

test("Dãy ghế liền nhau có thể kết thúc ở ghế cuối cùng", () => {
  const seats = row("AA", 12, { 9: "BOOKED", 5: "HOLDING", 3: "BOOKED" });
  assert.deepEqual(labels(seats.slice(7), 3), ["AA10", "AA11", "AA12"]);
});

test("Tôn trọng giới hạn số ghế mỗi đơn và xử lý phòng trống", () => {
  const seats = row("A", MAX_SEATS_PER_BOOKING + 1);
  for (const count of [0, -1, 1.5, NaN, MAX_SEATS_PER_BOOKING + 1])
    assert.deepEqual(labels(seats, count), []);
  assert.equal(
    labels(seats, MAX_SEATS_PER_BOOKING).length,
    MAX_SEATS_PER_BOOKING,
  );
  assert.deepEqual(labels([], 2), []);
});
