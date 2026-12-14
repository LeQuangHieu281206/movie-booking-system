import { joinSeats } from "../lib/domain.js";
import { readSession, refreshSession } from "./session.js";

/**
 * Thông điệp thân thiện theo mã HTTP. Chỉ dùng khi máy chủ không trả về message
 * tiếng Việt dùng được cho người dùng cuối.
 */
const FRIENDLY_STATUS_MESSAGES = {
  400: "Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.",
  401: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.",
  403: "Bạn không có quyền thực hiện thao tác này.",
  404: "Không tìm thấy nội dung bạn cần. Có thể mục này đã bị xoá.",
  408: "Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại.",
  409: "Thao tác chưa thể thực hiện vì dữ liệu vừa thay đổi. Vui lòng thử lại.",
  422: "Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại.",
  429: "Bạn thao tác hơi nhanh, vui lòng chờ vài giây rồi thử lại.",
};
const DEFAULT_SERVER_ERROR =
  "Hệ thống đang gặp sự cố. Vui lòng thử lại sau ít phút.";

// Chặn thông điệp kỹ thuật lọt ra giao diện (stack trace, tên class, tiếng Anh không dấu...).
function isTechnicalMessage(message) {
  return (
    !message ||
    /exception|springframework|java\.|sql|jdbc|stacktrace|undefined|null/i.test(
      message,
    ) ||
    // Message toàn ký tự ASCII là thông điệp kỹ thuật/mặc định của framework.
    /^[\x20-\x7E]+$/.test(message)
  );
}

function friendlyMessage(status, serverMessage) {
  const custom = typeof serverMessage === "string" ? serverMessage.trim() : "";
  if (custom && !isTechnicalMessage(custom)) return custom;
  if (status >= 500) {
    if (status === 502 || status === 503)
      return "Hệ thống đang khởi động hoặc bảo trì. Vui lòng thử lại sau ít phút.";
    if (status === 504)
      return "Máy chủ phản hồi quá lâu. Vui lòng thử lại sau ít phút.";
    return DEFAULT_SERVER_ERROR;
  }
  return FRIENDLY_STATUS_MESSAGES[status] || DEFAULT_SERVER_ERROR;
}

function buildError(status, serverMessage) {
  const error = new Error(friendlyMessage(status, serverMessage));
  error.status = status;
  return error;
}

