#!/usr/bin/env python3
"""Sinh collection Postman cho bảng 6.4-b (Chương 6) từ một nguồn duy nhất.

Chạy: python3 postman/generate_collection.py
Kết quả:
  docs/api/postman-collection.json   — Collection Runner / Newman
  docs/api/postman-environment.json  — môi trường cần điền trước
  docs/report/test-case-api-report.md — bảng đối chiếu test case để điền kết quả
Nguồn bảng test case: postman/case_table.md

Quy ước dữ liệu:
- "setup" : script chạy trước request (Postman chạy folder-level prerequest trước
            request-level prerequest) để dựng dữ liệu và kiểm tra biến môi trường.
- "exec"  : các câu lệnh JS ghi kết quả kiểm thử (chạy sau khi nhận response).
- Mỗi request có thêm bước kiểm tra HTTP status mong đợi; sai thì dừng test case
  với thông báo rõ ràng thay vì báo đạt giả.
"""

import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, "docs", "api")
REPORT_DIR = os.path.join(ROOT, "docs", "report")
COLLECTION_NAME = "TTCSN Nhóm 8 — Chương 6: Kiểm thử API (bảng 6.4-b)"

# ============================================================================ JS helper

HELPERS = r'''
var env = function (name, fallback) {
    const value = pm.variables.get(name);
    return value === undefined || value === null || value === "" ? (fallback || "") : value;
};

var req = function (method, path, body, token, done) {
    const header = {};
    if (body !== null && body !== undefined) { header["Content-Type"] = "application/json"; }
    if (token) { header.Authorization = "Bearer " + token; }
    // Không dùng placeholder: newman không nạp biến collection vào pm.sendRequest.
    pm.sendRequest({
        url: env("baseUrl", "http://localhost:9080") + path, method: method, header: header,
        body: body === null || body === undefined ? undefined : { mode: "raw", raw: JSON.stringify(body) }
    }, function (err, res) {
        done(!err && res.code >= 200 && res.code < 300,
             err ? err.message : res.code + " " + res.text(), res);
    });
};

var call = function (method, path, body, done) {
    req(method, path, body, pm.collectionVariables.get("accessToken"), done);
};

/** Gọi webhook SePay kèm API key: thiếu key thì payment-service trả 401 khi đã cấu hình SEPAY_WEBHOOK_API_KEY. */
var webhook = function (body, done) {
    const header = { "Content-Type": "application/json" };
    const key = env("sepayWebhookApiKey");
    if (key) { header.Authorization = "Bearer " + key; }
    pm.sendRequest({
        url: env("baseUrl", "http://localhost:9080") + "/api/sepayWebhook", method: "POST", header: header,
        body: { mode: "raw", raw: JSON.stringify(body) }
    }, function (err, res) {
        done(!err && res.code >= 200 && res.code < 300,
             err ? err.message : res.code + " " + res.text(), res);
    });
};

var v = function (name) { return pm.collectionVariables.get(name); };
var num = function (name) { return Number(pm.collectionVariables.get(name)); };
var setv = function (name, value) { pm.collectionVariables.set(name, value); return value; };
var guard = function (condition, message) { if (!condition) { throw new Error(message); } };

var login = function (email, password, done) {
    if (!email || !password) { done(false, "thiếu email hoặc mật khẩu"); return; }
    req("POST", "/api/auth/login", { email: email, password: password }, null, function (ok, msg, res) {
        if (!ok) { done(false, "login trả " + msg); return; }
        done(true, res.json());
    });
};

/** Đọc claim userId trong JWT (không dùng atob vì newman không có sẵn). */
var tokenUserId = function (token) {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(Buffer.from(part, "base64").toString("utf8")).sub;
};

var useToken = function (token) {
    setv("accessToken", token);
    setv("userId", tokenUserId(token));
};

var loginMain = function (done) {
    login(env("customerEmail"), env("customerPassword"), function (ok, data) {
        if (ok) { useToken(data.accessToken); }
        done(ok, data);
    });
};

var loginAdmin = function (done) {
    login(env("adminEmail"), env("adminPassword"), function (ok, data) {
        if (ok) { setv("adminToken", data.accessToken); }
        done(ok, data);
    });
};

var loginCustomer2 = function (done) {
    login(env("customer2Email"), env("customer2Password"), function (ok, data) {
        if (ok) { setv("customer2Token", data.accessToken); }
        done(ok, data);
    });
};

var cachedShowtime = null, cachedSeats = null;

/** Lọc trong danh sách suất chiếu, chỉ giữ suất SCHEDULED sắp tới và nhớ đánh dấu trạng thái. */
var scanShowtimeCandidates = function (list, limit) {
    var now = Date.now() + 10 * 60 * 1000;
    return list.filter(function (s) {
        return s.status === "SCHEDULED" && s.basePrice > 0 && new Date(s.startTime).getTime() > now;
    }).sort(function (a, b) { return new Date(a.startTime) - new Date(b.startTime); }).slice(0, limit);
};

/** Chọn suất chiếu sắp tới đầu tiên còn >= 4 ghế trống (vài suất đầu có thể đã kín ghế). */
var findUsableShowtime = function (candidates, done, index) {
    const i = index || 0;
    guard(i < candidates.length, "Không có suất chiếu SCHEDULED nào còn 4 ghế trống");
    const show = candidates[i];
    req("GET", "/api/getShowtimeSeats?showtimeId=" + show.showtimeId, null, null, function (ok, msg, res) {
        const free = ok ? res.json().filter(function (s) { return s.status === "AVAILABLE"; }) : [];
        if (free.length < 4) { findUsableShowtime(candidates, done, i + 1); return; }
        setv("showtimeId", show.showtimeId);
        setv("basePrice", show.basePrice);
        pickSeatsFrom(res.json());
        done(show);
    });
};

/** Đăng nhập tài khoản chính nếu chưa có token. */
var ensureToken = function (done) {
    if (v("accessToken")) { done(); return; }
    loginMain(function (ok, data) {
        guard(ok, "Đăng nhập CUSTOMER thất bại: " + JSON.stringify(data));
        done();
    });
};

/**
 * Chọn suất chiếu + 4 ghế nếu chưa có (khi chạy lẻ một folder).
 * pm.sendRequest là bất đồng bộ nên mọi bước phải nối bằng callback.
 */
var ensureShowtime = function (done) {
    if (v("showtimeId") && v("seatIdA")) { done(); return; }
    req("GET", "/api/getShowtimes", null, null, function (ok, msg, res) {
        guard(ok, "Không đọc được danh sách suất chiếu: " + msg);
        const candidates = scanShowtimeCandidates(res.json(), 20);
        guard(candidates.length, "Không có suất chiếu SCHEDULED nào trong tương lai");
        findUsableShowtime(candidates, function () { done(); });
    });
};

/** Sơ đồ ghế hiện tại của suất chiếu đang dùng. */
var seatsState = function (done) {
    req("GET", "/api/getShowtimeSeats?showtimeId=" + v("showtimeId"), null, null, function (ok, msg, res) {
        done(ok ? res.json() : [], msg);
    });
};

var statusOf = function (list, seatId) {
    const seat = list.find(function (s) { return s.seatId === Number(seatId); });
    return seat ? seat.status : "MISSING";
};

/** Chọn 4 ghế AVAILABLE đầu tiên cho biến seatIdA..D. */
var pickSeatsFrom = function (list) {
    const ids = list.filter(function (s) { return s.status === "AVAILABLE"; })
        .slice(0, 4).map(function (s) { return s.seatId; });
    guard(ids.length === 4, "Suất " + v("showtimeId") + " chỉ còn " + ids.length + " ghế trống");
    ["seatIdA", "seatIdB", "seatIdC", "seatIdD"].forEach(function (k, i) { setv(k, ids[i]); });
};

var holdSeat = function (seatId, done) {
    req("POST", "/api/holdShowtimeSeat", { showtimeId: num("showtimeId"), seatId: Number(seatId) },
        v("accessToken"), done || function () {});
};

var releaseSeat = function (seatId, done) {
    req("POST", "/api/releaseShowtimeSeat", { showtimeId: num("showtimeId"), seatId: Number(seatId) },
        v("accessToken"), done || function () {});
};

/** Giữ ghế nếu đang trống; ghế đã bị giữ thì giữ nguyên trạng thái. */
var holdIfFree = function (seatId, done) {
    seatsState(function (list, msg) {
        guard(list.length, "Không đọc được sơ đồ ghế: " + msg);
        if (statusOf(list, seatId) === "AVAILABLE") { holdSeat(seatId, done); return; }
        done(true, "");
    });
};

/** Chuẩn bị ngữ cảnh chung: token, suất chiếu, và giữ các ghế cần cho test. */
var prepare = function (seatVars, done) {
    ensureToken(function () {
        ensureShowtime(function () {
            var left = seatVars.length;
            if (!left) { done(); return; }
            seatVars.forEach(function (k) {
                holdIfFree(v(k), function () { if (--left === 0) { done(); } });
            });
        });
    });
};

/** Ghế chưa nằm trong bộ A..D (vé PAID bị xoá để lại ghế BOOKED, không dùng chung). */
var pickExtraSeat = function (done) {
    seatsState(function (list, msg) {
        guard(list.length, "Không đọc được sơ đồ ghế: " + msg);
        const used = ["seatIdA", "seatIdB", "seatIdC", "seatIdD"].map(function (k) { return num(k); });
        const seat = list.filter(function (s) {
            return s.status === "AVAILABLE" && used.indexOf(s.seatId) < 0;
        })[0];
        guard(seat, "Suất chiếu này không còn ghế trống ngoài A..D — chạy lại PRE1 để đổi suất chiếu");
        setv("seatIdE", seat.seatId);
        done();
    });
};

var trackedBookings = function () {
    var raw = v("createdBookingIds");
    if (!raw) { return []; }
    try { return JSON.parse(raw); } catch (e) { return []; }
};
/** Ghi nhớ mọi vé do lần chạy này tạo ra để folder CLN xoá lại ở cuối. */
var trackBooking = function (id) {
    var list = trackedBookings();
    if (list.indexOf(Number(id)) < 0) { list.push(Number(id)); }
    setv("createdBookingIds", JSON.stringify(list));
};
var createBooking = function (seatVars, paymentMethod, done) {
    req("POST", "/api/createBooking",
        { showtimeId: num("showtimeId"),
          seatIds: seatVars.map(function (k) { return num(k); }),
          paymentMethod: paymentMethod },
        v("accessToken"), function (ok, msg, res) {
            if (ok) { setv("lastBookingId", res.json().bookingId); trackBooking(res.json().bookingId); }
            done(ok, msg, res);
        });
};

var lastBooking = function () { return num("lastBookingId"); };

var sepayTxnId = function () { return setv("sepayTxnId", 1000000 + Math.floor(Math.random() * 1900000000)); };

var sepayBody = function (txnId, amount, note, bookingId) {
    return { id: txnId, gateway: "Vietcombank", transactionDate: new Date().toISOString(),
             accountNumber: env("sepayAccountNumber", "9938668675"), transferAmount: amount,
             transferType: "in", content: "DH" + bookingId + " " + note, referenceCode: "FT" + txnId };
};

/** Gọi lại GET booking tới khi đạt predicate (event RabbitMQ là bất đồng bộ). */
var pollBooking = function (id, predicate, done, attempts) {
    let left = attempts === undefined ? 10 : attempts;
    (function tick() {
        req("GET", "/api/getBookingById?id=" + id, null, v("accessToken"), function (ok, msg, res) {
            const body = ok ? res.json() : null;
            if (body && predicate(body)) { done(body); return; }
            if (--left <= 0) { done(body); return; }
            setTimeout(tick, 500);
        });
    })();
};
'''

