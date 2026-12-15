// TC16 — Chạy lại hàm gợi ý ghế của frontend (frontend-react/src/booking/seatSelection.js)
// trên dữ liệu ghế thật trả về từ movie-service qua gateway.
// Giữ đúng thuật toán: gom theo hàng, chỉ nối ghế AVAILABLE liền kề cùng hàng,
// chọn dãy gần tâm phòng nhất.

const MAX_SEATS_PER_BOOKING = Number(pm.collectionVariables.get("maxSeatsPerBooking") || 8);

function seatRows(seats) {
    const rows = new Map();
    for (const seat of seats) {
        if (!rows.has(seat.seatRow)) { rows.set(seat.seatRow, []); }
        rows.get(seat.seatRow).push(seat);
    }
    return [...rows.values()];
}

function suggestSeats(rows, count) {
    if (!Number.isInteger(count) || count < 1 || count > MAX_SEATS_PER_BOOKING) { return []; }
    let best = [];
    let bestDistance = Infinity;
    rows.forEach(function (row, rowIndex) {
        let run = 0;
        for (let i = 0; i < row.length; i++) {
            const seat = row[i];
            if (seat.status !== "AVAILABLE") { run = 0; continue; }
            if (run && Number(seat.seatNumber) !== Number(row[i - 1].seatNumber) + 1) { run = 0; }
            run++;
            if (run < count) { continue; }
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

pm.test("TC16 [16] Sơ đồ ghế trả 200, trạng thái thuộc AVAILABLE/HOLDING/BOOKED", function () {
    pm.expect(pm.response.code).to.equal(200);
    const seats = pm.response.json();
    pm.expect(seats).to.be.an("array").that.is.not.empty;
    seats.forEach(function (s) { pm.expect(["AVAILABLE", "HOLDING", "BOOKED"]).to.include(s.status); });
});

pm.test("TC16 [16] Gợi ý 2 ghế liền nhau, cùng hàng, đều AVAILABLE", function () {
    const picked = suggestSeats(seatRows(pm.response.json()), 2);
    pm.expect(picked).to.have.lengthOf(2);
    pm.expect(picked[0].seatRow).to.equal(picked[1].seatRow);
    pm.expect(Number(picked[1].seatNumber)).to.equal(Number(picked[0].seatNumber) + 1);
    picked.forEach(function (s) { pm.expect(s.status).to.equal("AVAILABLE"); });
});

pm.test("TC16 [16] Không ghép dãy qua ghế đang giữ/đã đặt", function () {
    const seats = pm.response.json();
    const picked = suggestSeats(seatRows(seats), 3);
    if (picked.length === 0) { return; } // phòng không còn 3 ghế liền nhau
    const blocked = new Set(seats.filter(function (s) { return s.status !== "AVAILABLE"; })
        .map(function (s) { return s.seatRow + "-" + s.seatNumber; }));
    const between = [];
    for (let n = Number(picked[0].seatNumber); n <= Number(picked[2].seatNumber); n++) {
        between.push(picked[0].seatRow + "-" + n);
    }
    pm.expect(between.filter(function (k) { return blocked.has(k); })).to.have.lengthOf(0);
});