export function createHttpClient(fetchImpl = globalThis.fetch) {
  async function send(path, { method = "GET", body, signal }, canRefresh) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) controller.abort();
    try {
      const token = readSession()?.accessToken;
      const response = await fetchImpl(`/api${path}`, {
        method,
        signal: controller.signal,
        headers: {
          ...(body === undefined
            ? {}
            : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      const text = await response.text();
      // Access token hết hạn (2 giờ): đổi bằng refresh token rồi gửi lại đúng một lần.
      if (
        response.status === 401 &&
        canRefresh &&
        !path.startsWith("/auth/") &&
        (await refreshSession(fetchImpl))?.accessToken
      )
        return send(path, { method, body, signal }, false);
      let data;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        // Một số API xoá trả text/plain thành công, không phải JSON.
        if (
          response.ok &&
          response.headers.get("content-type")?.includes("text/plain")
        )
          return text;
        // Máy chủ trả HTML/không phải JSON (ví dụ trang lỗi của proxy).
        throw buildError(response.status, null);
      }
      if (!response.ok || data?.success === false) {
        const details = data?.fieldErrors
          ? Object.values(data.fieldErrors).filter(Boolean).join(" ")
          : "";
        throw buildError(response.status, details || data?.message);
      }
      return data && typeof data.success === "boolean" && "data" in data
        ? data.data
        : data;
    } catch (error) {
      if (signal?.aborted)
        throw Object.assign(new Error("Đã hủy yêu cầu."), {
          name: "AbortError",
        });
      if (controller.signal.aborted)
        throw new Error(
          "Máy chủ phản hồi quá lâu. Vui lòng kiểm tra kết nối mạng và thử lại.",
        );
      if (error instanceof TypeError)
        throw new Error(
          "Không kết nối được máy chủ. Vui lòng kiểm tra mạng và thử lại sau ít phút.",
        );
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    }
  }
  return (path, options = {}) => send(path, options, true);
}

export function createLiveApi(request = createHttpClient()) {
  const list = async (path, options) => {
    const result = await request(path, options);
    if (!Array.isArray(result)) {
      // Lỗi hợp đồng API: không hiển thị chi tiết kỹ thuật cho người dùng.
      console.error(`API ${path} trả dữ liệu không phải danh sách`, result);
      throw new Error(
        "Dữ liệu tải về chưa đúng. Vui lòng thử lại hoặc tải lại trang.",
      );
    }
    return result;
  };
  const id = (value) => encodeURIComponent(value);
  // Một đoạn danh sách do server cắt theo offset/size: chỉ tải đúng phần sẽ hiện.
  const paged = async (path, options) => {
    const result = await request(path, options);
    if (!result || !Array.isArray(result.items) || !Number.isFinite(Number(result.total))) {
      console.error(`API ${path} trả dữ liệu phân trang không đúng`, result);
      throw new Error(
        "Dữ liệu tải về chưa đúng. Vui lòng thử lại hoặc tải lại trang.",
      );
    }
    return {
      items: result.items,
      total: Number(result.total),
      hasMore: Boolean(result.hasMore),
      offset: Number(result.offset) || 0,
    };
  };
  const pageQuery = (offset, size) =>
    `offset=${Math.max(Number(offset) || 0, 0)}&size=${Math.max(Number(size) || 0, 1)}`;
  return {
    movies: (options) => list("/getMovies", options),
    /** Một đoạn danh sách phim cho nút "xem thêm" (lọc ở server). */
    moviesPage: (
      { status, genreId, title, offset = 0, size = 12 } = {},
      options,
    ) => {
      const params = [
        status ? `status=${id(status)}` : "",
        genreId ? `genreIds=${id(genreId)}` : "",
        title ? `title=${id(title)}` : "",
        pageQuery(offset, size),
      ].filter(Boolean);
      return paged(`/getMovies?${params.join("&")}`, options);
    },
    movie: (movieId, options) =>
      request(`/getMovieById?id=${id(movieId)}`, options),
    genres: (options) => list("/getGenres", options),
    // Chỉ ADMIN. movieIds theo thứ tự hạng 1..5.
    setHotMovies: (movieIds) =>
      request("/setHotMovies", { method: "PUT", body: { movieIds } }),
    cinemas: (options) => list("/getCinemas", options),
    cities: (options) => list("/getCities", options),
    /** Một đoạn danh sách rạp cho nút "xem thêm" (lọc thành phố ở server). */
    cinemasPage: ({ city, offset = 0, size = 12 } = {}, options) => {
      const params = [
        city ? `city=${id(city)}` : "",
        pageQuery(offset, size),
      ].filter(Boolean);
      return paged(`/getCinemas?${params.join("&")}`, options);
    },
    showtimes: (movieId, options) =>
      list(`/getShowtimes${movieId ? `?movieId=${id(movieId)}` : ""}`, options),
    showtime: (showtimeId, options) =>
      request(`/getShowtimeById?id=${id(showtimeId)}`, options),
    async seats(show, options) {
      const [states, physical] = await Promise.all([
        list(`/getShowtimeSeats?showtimeId=${id(show.showtimeId)}`, options),
        list(`/getSeatsByRoomId?roomId=${id(show.roomId)}`, options),
      ]);
      return joinSeats(states, physical);
    },
    // Hồ sơ của chính mình (JWT). /getUserById chỉ dành cho ADMIN.
    me: (options) => request("/users/me", options),
    updateProfile: (body) =>
      request("/users/me", { method: "PUT", body }),
    changePassword: (body) =>
      request("/users/me/password", { method: "PUT", body }),
    bookings: (userId, options) =>
      list(`/getBookingsByUserId?userId=${id(userId)}`, options),
    /** Một đoạn vé của chính mình cho nút "xem thêm". */
    bookingsPage: (userId, { offset = 0, size = 12 } = {}, options) =>
      paged(
        `/getBookingsByUserId?userId=${id(userId)}&${pageQuery(offset, size)}`,
        options,
      ),
    booking: (bookingId, options) =>
      request(`/getBookingById?id=${id(bookingId)}`, options),
    // userId và tổng tiền do booking-service tự tính từ JWT và giá suất chiếu.
    createBooking: (body) =>
      request("/createBooking", { method: "POST", body }),
    cancel: (bookingId) =>
      request(`/updateBooking?id=${id(bookingId)}`, {
        method: "PUT",
        body: { status: "CANCELLED" },
      }),
    // Trả { qrUrl, message, bookingId, referenceCode, bankName, accountNumber, accountName } của SePay;
    // booking chỉ PAID sau khi webhook chuyển khoản về.
    createPayment: (bookingId) =>
      request("/createPayment", { method: "POST", body: { bookingId } }),
    // CRUD quản trị: gateway chỉ cho ADMIN gọi các endpoint này.
    admin: {
      get: (path, options) => request(path, options),
      list: (path, options) => list(path, options),
      create: (path, body) => request(path, { method: "POST", body }),
      update: (path, rowId, body) =>
        request(`${path}?id=${id(rowId)}`, { method: "PUT", body }),
      remove: (path, rowId) =>
        request(`${path}?id=${id(rowId)}`, { method: "DELETE" }),
    },
    // Lịch sử các lần giao dịch thanh toán của một booking (/api/getPayments/booking/{bookingId}).
    payments: (bookingId, options) =>
      list(`/getPayments/booking/${id(bookingId)}`, options),
  };
}

export function createApi() {
  return createLiveApi();
}