ADMIN_SETUP = r"""
if (!v("adminToken")) {
    guard(env("adminEmail") && env("adminPassword"),
        "SKIP: chưa điền adminEmail/adminPassword trong environment — bước này cần tài khoản ADMIN");
    loginAdmin(function (ok, data) { guard(ok, "Đăng nhập ADMIN thất bại: " + JSON.stringify(data)); });
}
"""

CUSTOMER2_SETUP = r"""
guard(env("customer2Email") && env("customer2Password") || v("customer2Token"),
    "SKIP: chưa điền customer2Email/customer2Password trong environment — bước này cần khách thứ hai");
if (!v("customer2Token")) {
    loginCustomer2(function (ok, data) { guard(ok, "Đăng nhập khách thứ hai thất bại: " + JSON.stringify(data)); });
}
"""


def login_request(prefix):
    return dict(
        method="POST", path="/api/auth/login", auth=None,
        setup='''
guard(env("customerEmail") && env("customerPassword"),
    "SKIP: chưa điền customerEmail/customerPassword trong environment (xem docs/api/postman-environment.json)");
''',
        body={"email": "{{customerEmail}}", "password": "{{customerPassword}}"},
        exec='''
pm.test("%s Đăng nhập trả 200", () => pm.expect(pm.response.code).to.equal(200));
const body = pm.response.json();
pm.test("%s Trả accessToken và refreshToken", function () {
    pm.expect(body.accessToken).to.be.a("string").and.not.empty;
    pm.expect(body.refreshToken).to.be.a("string").and.not.empty;
});
pm.test("%s Tài khoản là CUSTOMER (API đặt vé chỉ dành cho CUSTOMER)", () => pm.expect(body.user.role).to.equal("CUSTOMER"));
pm.test("%s Lưu token và userId cho các bước sau", function () {
    useToken(body.accessToken);
    pm.expect(pm.collectionVariables.get("userId")).to.be.a("string").and.not.empty;
});
''' % (prefix, prefix, prefix, prefix))


