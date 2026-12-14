import React, { useEffect, useMemo, useState } from "react";
import { createApi, createHttpClient } from "./services/api.js";
import { createAuthService } from "./services/auth.js";
import { useLoad } from "./lib/useLoad.js";
import { isAdmin as hasAdminRole } from "./lib/domain.js";
import {
  profileNavigationTarget,
  resolveBookingMovie,
} from "./lib/catalog.js";
import { ErrorBox, Icon } from "./components/UI.jsx";
import { Home, MovieDetail } from "./pages/Catalog.jsx";
import { Cinemas, Showtimes } from "./pages/Venues.jsx";
import Booking from "./pages/Booking.jsx";
import Tickets from "./pages/Tickets.jsx";
import Auth from "./pages/Auth.jsx";
import Admin from "./pages/Admin.jsx";

const nav = [
  ["home", "Trang chủ"],
  ["showtimes", "Lịch chiếu"],
  ["cinemas", "Rạp chiếu"],
  ["tickets", "Vé của tôi"],
  ["auth", "Tài khoản"],
];
const adminLink = ["admin", "Quản trị"];
const readRoute = () => {
  const route = location.hash.slice(1);
  return nav.some(([key]) => key === route) || route === adminLink[0]
    ? route
    : "home";
};
const scrollBehavior = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ? "auto"
    : "smooth";
const readTheme = () =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";

