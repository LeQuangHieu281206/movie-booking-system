/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.gateway.security;

import org.springframework.http.HttpMethod;
import org.springframework.http.server.PathContainer;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

import java.util.List;
/**
 *
 * @author quanghieu
 */
final class GatewayAuthorizationRules {

    enum Access {
        PUBLIC,
        CUSTOMER,
        CUSTOMER_OR_ADMIN,
        ADMIN,
        INVALID
    }

    record Rule(HttpMethod method, PathPattern path, Access access) {
    }

    private static final PathPatternParser PARSER = new PathPatternParser();

    private static final List<Rule> RULES = List.of(
            rule(HttpMethod.OPTIONS, "/**", Access.PUBLIC),

            rule(null, "/api/auth/**", Access.PUBLIC),

            // Tài liệu API: Swagger UI và các spec gateway chuyển tiếp sang service.
            rule(null, "/swagger-ui.html", Access.PUBLIC),
            rule(null, "/swagger-ui/**", Access.PUBLIC),
            rule(null, "/webjars/**", Access.PUBLIC),
            rule(null, "/v3/api-docs", Access.PUBLIC),
            rule(null, "/v3/api-docs/**", Access.PUBLIC),
            rule(null, "/api-docs/**", Access.PUBLIC),

            rule(HttpMethod.GET, "/api/getMovies", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/searchMovies", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getMovieById", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getGenres", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getGenreById", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getShowtimes", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getShowtimeById", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getShowtimeSeats", Access.PUBLIC),

            rule(HttpMethod.GET, "/api/getCinemas", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getCinemaById", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getCities", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getCinemasByCity", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getRooms", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getRoomById", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getSeatsByRoomId", Access.PUBLIC),
            rule(HttpMethod.GET, "/api/getSeatById", Access.PUBLIC),

            rule(HttpMethod.POST, "/api/createMovie", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/updateMovie", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteMovie", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/setHotMovies", Access.ADMIN),
            rule(HttpMethod.POST, "/api/createGenre", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/updateGenre", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteGenre", Access.ADMIN),
            rule(HttpMethod.POST, "/api/createShowtime", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/updateShowtime", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteShowtime", Access.ADMIN),

            rule(HttpMethod.POST, "/api/createCinema", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/updateCinema", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteCinema", Access.ADMIN),
            rule(HttpMethod.POST, "/api/createRoom", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/updateRoom", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteRoom", Access.ADMIN),
            rule(HttpMethod.POST, "/api/createSeat", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/updateSeat", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteSeat", Access.ADMIN),

            rule(HttpMethod.GET, "/api/getUsers", Access.ADMIN),
            rule(HttpMethod.GET, "/api/getUserById", Access.ADMIN),
            rule(HttpMethod.POST, "/api/createUser", Access.ADMIN),
            rule(HttpMethod.PUT, "/api/updateUser", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteUser", Access.ADMIN),

            rule(null, "/api/users/**", Access.CUSTOMER_OR_ADMIN),

            rule(HttpMethod.POST, "/api/holdShowtimeSeat", Access.CUSTOMER_OR_ADMIN),
            rule(HttpMethod.POST, "/api/releaseShowtimeSeat", Access.CUSTOMER_OR_ADMIN),

            rule(HttpMethod.GET, "/api/getBookings", Access.ADMIN),
            rule(HttpMethod.GET, "/api/getBookingStats", Access.ADMIN),
            rule(HttpMethod.GET, "/api/getBookingById", Access.CUSTOMER_OR_ADMIN),
            rule(HttpMethod.GET, "/api/getBookingsByUserId", Access.CUSTOMER_OR_ADMIN),
            rule(HttpMethod.GET, "/api/getBookingsByShowtimeId", Access.ADMIN),
            // Quản trị viên không đặt vé; chỉ tài khoản khách hàng được tạo booking.
            rule(HttpMethod.POST, "/api/createBooking", Access.CUSTOMER),
            rule(HttpMethod.PUT, "/api/updateBooking", Access.CUSTOMER_OR_ADMIN),
            // Vé tiền mặt: chỉ quản trị viên xác nhận đã thu tiền tại quầy.
            rule(HttpMethod.POST, "/api/confirmCashPayment", Access.ADMIN),
            rule(HttpMethod.DELETE, "/api/deleteBooking", Access.CUSTOMER_OR_ADMIN),
            rule(HttpMethod.POST, "/api/createPayment", Access.CUSTOMER_OR_ADMIN),
            rule(HttpMethod.GET, "/api/getPayments/**", Access.CUSTOMER_OR_ADMIN),

            rule(HttpMethod.POST, "/api/sepayWebhook", Access.PUBLIC)
    );

    private GatewayAuthorizationRules() {
    }

    static Access requiredAccess(ServerHttpRequest request) {
        PathContainer path = canonicalPath(request.getURI().getRawPath());
        if (path == null) {
            return Access.INVALID;
        }

        HttpMethod method = request.getMethod();
        return RULES.stream()
                .filter(r -> r.method() == null || r.method().equals(method))
                .filter(r -> r.path().matches(path))
                .findFirst()
                .map(Rule::access)
                .orElse(Access.ADMIN);
    }

    static boolean allows(Access access, String role) {
        return switch (access) {
            case PUBLIC -> true;
            case CUSTOMER -> "CUSTOMER".equals(role);
            case CUSTOMER_OR_ADMIN -> "CUSTOMER".equals(role) || "ADMIN".equals(role);
            case ADMIN -> "ADMIN".equals(role);
            case INVALID -> false;
        };
    }

    private static PathContainer canonicalPath(String rawPath) {
        if (rawPath == null || rawPath.isEmpty() || rawPath.charAt(0) != '/') {
            return null;
        }
        if (rawPath.contains("//")
                || rawPath.indexOf('%') >= 0
                || rawPath.indexOf(';') >= 0
                || rawPath.indexOf('\\') >= 0) {
            return null;
        }
        if (!rawPath.chars().allMatch(c -> c >= 0x21 && c <= 0x7E)) {
            return null;
        }

        String path = rawPath.length() > 1 && rawPath.endsWith("/")
                ? rawPath.substring(0, rawPath.length() - 1)
                : rawPath;

        for (String segment : path.split("/", -1)) {
            if (".".equals(segment) || "..".equals(segment)) {
                return null;
            }
        }

        try {
            return PathContainer.parsePath(path);
        } catch (IllegalArgumentException ex) {
            return null;
        }
    }

    private static Rule rule(HttpMethod method, String pattern, Access access) {
        return new Rule(method, PARSER.parse(pattern), access);
    }
}