# ============================================================================ Test case

CASES = [
    dict(
        name="PRE0 - Đăng nhập tài khoản khách hàng", setup="",
        requests=[login_request("PRE0")],
    ),
    dict(
        name="PRE1 - Chọn suất chiếu và ghế trống", setup="",
        requests=[dict(
            method="GET", path="/api/getShowtimes", auth=None,
            exec='''
pm.test("PRE1 Danh sách suất chiếu trả 200", () => pm.expect(pm.response.code).to.equal(200));
// Dùng chính phản hồi vừa nhận: gọi lại /api/getShowtimes tốn ~28 MB và vượt hạn 30 giây
// của script Postman.
const candidates = scanShowtimeCandidates(pm.response.json(), 20);
pm.test("PRE1 Có suất chiếu SCHEDULED trong tương lai", function () {
    pm.expect(candidates, "không có suất chiếu SCHEDULED sắp tới").to.not.be.empty;
});
guard(candidates.length, "Không có suất chiếu SCHEDULED trong tương lai");
findUsableShowtime(candidates, function (show) {
    pm.test("PRE1 Chọn được 4 ghế AVAILABLE của suất chiếu", function () {
        pm.expect(show.showtimeId).to.be.a("number");
        pm.expect(Number(v("basePrice"))).to.be.above(0);
    });
    pm.test("PRE1 showtimeId, basePrice, seatIdA..D đã lưu", function () {
        ["seatIdA", "seatIdB", "seatIdC", "seatIdD"].forEach(function (k) {
            pm.expect(Number(v(k)), "thiếu " + k).to.be.a("number");
        });
    });
});
'''),
        ],
    ),
    dict(
        name="PRE2 - Đăng nhập tài khoản ADMIN", setup="",
        requests=[dict(
            method="POST", path="/api/auth/login", auth=None,
            setup='''
guard(env("adminEmail") && env("adminPassword"), "SKIP: chưa điền adminEmail/adminPassword trong environment");
''',
            body={"email": "{{adminEmail}}", "password": "{{adminPassword}}"},
            exec='''
pm.test("PRE2 ADMIN đăng nhập trả 200", () => pm.expect(pm.response.code).to.equal(200));
const body = pm.response.json();
pm.test("PRE2 Tài khoản có role ADMIN", () => pm.expect(body.user.role).to.equal("ADMIN"));
pm.test("PRE2 Lưu adminToken", function () {
    pm.collectionVariables.set("adminToken", body.accessToken);
    pm.expect(pm.collectionVariables.get("adminToken")).to.not.be.empty;
});
'''),
        ],
    ),
    dict(
        name="TC1 - Giữ ghế còn trống",
        setup='prepare([], function () {});',
        requests=[dict(
            method="POST", path="/api/holdShowtimeSeat",
            body={"showtimeId": "{{showtimeId}}", "seatId": "{{seatIdA}}"},
            exec='''
pm.test("TC1 Giữ ghế trả 200", () => pm.expect(pm.response.code).to.equal(200));
const body = pm.response.json();
pm.test("TC1 Ghế chuyển sang HOLDING", () => pm.expect(body.status).to.equal("HOLDING"));
pm.test("TC1 Hạn giữ khoảng 10 phút", function () {
    const ms = new Date(body.holdUntil).getTime() - Date.now();
    pm.expect(ms).to.be.above(8 * 60 * 1000);
    pm.expect(ms).to.be.below(11 * 60 * 1000);
});
'''),
        ],
    ),
    dict(
        name="TC2 - Chủ ghế tự nhả ghế của mình",
        setup='prepare(["seatIdA"], function () {});',
        requests=[dict(
            method="POST", path="/api/releaseShowtimeSeat",
            body={"showtimeId": "{{showtimeId}}", "seatId": "{{seatIdA}}"},
            exec='''
pm.test("TC2 Nhả ghế trả 200", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC2 Ghế về AVAILABLE", () => pm.expect(pm.response.json().status).to.equal("AVAILABLE"));
// Sơ đồ ghế là nguồn sự thật của khách khác: kiểm ngay sau khi nhả (không tách request
// riêng vì setup của folder sẽ giữ lại ghế vừa được nhả).
req("GET", "/api/getShowtimeSeats?showtimeId=" + v("showtimeId"), null, null, function (ok, msg, res) {
    const seat = ok ? res.json().find(function (s) { return s.seatId === num("seatIdA"); }) : null;
    pm.test("TC2 Sơ đồ ghế hiện AVAILABLE", function () {
        pm.expect(seat && seat.status, "không đọc được sơ đồ ghế: " + msg).to.equal("AVAILABLE");
    });
});
'''),
        ],
    ),
    dict(
        name="TC3 - Khách khác nhả ghế đang bị giữ",
        setup='prepare(["seatIdA"], function () {});' + CUSTOMER2_SETUP,
        requests=[dict(
            method="POST", path="/api/releaseShowtimeSeat", auth="customer2Token", expect=409,
            body={"showtimeId": "{{showtimeId}}", "seatId": "{{seatIdA}}"},
            exec='''
pm.test("TC3 Trả 409 Conflict", () => pm.expect(pm.response.code).to.equal(409));
pm.test("TC3 Thông báo ghế đang được người khác giữ", () => pm.expect(pm.response.text()).to.include("giữ"));
'''),
        dict(
            method="GET", path="/api/getShowtimeSeats", auth=None, query=[{"key": "showtimeId", "value": "{{showtimeId}}"}],
            exec='''
const seat = pm.response.json().find(function (s) { return s.seatId === num("seatIdA"); });
pm.test("TC3 Ghế vẫn HOLDING sau khi bị nhả hộ", () => pm.expect(seat.status).to.equal("HOLDING"));
'''),
        ],
    ),
    dict(
        name="TC4 - ADMIN nhả ghế của người khác",
        setup='''
prepare(["seatIdA"], function () {});
''' + ADMIN_SETUP,
        requests=[dict(
            method="POST", path="/api/releaseShowtimeSeat", auth="adminToken",
            body={"showtimeId": "{{showtimeId}}", "seatId": "{{seatIdA}}"},
            exec='''
pm.test("TC4 Admin nhả ghế trả 200", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC4 Ghế về AVAILABLE", () => pm.expect(pm.response.json().status).to.equal("AVAILABLE"));
'''),
        ],
    ),
    dict(
        name="TC5 - Sơ đồ ghế không lộ holdBy",
        setup='''
prepare(["seatIdB"], function () {});
''',
        requests=[dict(
            method="GET", path="/api/getShowtimeSeats", auth=None, query=[{"key": "showtimeId", "value": "{{showtimeId}}"}],
            exec='''
pm.test("TC5 Sơ đồ ghế trả 200", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC5 Phản hồi không chứa holdBy", () => pm.expect(pm.response.text()).to.not.include("holdBy"));
const seat = pm.response.json().find(function (s) { return s.seatId === num("seatIdB"); });
pm.test("TC5 Ghế đang giữ vẫn hiện HOLDING", () => pm.expect(seat && seat.status).to.equal("HOLDING"));
'''),
        ],
    ),
    dict(
        name="TC6 - Tạo vé: client gửi userId/totalAmount giả",
        setup='''
prepare([], function () {
    seatsState(function (list, msg) {
        guard(list.length, "Không đọc được sơ đồ ghế: " + msg);
        if (["AVAILABLE", "HOLDING"].indexOf(statusOf(list, v("seatIdC"))) < 0 ||
            ["AVAILABLE", "HOLDING"].indexOf(statusOf(list, v("seatIdD"))) < 0) { pickSeatsFrom(list); }
    });
});
''',
        requests=[dict(
            method="POST", path="/api/createBooking",
            body={"showtimeId": "{{showtimeId}}", "seatIds": ["{{seatIdC}}", "{{seatIdD}}"],
                  "paymentMethod": "BANK_TRANSFER", "userId": 999999, "totalAmount": 1},
            exec='''
pm.test("TC6 Tạo vé trả 200", () => pm.expect(pm.response.code).to.equal(200));
const body = pm.response.json();
pm.test("TC6 userId lấy từ token, bỏ qua 999999 trong body", () => pm.expect(body.userId).to.equal(num("userId")));
pm.test("TC6 totalAmount = basePrice x 2, bỏ qua 1 trong body", function () {
    pm.expect(Number(body.totalAmount)).to.equal(Number(pm.collectionVariables.get("basePrice")) * 2);
});
pm.test("TC6 Vé mới ở PENDING", () => pm.expect(body.status).to.equal("PENDING"));
pm.test("TC6 Lưu bookingId", function () {
    pm.collectionVariables.set("bookingId", body.bookingId);
    pm.expect(body.bookingId).to.be.a("number");
});
'''),
        ],
    ),
    dict(
        name="TC7 - Khách huỷ vé PENDING của mình",
        setup='guard(v("bookingId"), "Chưa có bookingId — chạy TC6 trước");',
        requests=[dict(
            method="PUT", path="/api/updateBooking", query=[{"key": "id", "value": "{{bookingId}}"}],
            body={"status": "CANCELLED"},
            exec='''
pm.test("TC7 Huỷ vé trả 200", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC7 Vé chuyển CANCELLED", () => pm.expect(pm.response.json().status).to.equal("CANCELLED"));
'''),
        dict(
            method="GET", path="/api/getShowtimeSeats", auth=None, query=[{"key": "showtimeId", "value": "{{showtimeId}}"}],
            exec='''
const ids = [num("seatIdC"), num("seatIdD")];
const seats = pm.response.json().filter(function (s) { return ids.indexOf(s.seatId) >= 0; });
pm.test("TC7 Hai ghế của vé đã huỷ được nhả", function () {
    pm.expect(seats).to.have.lengthOf(2);
    seats.forEach(function (s) { pm.expect(s.status).to.equal("AVAILABLE"); });
});
'''),
        ],
    ),
    dict(
        name="TC8 - Xoá vé PENDING -> ghế được nhả",
        setup='''
prepare(["seatIdC"], function () {
    createBooking(["seatIdC"], "BANK_TRANSFER", function (ok, msg) {
        guard(ok, "Không tạo được vé PENDING để xoá: " + msg);
        setv("bookingId", lastBooking());
    });
});
''',
        requests=[dict(
            method="DELETE", path="/api/deleteBooking", query=[{"key": "id", "value": "{{bookingId}}"}],
            exec='''
pm.test("TC8 Xoá vé PENDING trả 200", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC8 Thông điệp xoá thành công", () => pm.expect(pm.response.text()).to.include("Booking deleted successfully"));
// Đọc sơ đồ ghế ngay sau khi xoá: pm.sendRequest bất đồng bộ nhưng newman vẫn đợi và tính test.
req("GET", "/api/getShowtimeSeats?showtimeId=" + v("showtimeId"), null, null, function (ok, msg, res) {
    const seat = ok ? res.json().find(function (s) { return s.seatId === num("seatIdC"); }) : null;
    pm.test("TC8 Ghế của vé đã xoá về AVAILABLE", function () {
        pm.expect(seat && seat.status, "không đọc được sơ đồ ghế: " + msg).to.equal("AVAILABLE");
    });
});
'''),
        ],
    ),
    dict(
        name="TC8b - Xoá vé đã thanh toán không nhả ghế",
        # Vé PAID chỉ có được qua event thanh toán; dùng CASH + ADMIN xác nhận thu tiền để
        # không phải tạo bản ghi payments (xoá booking còn payments sẽ vướng FK).
        setup=ADMIN_SETUP + '''
prepare([], function () {
    // Ghế riêng: vé PAID bị xoá vẫn để lại ghế BOOKED nên không dùng chung ghế của test khác.
    pickExtraSeat(function () {
        createBooking(["seatIdE"], "CASH", function (ok, msg) {
            guard(ok, "Không tạo được vé tiền mặt để test xoá vé PAID: " + msg);
            setv("bookingId", lastBooking());
            req("POST", "/api/confirmCashPayment?id=" + v("bookingId"), null, v("adminToken"), function (ok2, msg2, res) {
                guard(ok2, "ADMIN xác nhận thu tiền thất bại: " + msg2);
                guard(res.json().status === "PAID", "Vé chưa chuyển PAID mà là " + res.json().status);
            });
        });
    });
});
''',
        requests=[dict(
            method="DELETE", path="/api/deleteBooking", query=[{"key": "id", "value": "{{bookingId}}"}],
            exec='''
pm.test("TC8b Xoá vé đã thanh toán trả 200", () => pm.expect(pm.response.code).to.equal(200));
// Chỉ vé PENDING mới nhả ghế khi xoá; vé PAID giữ nguyên ghế BOOKED của suất chiếu.
req("GET", "/api/getShowtimeSeats?showtimeId=" + v("showtimeId"), null, null, function (ok, msg, res) {
    const seat = ok ? res.json().find(function (s) { return s.seatId === num("seatIdE"); }) : null;
    pm.test("TC8b Ghế của vé PAID không bị nhả", function () {
        pm.expect(seat && seat.status, "không đọc được sơ đồ ghế: " + msg).to.not.equal("AVAILABLE");
    });
});
'''),
        ],
    ),
    dict(
        name="TC9 - Booking PENDING quá hạn -> EXPIRED và nhả ghế",
        # Đồng hồ 15 phút (expireStalePendingBookings) kiểm bằng unit test backend; ở đây đi
        # đúng nhánh chuyển trạng thái PENDING -> EXPIRED của API (chỉ ADMIN được phép).
        setup=ADMIN_SETUP + '''
prepare(["seatIdC"], function () {
    createBooking(["seatIdC"], "BANK_TRANSFER", function (ok, msg) {
        guard(ok, "Không tạo được vé PENDING để test hết hạn: " + msg);
        setv("bookingId", lastBooking());
    });
});
''',
        requests=[dict(
            method="PUT", path="/api/updateBooking", auth="adminToken",
            query=[{"key": "id", "value": "{{bookingId}}"}],
            body={"status": "EXPIRED"},
            exec='''
pm.test("TC9 Chuyển vé quá hạn sang EXPIRED trả 200", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC9 Vé ở trạng thái EXPIRED", () => pm.expect(pm.response.json().status).to.equal("EXPIRED"));
req("GET", "/api/getShowtimeSeats?showtimeId=" + v("showtimeId"), null, null, function (ok, msg, res) {
    const seat = ok ? res.json().find(function (s) { return s.seatId === num("seatIdC"); }) : null;
    pm.test("TC9 Ghế của vé hết hạn được nhả về AVAILABLE", function () {
        pm.expect(seat && seat.status, "không đọc được sơ đồ ghế: " + msg).to.equal("AVAILABLE");
    });
});
'''),
        ],
    ),
    dict(
        name="TC10 - Vé CASH không tự hết hạn",
        setup='''
prepare([], function () {
    seatsState(function (list, msg) {
        guard(list.length, "Không đọc được sơ đồ ghế: " + msg);
        if (statusOf(list, v("seatIdA")) !== "AVAILABLE") { pickSeatsFrom(list); }
        createBooking(["seatIdA"], "CASH", function (ok, msg2) {
            guard(ok, "Không tạo được vé tiền mặt: " + msg2);
            setv("bookingCashId", lastBooking());
        });
    });
});
''',
        requests=[dict(
            method="GET", path="/api/getBookingsByUserId",
            query=[{"key": "offset", "value": "0"}, {"key": "size", "value": "10"}],
            exec='''
pm.test("TC10 Danh sách vé trả 200", () => pm.expect(pm.response.code).to.equal(200));
const cash = pm.response.json().items.filter(function (b) { return b.bookingId === num("bookingCashId"); })[0];
pm.test("TC10 Vé tiền mặt vừa tạo vẫn PENDING, không bị tự hết hạn", function () {
    pm.expect(cash, "không thấy vé trong danh sách").to.not.be.undefined;
    pm.expect(cash.paymentMethod).to.equal("CASH");
    pm.expect(cash.status).to.equal("PENDING");
});
'''),
        ],
    ),
    dict(
        name="TC11 - Webhook SePay đúng tiền",
        setup='''
prepare(["seatIdC"], function () {
    createBooking(["seatIdC"], "BANK_TRANSFER", function (ok, msg) {
        guard(ok, "Không tạo được vé để thanh toán: " + msg);
        setv("bookingId", lastBooking());
        req("POST", "/api/createPayment", { bookingId: v("bookingId") }, v("accessToken"), function (ok2, msg2, res) {
            guard(ok2, "Không tạo được QR thanh toán: " + msg2);
            guard(res.json().referenceCode === "DH" + v("bookingId"), "Mã đối soát không đúng: " + res.json().referenceCode);
            // Vé 1 ghế: server tính totalAmount = basePrice x 1 nên số tiền phải chuyển = basePrice.
            setv("sepayAmount", num("basePrice"));
            sepayTxnId();
            // Dựng payload sau khi createBooking/createPayment xong: script setup chạy bất đồng bộ,
            // dựng ở ngoài callback sẽ lấy bookingId cũ của test case trước.
            setv("sepayPayload", JSON.stringify(sepayBody(num("sepayTxnId"), num("basePrice"), "thanh toan ve", v("bookingId"))));
        });
    });
});
''',
        requests=[dict(
            method="POST", path="/api/sepayWebhook", auth=None, sepay=True,
            body="{{sepayPayload}}",
            exec='''
pm.test("TC11 Webhook trả 200", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC11 Thông điệp xử lý thành công", () => pm.expect(pm.response.text()).to.include("thành công"));
pollBooking(v("bookingId"), function (b) { return b.status === "PAID"; }, function (b) {
    pm.test("TC11 Vé chuyển PAID sau event payment.completed", function () {
        pm.expect(b && b.status, "còn " + (b && b.status) + " — xem log booking-service").to.equal("PAID");
    });
});
'''),
        ],
    ),
    dict(
        name="TC12 - Webhook trùng provider_txn_id",
        setup='guard(v("sepayPayload"), "Chưa có payload webhook của TC11 — chạy TC11 trước");',
        requests=[dict(
            method="POST", path="/api/sepayWebhook", auth=None, sepay=True,
            body="{{sepayPayload}}",
            exec='''
pm.test("TC12 Webhook trùng trả 200 để SePay không retry", () => pm.expect(pm.response.code).to.equal(200));
pm.test("TC12 Không báo lỗi", () => pm.expect(pm.response.text()).to.not.include("lỗi"));
'''),
        ],
    ),
    dict(
        name="TC13 - Webhook giao dịch đầu tiên sai số tiền",
        setup='''
prepare(["seatIdD"], function () {
    createBooking(["seatIdD"], "BANK_TRANSFER", function (ok, msg) {
        guard(ok, "Không tạo được vé để test sai tiền: " + msg);
        setv("bookingId", lastBooking());
        req("POST", "/api/createPayment", { bookingId: v("bookingId") }, v("accessToken"), function (ok2, msg2) {
            guard(ok2, "Không tạo được QR thanh toán: " + msg2);
            sepayTxnId();
            webhook(sepayBody(num("sepayTxnId"), 5000, "chuyen thieu", v("bookingId")),
                function (ok3, msg3) { guard(ok3, "Webhook sai tiền phải trả 200: " + msg3); });
        });
    });
});
''',
        requests=[dict(
            method="GET", path="/api/getPayments/byBooking", query=[{"key": "bookingId", "value": "{{bookingId}}"}],
            exec='''
pm.test("TC13 Lịch sử có payment FAILED", function () {
    pm.expect(pm.response.code).to.equal(200);
    pm.expect(pm.response.json().some(function (p) { return p.status === "FAILED"; })).to.be.true;
});
pm.test("TC13 Không có payment SUCCESS cho giao dịch sai tiền", function () {
    pm.expect(pm.response.json().some(function (p) { return p.status === "SUCCESS"; })).to.be.false;
});
'''),
        ],
    ),
    dict(
        name="TC14 - Webhook giao dịch thứ hai đúng tiền -> PAID",
        setup='''
guard(v("bookingId") && v("sepayTxnId"), "Chưa có vé của TC13 — chạy TC13 trước");
webhook(sepayBody(num("sepayTxnId") + 1, num("basePrice"), "thanh toan bu", v("bookingId")),
    function (ok, msg) { guard(ok, "Webhook đúng tiền thất bại: " + msg); });
''',
        requests=[dict(
            method="GET", path="/api/getPayments/byBooking", query=[{"key": "bookingId", "value": "{{bookingId}}"}],
            exec='''
pm.test("TC14 Có payment SUCCESS cho giao dịch đúng tiền", function () {
    pm.expect(pm.response.code).to.equal(200);
    pm.expect(pm.response.json().some(function (p) { return p.status === "SUCCESS"; })).to.be.true;
});
'''),
        dict(
            method="GET", path="/api/getBookingById", query=[{"key": "id", "value": "{{bookingId}}"}],
            exec='''
pollBooking(v("bookingId"), function (b) { return b.status === "PAID"; }, function (b) {
    pm.test("TC14 Booking chuyển PAID", function () {
        pm.expect(b && b.status, "còn " + (b && b.status) + " — xem log booking-service").to.equal("PAID");
    });
});
'''),
        ],
    ),
    dict(
        name="TC15 - API Gateway: 401/403 và không bypass",
        setup="",
        requests=[dict(
            method="GET", path="/api/getBookingsByUserId", auth=None, expect=401,
            exec='''
pm.test("TC15 Thiếu token trả 401", () => pm.expect(pm.response.code).to.equal(401));
pm.test("TC15 Thông điệp yêu cầu đăng nhập", () => pm.expect(pm.response.text()).to.include("đăng nhập"));
'''),
        dict(
            method="GET", path="/api/getBookingById", auth=None, expect=401,
            query=[{"key": "id", "value": "1"}],
            header_override={"Authorization": "Bearer eyJhbGciOiJIUzI1NiJ9.invalid.signature"},
            exec='pm.test("TC15 Token sai chữ ký trả 401", () => pm.expect(pm.response.code).to.equal(401));',
        ),
        dict(
            method="GET", path="/api/getBookings", expect=403,
            exec='pm.test("TC15 CUSTOMER gọi API ADMIN bị chặn 403", () => pm.expect(pm.response.code).to.equal(403));',
        ),
        dict(
            method="GET", path="/api//getBookings/", auth=None, header_override={}, expect=[401, 403],
            exec='''
pm.test("TC15 Path biến thể không bypass được quyền ADMIN", function () {
    pm.expect([401, 403]).to.include(pm.response.code);
});
''',
        ),
        ],
    ),
    dict(
        name="TC16 - Frontend: gợi ý ghế liền nhau trên dữ liệu thật",
        setup='prepare([], function () {});',
        requests=[dict(
            method="GET", path="/api/getShowtimeSeats", auth=None, query=[{"key": "showtimeId", "value": "{{showtimeId}}"}],
            exec=open(os.path.join(HERE, "tc16_suggest_seats.js"), encoding="utf-8").read(),
        )],
    ),
    dict(
        name="CLN - Dọn dẹp dữ liệu kiểm thử",
        setup='''
// Bước cuối của bộ test: trả các ghế còn bị giữ và xoá mọi vé do lần chạy này tạo ra.
// Vé đã thanh toán (PAID) bị payments.booking_id FK chặn xoá -> đếm vào cleanupSkipped.
var releaseSeats = function (done) {
    var keys = ["seatIdA", "seatIdB", "seatIdC", "seatIdD", "seatIdE"];
    var left = keys.length, released = 0;
    if (!left) { setv("cleanupReleased", 0); done(); return; }
    keys.forEach(function (k) {
        var seatId = num(k);
        if (!seatId || !v("showtimeId")) {
            if (--left === 0) { setv("cleanupReleased", released); done(); }
            return;
        }
        req("POST", "/api/releaseShowtimeSeat",
            { showtimeId: num("showtimeId"), seatId: seatId }, v("accessToken"),
            function (ok) {
                if (ok) { released++; }
                if (--left === 0) { setv("cleanupReleased", released); done(); }
            });
    });
};
var deleteBookings = function (ids, done) {
    var left = ids.length, deleted = 0, skipped = 0;
    if (!left) { setv("cleanupDeleted", 0); setv("cleanupSkipped", 0); done(); return; }
    ids.forEach(function (id) {
        req("DELETE", "/api/deleteBooking?id=" + id, null, v("accessToken"), function (ok) {
            if (ok) { deleted++; } else { skipped++; }
            if (--left === 0) {
                setv("cleanupDeleted", deleted);
                setv("cleanupSkipped", skipped);
                setv("createdBookingIds", "[]");
                done();
            }
        });
    });
};
var runCleanup = function () {
    releaseSeats(function () { deleteBookings(trackedBookings(), function () { }); });
};
if (v("accessToken")) {
    runCleanup();
} else {
    guard(env("customerEmail") && env("customerPassword"),
        "SKIP: chưa có accessToken và chưa điền customerEmail/customerPassword trong environment");
    loginMain(function (ok, data) {
        guard(ok, "Đăng nhập để dọn dẹp thất bại: " + JSON.stringify(data));
        runCleanup();
    });
}
''',
        requests=[dict(
            method="GET", path="/api/getMovies", auth=None,
            exec='''
pm.test("CLN Dọn dẹp chạy xong", () => pm.expect(pm.response.code).to.equal(200));
pm.test("CLN Báo cáo số ghế đã trả và số vé đã xoá", function () {
    const released = v("cleanupReleased"), deleted = v("cleanupDeleted"), skipped = v("cleanupSkipped");
    pm.expect(released, "bước dọn dẹp chưa chạy").to.not.be.undefined;
    pm.expect(deleted, "bước dọn dẹp chưa chạy").to.not.be.undefined;
    console.log("CLN: đã trả " + released + " ghế, xoá " + deleted + " vé, bỏ qua " + skipped
        + " vé (đã xoá trước đó hoặc đã thanh toán nên không xoá được)");
});
'''),
        ],
    ),
]