function Workspace() {
  const api = useMemo(() => createApi(), []);
  const auth = useMemo(() => createAuthService(createHttpClient()), []);
  const [route, setRoute] = useState(readRoute),
    [movie, setMovie] = useState(null),
    [bookingMovie, setBookingMovie] = useState(null),
    [showtime, setShowtime] = useState(null);
  const [user, setUser] = useState(() => auth.restore()?.user || null),
    [userError, setUserError] = useState(""),
    [revision, setRevision] = useState(0);
  const [theme, setTheme] = useState(readTheme);
  const [schedule, setSchedule] = useState({
    movieId: "",
    cinemaId: "",
    key: 0,
  });
  // Chỉ lấy trang đầu của phim đang chiếu (đủ cho banner và ô chọn phim mặc
  // định), không kéo toàn bộ danh sách phim về ngay khi mở trang.
  const catalog = useLoad(
    async (options) => {
      const [page, genres] = await Promise.all([
        api.moviesPage({ status: "SHOWING", offset: 0, size: 8 }, options),
        api.genres(options),
      ]);
      return { movies: page.items, genres };
    },
    [api],
  );
  // Giữ nguyên tham chiếu giữa các lần render để effect của trang con không chạy lại.
  const movies = useMemo(() => catalog.data?.movies || [], [catalog.data]);
  const isAdmin = hasAdminRole(user?.role);
  const profileTarget = profileNavigationTarget(user);
  // Quản trị viên không đặt vé nên không có "Vé của tôi".
  const links = isAdmin
    ? [...nav.filter(([key]) => key !== "tickets"), adminLink]
    : nav;
  useEffect(() => {
    const change = () => {
      setRoute(readRoute());
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (isAdmin && route === "tickets") navigate("home");
  }, [isAdmin, route]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("cineroom-theme", theme);
    } catch {
      // localStorage có thể bị chặn ở chế độ riêng tư.
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#0f1012" : "#1d1d1f");
  }, [theme]);
  // Xác thực lại phiên đã lưu bằng JWT; token hết hạn được tự đổi bằng refresh token.
  useEffect(() => {
    if (!auth.restore()) return;
    let active = true;
    const controller = new AbortController();
    api
      .me({ signal: controller.signal })
      .then((profile) => active && setUser(profile))
      .catch((error) => {
        if (!active || error.name === "AbortError") return;
        if (error.status === 401 || error.status === 404) {
          auth.logout();
          setUser(null);
          setUserError("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
        } else setUserError("Chưa tải lại được hồ sơ của bạn. Vui lòng thử lại sau ít phút.");
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [api, auth]);
  function setProfile(customer) {
    setUser(customer);
    setUserError("");
  }
  function logout() {
    auth.logout();
    setUser(null);
    setUserError("");
    navigate("home");
  }
  function navigate(next) {
    setRoute(next);
    location.hash = next;
    window.scrollTo({ top: 0, behavior: scrollBehavior() });
  }
  function openSchedule(movieId = "", cinemaId = "") {
    setSchedule((value) => ({ movieId, cinemaId, key: value.key + 1 }));
    navigate("showtimes");
  }
  function selectShowtime(show, chosenMovie = null) {
    setBookingMovie(chosenMovie || movie);
    setMovie(null);
    setShowtime(show);
  }
  function closeBooking() {
    setShowtime(null);
    setBookingMovie(null);
    setRevision((value) => value + 1);
  }
  function goLogin() {
    setShowtime(null);
    setBookingMovie(null);
    navigate("auth");
  }
  return (
    <>
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main-content")?.focus();
        }}
      >
        Bỏ qua điều hướng
      </a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#home" aria-label="CineRoom trang chủ">
            CINE<span>ROOM</span>
            <Icon name="ticket" size={23} />
          </a>
          <nav aria-label="Điều hướng chính">
            {links.map(([key, label]) => (
              <a
                key={key}
                href={`#${key}`}
                aria-current={route === key ? "page" : undefined}
                className={route === key ? "active" : ""}
                onClick={() =>
                  key === "showtimes" &&
                  setSchedule((value) => ({
                    movieId: "",
                    cinemaId: "",
                    key: value.key + 1,
                  }))
                }
              >
                {label}
              </a>
            ))}
          </nav>
          <div className="header-actions">
            <button
              className="theme-toggle"
              type="button"
              aria-label={
                theme === "dark"
                  ? "Chuyển sang giao diện sáng"
                  : "Chuyển sang giao diện tối"
              }
              aria-pressed={theme === "dark"}
              onClick={() =>
                setTheme((current) => (current === "dark" ? "light" : "dark"))
              }
            >
              <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
            </button>
            {user ? (
              <>
                <button
                  className="profile-button"
                  aria-label={profileTarget.label}
                  onClick={() => navigate(profileTarget.route)}
                >
                  <Icon name="user" size={18} />
                  <span>{user.fullName.split(" ").at(-1)}</span>
                </button>
                <button
                  className="profile-button"
                  aria-label="Đăng xuất"
                  onClick={logout}
                >
                  <Icon name="close" size={16} />
                  <span>Đăng xuất</span>
                </button>
              </>
            ) : (
              <button
                className="profile-button"
                aria-label="Đăng nhập hoặc đăng ký"
                onClick={() => navigate("auth")}
              >
                <Icon name="user" size={16} />
                <span>Đăng nhập</span>
              </button>
            )}
          </div>
        </div>
      </header>
      {userError && (
        <div className="container">
          <ErrorBox message={userError} />
        </div>
      )}
      <main id="main-content" key={route} className="page-enter" tabIndex={-1}>
        {route === "home" && (
          <Home
            api={api}
            catalog={catalog}
            onMovie={setMovie}
            onNavigate={navigate}
            onSchedule={openSchedule}
          />
        )}
        {route === "showtimes" && (
          <Showtimes
            key={schedule.key}
            api={api}
            movies={movies}
            initialMovieId={schedule.movieId}
            initialCinemaId={schedule.cinemaId}
            onSelect={selectShowtime}
          />
        )}
        {route === "cinemas" && <Cinemas api={api} onSchedule={openSchedule} />}
        {route === "auth" && (
          <Auth
            auth={auth}
            api={api}
            user={user}
            onUser={setProfile}
            onDone={() => navigate("home")}
          />
        )}
        {route === "tickets" && (
          <Tickets
            api={api}
            user={user}
            onLogin={goLogin}
            movies={movies}
            revision={revision}
          />
        )}
        {route === "admin" && (
          <Admin
            api={api}
            user={user}
            onLogin={() => navigate("auth")}
            onHome={() => navigate("home")}
          />
        )}
      </main>
      <footer>
        <div className="container footer-inner">
          <div>
            <a className="brand" href="#home">
              CINE<span>ROOM</span>
              <Icon name="ticket" size={22} />
            </a>
          </div>
          <div className="footer-links">
            <a href="#home">Khám phá phim</a>
            <a href="#cinemas">Hệ thống rạp</a>
            {!isAdmin && <a href="#tickets">Vé của tôi</a>}
          </div>
        </div>
        <div className="container footer-bottom">
          <span>© 2026 CineRoom</span>
          <span>Để mỗi bộ phim là một trải nghiệm.</span>
        </div>
      </footer>
      {movie && (
        <MovieDetail
          movie={movie}
          api={api}
          onClose={() => setMovie(null)}
          onSelect={selectShowtime}
        />
      )}
      {showtime && (
        <Booking
          key={showtime.showtimeId}
          api={api}
          showtimeId={showtime.showtimeId}
          movie={resolveBookingMovie({
            selectedMovie: bookingMovie,
            movies,
            showtime,
          })}
          user={user}
          onLogin={goLogin}
          onClose={closeBooking}
          onTickets={() => {
            closeBooking();
            navigate("tickets");
          }}
        />
      )}
    </>
  );
}

export default function App() {
  return <Workspace />;
}