COLLECTION_VARS = [
    "showtimeId", "basePrice", "seatIdA", "seatIdB", "seatIdC", "seatIdD", "seatIdE",
    "accessToken", "adminToken", "customer2Token", "userId",
    "bookingId", "bookingCashId", "lastBookingId", "sepayTxnId", "sepayAmount", "sepayPayload",
    "createdBookingIds", "cleanupReleased", "cleanupDeleted", "cleanupSkipped",
]

# Chạy riêng một folder: biến collection của lần chạy trước không còn, nên nạp lại giá trị mặc
# định (collection tự ghi lại sau mỗi request) để setup không phải đăng nhập/đọc suất chiếu lại.
COLLECTION_VARS_RESTORE = (
    "var saved = pm.collectionVariables.toObject(); "
    "Object.keys(saved).forEach(function (key) { if (saved[key]) { "
    "pm.collectionVariables.set(key, saved[key]); } });\n")


ENV = {
    "id": "c6-env-0006-4000-8000-000000000001",
    "name": "Chương 6 - local (gateway :9080)",
    "values": [
        {"key": "baseUrl", "value": "http://localhost:9080", "enabled": True},
        {"key": "customerEmail", "value": "", "enabled": True},
        {"key": "customerPassword", "value": "", "enabled": True},
        {"key": "adminEmail", "value": "", "enabled": True},
        {"key": "adminPassword", "value": "", "enabled": True},
        {"key": "customer2Email", "value": "", "enabled": True},
        {"key": "customer2Password", "value": "", "enabled": True},
        {"key": "sepayWebhookApiKey", "value": "", "enabled": True},
        {"key": "sepayAccountNumber", "value": "9938668675", "enabled": True},
    ],
    "_postman_variable_scope": "environment",
}


# ============================================================================ Builder


PM_RESPONSE = "pm.response.code"
PM_RESPONSE_SNIPPET = "pm.response.text().slice(0, 300)"

def js(code):
    """Chuẩn hoá mã JS thành một dòng duy nhất.

    Postman dựng lại mã script bằng `exec.join("\n")`; với mã nhiều dòng newman có thể
    sinh "SyntaxError in test-script", nên mỗi script chỉ giữ một phần tử.
    """
    return "\n".join(line for line in (l.rstrip() for l in code.strip("\n").splitlines()) if line.strip())


def event(listen, code):
    return {"listen": listen, "script": {"type": "text/javascript", "exec": [js(code)]}}


def build_item(case, request, index):
    headers = {"Content-Type": "application/json"}
    if request.get("header_override") is not None:
        headers = dict(request["header_override"])
    elif request.get("sepay"):
        headers["Authorization"] = "Bearer {{sepayWebhookApiKey}}"
    elif request.get("auth", "") is not None:
        # Mặc định gọi bằng token của khách hàng chính; "auth": None = endpoint công khai.
        headers["Authorization"] = "Bearer {{" + (request.get("auth") or "accessToken") + "}}"

    query = request.get("query", [])
    path = request["path"]
    url = {"host": ["{{baseUrl}}"], "path": [s for s in path.split("/") if s] or [""],
           "raw": "{{baseUrl}}" + path}
    if query:
        url["query"] = query
        url["raw"] += "?" + "&".join(q["key"] + "=" + q["value"] for q in query)

    item = {
        "name": case["name"] if index == 0 else case["name"] + " — bước " + str(index + 1),
        "request": {
            "method": request["method"],
            "header": [{"key": k, "value": val} for k, val in headers.items()],
            "url": url,
        },
        "response": [],
    }
    body = request.get("body")
    if body is not None:
        raw = body if isinstance(body, str) else json.dumps(body, ensure_ascii=False, indent=2)
        item["request"]["body"] = {"mode": "raw", "raw": raw}
        if not raw.startswith("{{="):
            item["request"]["body"]["options"] = {"raw": {"language": "json"}}

    setup = (case.get("setup") or "") + (request.get("setup") or "")
    pre = (HELPERS + setup).strip()
    expected = request.get("expect", 200)
    codes = expected if isinstance(expected, list) else [expected]
    label = case["name"].strip().replace('"', "'").replace("\\", "")
    status_check = ('if (![' + ", ".join(str(c) for c in codes) + '].includes(pm.response.code)) {'
                    + ' throw new Error("' + label + ': nhận HTTP " + ' + PM_RESPONSE
                    + ' + " — " + ' + PM_RESPONSE_SNIPPET + "); }")
    item["event"] = [
        # Nạp lại biến collection hiện có (chỉ khi chạy riêng một folder, biến của lần chạy trước
        # không còn) để setup không phải đăng nhập/đọc suất chiếu lại từ đầu.
        event("prerequest", COLLECTION_VARS_RESTORE + "\n" + pre),
        # Không chạy lại setup sau khi có response: setup tạo vé/xoá vé, chạy lần hai sẽ làm
        # hỏng dữ liệu mà chính test case vừa kiểm tra (ghế vừa được nhả lại bị giữ tiếp).
        # Postman dựng lại mã bằng exec.join("\n") và newman có thể báo SyntaxError với mã
        # nhiều dòng; vì vậy mỗi script giữ đúng một phần tử.
        event("test", HELPERS + (request.get("exec") or "") + "\n" + status_check),
    ]
    return item


def build():
    folders = []
    for case in CASES:
        # Mỗi test case là một folder thật (không nhét request vào folder): nếu một item vừa có
        # "request" vừa có "item", Postman coi script test của nó là script cấp folder và chạy
        # cho mọi request con.
        items = [build_item(case, r, i) for i, r in enumerate(case["requests"])]
        folders.append({"name": case["name"], "item": items})
    return folders


def main():
    collection = {
        "info": {
            "_postman_id": "c6a1e4f2-0006-4000-8000-000000000006",
            "name": COLLECTION_NAME,
            "description": open(os.path.join(HERE, "collection_description.md"), encoding="utf-8").read(),
            "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
        },
        "item": [{"name": "Chương 6", "item": build(),
                  "description": "Chạy theo đúng thứ tự PRE0 → TC16. Mỗi folder = 1 test case."}],
        "variable": [{"key": k, "value": ""} for k in COLLECTION_VARS],
    }
    with open(os.path.join(OUT, "postman-collection.json"), "w", encoding="utf-8") as f:
        json.dump(collection, f, ensure_ascii=False, indent=2)
        f.write("\n")
    # Không ghi đè environment đã có: người dùng điền email/mật khẩu thật vào đó.
    env_path = os.path.join(OUT, "postman-environment.json")
    if not os.path.exists(env_path):
        with open(env_path, "w", encoding="utf-8") as f:
            json.dump(ENV, f, ensure_ascii=False, indent=2)
            f.write("\n")

    table = open(os.path.join(HERE, "case_table.md"), encoding="utf-8").read().strip()
    with open(os.path.join(REPORT_DIR, "test-case-api-report.md"), "w", encoding="utf-8") as f:
        f.write("# Kết quả chạy Postman — Chương 6 (bảng 6.4-b)\n\n"
                "Cột **Thực tế** điền sau khi chạy Postman Runner / Newman.\n\n"
                + table.replace("| C6 |", "| C6 |") + "\n")
    print("Sinh xong:", ", ".join(sorted(os.listdir(OUT))))


if __name__ == "__main__":
    main()
