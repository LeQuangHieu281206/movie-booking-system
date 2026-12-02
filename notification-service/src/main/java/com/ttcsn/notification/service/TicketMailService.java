package com.ttcsn.notification.service;

import com.ttcsn.common.dto.UserContact;
import com.ttcsn.common.event.PaymentCompletedEvent;
import com.ttcsn.notification.client.BookingClient;
import com.ttcsn.notification.client.MovieClient;
import com.ttcsn.notification.client.ShowtimeClient;
import com.ttcsn.notification.client.UserClient;
import com.ttcsn.notification.dto.BookingContact;
import com.ttcsn.notification.dto.MovieContact;
import com.ttcsn.notification.dto.ShowtimeContact;

import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;

/**
 * Email xác nhận vé sau thanh toán. Hai nội dung riêng biệt:
 * - BANK_TRANSFER: đã nhận tiền qua chuyển khoản, khách không thanh toán lại.
 * - CASH: quầy đã thu tiền mặt, khách cầm email/mã đơn ra quầy nhận vé giấy.
 *
 * Toàn bộ thông tin phụ (phim, rạp, phòng, ghế) lấy best-effort từ các service
 * khác: thiếu field nào thì ẩn dòng đó, không được làm mất email.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TicketMailService {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");

    // Tham số HTML: %1$s preheader, %2$s tiêu đề, %3$s tên khách, %4$s đoạn mở đầu,
    // %5$s bảng thông tin vé, %6$s hướng dẫn nhận vé, %7$s khối hỗ trợ, %8$d năm.
    // %% trong CSS để .formatted() không hiểu là format spec.
    private static final String HTML_TEMPLATE = """
            <!DOCTYPE html>
            <html lang="vi">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta http-equiv="X-UA-Compatible" content="IE=edge">
            <title>%2$s</title>
            <style>
            @media only screen and (max-width:600px){
              .wrap{padding:20px 16px !important;}
              .title{font-size:20px !important;}
              .body{font-size:14px !important;}
              .cell{padding:10px 12px !important;}
            }
            </style>
            </head>
            <body style="margin:0;padding:0;background-color:#f5f5f7;">
            <div style="display:none;max-height:0;overflow:hidden;font-size:1px;line-height:1px;color:#f5f5f7;">%1$s</div>
            <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f5f5f7;">
            <tr><td align="center" style="padding:24px 12px;">
            <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;background-color:#ffffff;border-radius:12px;">
            <tr><td class="wrap" style="padding:32px 36px 8px 36px;font-family:Arial,Helvetica,sans-serif;">
            <span style="font-size:20px;font-weight:bold;letter-spacing:1px;color:#0b6b57;">CineRoom</span>
            </td></tr>
            <tr><td class="wrap" style="padding:16px 36px 8px 36px;font-family:Arial,Helvetica,sans-serif;">
            <h1 class="title" style="margin:0 0 16px 0;font-size:24px;line-height:1.3;font-weight:bold;color:#1d1d1f;">%2$s</h1>
            <p class="body" style="margin:0 0 12px 0;font-size:15px;line-height:1.6;color:#1d1d1f;">Xin chào %3$s,</p>
            <p class="body" style="margin:0 0 20px 0;font-size:15px;line-height:1.6;color:#1d1d1f;">%4$s</p>
            </td></tr>
            <tr><td class="wrap" style="padding:0 36px 8px 36px;font-family:Arial,Helvetica,sans-serif;">
            <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #d2d2d7;border-radius:8px;border-collapse:separate;">
            %5$s
            </table>
            </td></tr>
            <tr><td class="wrap" style="padding:24px 36px 8px 36px;font-family:Arial,Helvetica,sans-serif;">
            %6$s
            </td></tr>
            <tr><td class="wrap" style="padding:8px 36px 32px 36px;font-family:Arial,Helvetica,sans-serif;">
            <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-top:1px solid #e5e5ea;padding-top:16px;font-size:13px;line-height:1.6;color:#515154;">
            <p style="margin:0 0 8px 0;font-size:13px;line-height:1.6;color:#515154;">Nếu không thấy email trong hộp thư đến, hãy kiểm tra mục Spam hoặc Quảng cáo.</p>
            %7$s
            <p style="margin:0;font-size:13px;line-height:1.6;color:#8e8e93;">Bạn nhận email này vì đã thanh toán đơn đặt vé trên CineRoom. Đây là email gửi tự động, vui lòng không trả lời.</p>
            <p style="margin:8px 0 0 0;font-size:13px;line-height:1.6;color:#8e8e93;">&copy; %8$d CineRoom</p>
            </td></tr></table>
            </td></tr>
            </table>
            </td></tr>
            </table>
            </body>
            </html>
            """;

    // Tham số text: %1$s tiêu đề, %2$s tên khách, %3$s mở đầu, %4$s bảng thông tin,
    // %5$s hướng dẫn, %6$s hỗ trợ, %7$d năm.
    private static final String TEXT_TEMPLATE = """
            CineRoom - %1$s

            Xin chào %2$s,

            %3$s

            Tóm tắt vé
            %4$s

            %5$s
            Nếu không thấy email trong hộp thư đến, hãy kiểm tra mục Spam hoặc Quảng cáo.
            %6$s

            --
            Bạn nhận email này vì đã thanh toán đơn đặt vé trên CineRoom. Đây là email gửi tự động, vui lòng không trả lời.
            (c) %7$d CineRoom
            """;

    private final UserClient userClient;
    private final BookingClient bookingClient;
    private final ShowtimeClient showtimeClient;
    private final MovieClient movieClient;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${notification.mail.enabled:true}")
    private boolean enabled;

    @Value("${notification.mail.from:no-reply@cineroom.local}")
    private String from;

    @Value("${notification.mail.from-name:CineRoom}")
    private String fromName;

    @Value("${notification.mail.support-contact:}")
    private String supportContact;

    /**
     * Gửi vé cho người đặt. Không ném exception ra ngoài: mail lỗi chỉ ghi log,
     * event RabbitMQ vẫn được coi là xử lý xong để tránh redelivery vô hạn.
     */
    public void sendTicket(PaymentCompletedEvent event) {
        if (!enabled) {
            log.info("[notification-service] MAIL_ENABLED=false — bỏ qua gửi email booking #{}", event.bookingId());
            return;
        }
        if (mailHost == null || mailHost.isBlank()) {
            log.warn("[notification-service] Chưa cấu hình MAIL_HOST — không gửi được email booking #{}. "
                    + "Đặt MAIL_HOST/MAIL_PORT/MAIL_USERNAME/MAIL_PASSWORD trong .env để bật gửi mail thật.",
                    event.bookingId());
            return;
        }
        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            log.warn("[notification-service] Không có JavaMailSender — bỏ qua email booking #{}", event.bookingId());
            return;
        }

        UserContact contact;
        try {
            contact = userClient.getContact(event.userId());
        } catch (RuntimeException ex) {
            log.warn("[notification-service] Không lấy được email của userId={} (booking #{}): {}",
                    event.userId(), event.bookingId(), ex.getMessage());
            return;
        }
        if (contact == null || contact.email() == null || contact.email().isBlank()) {
            log.warn("[notification-service] userId={} không có email — bỏ qua booking #{}",
                    event.userId(), event.bookingId());
            return;
        }

        TicketDetails details = loadDetails(event);
        String subject = subjectFor(event, details);
        try {
            MimeMessage message = mailSender.createMimeMessage();
            // multipart = true để gửi song song bản HTML và bản plain-text (multipart/alternative).
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from, fromName);
            helper.setTo(contact.email());
            helper.setSubject(subject);
            helper.setText(buildText(contact, event, details), buildHtml(contact, event, details));
            mailSender.send(message);
            log.info("[notification-service] Đã gửi email vé ({}) tới {} (booking #{}, userId={})",
                    methodLabel(event), contact.email(), event.bookingId(), event.userId());
        } catch (Exception ex) {
            log.error("[notification-service] Gửi email vé thất bại cho booking #{}: {}",
                    event.bookingId(), ex.getMessage(), ex);
        }
    }

    /** Thông tin vé để in trong email. Field nào null/rỗng thì email ẩn dòng đó. */
    record TicketDetails(
            String bookingCode,
            String movieTitle,
            String cinemaName,
            String roomName,
            OffsetDateTime startTime,
            List<String> seatLabels
    ) {
        static TicketDetails empty() {
            return new TicketDetails(null, null, null, null, null, List.of());
        }
    }

    /**
     * Lấy chi tiết vé từ các service khác. Đây chỉ là phần làm đẹp email nên
     * mọi lỗi đều bỏ qua: mail vẫn gửi với những gì đã có trong event.
     */
    private TicketDetails loadDetails(PaymentCompletedEvent event) {
        String bookingCode = event.bookingCode();
        List<String> seats = List.of();
        Long showtimeId = null;
        try {
            BookingContact booking = bookingClient.getBooking(event.bookingId());
            if (booking != null) {
                if (booking.bookingCode() != null && !booking.bookingCode().isBlank()) {
                    bookingCode = booking.bookingCode();
                }
                if (booking.seatLabels() != null) {
                    seats = booking.seatLabels();
                }
                showtimeId = booking.showtimeId();
            }
        } catch (RuntimeException ex) {
            log.debug("[notification-service] Không đọc được chi tiết vé #{}: {}",
                    event.bookingId(), ex.getMessage());
        }

        String movieTitle = null;
        String cinemaName = null;
        String roomName = null;
        OffsetDateTime startTime = null;
        if (showtimeId != null) {
            Long movieId = null;
            try {
                ShowtimeContact show = showtimeClient.getShowtime(showtimeId);
                if (show != null) {
                    cinemaName = show.cinemaName();
                    roomName = show.roomName();
                    startTime = show.startTime();
                    movieId = show.movieId();
                }
            } catch (RuntimeException ex) {
                log.debug("[notification-service] Không đọc được suất chiếu #{}: {}", showtimeId, ex.getMessage());
            }
            if (movieId != null) {
                try {
                    MovieContact movie = movieClient.getMovie(movieId);
                    if (movie != null) {
                        movieTitle = movie.title();
                    }
                } catch (RuntimeException ex) {
                    log.debug("[notification-service] Không đọc được phim #{}: {}", movieId, ex.getMessage());
                }
            }
        }
        return new TicketDetails(bookingCode, movieTitle, cinemaName, roomName, startTime, seats);
    }

    private static String subjectFor(PaymentCompletedEvent event, TicketDetails details) {
        String code = orderCode(event, details);
        if (event.isCash()) {
            return "CineRoom xác nhận thanh toán tiền mặt — vé " + code;
        }
        if (event.isBankTransfer()) {
            return "CineRoom xác nhận thanh toán chuyển khoản — vé " + code;
        }
        // Message cũ không mang paymentMethod: giữ câu trung tính.
        return "CineRoom xác nhận thanh toán — vé " + code;
    }

    private static String heading(PaymentCompletedEvent event) {
        if (event.isCash()) {
            return "Vé đã được thanh toán tiền mặt";
        }
        if (event.isBankTransfer()) {
            return "Đã nhận thanh toán chuyển khoản";
        }
        return "Đã nhận thanh toán";
    }

    private static String intro(PaymentCompletedEvent event, TicketDetails details) {
        String amount = formatVnd(event.amount());
        String paidAt = formatPaidAt(event);
        if (event.isCash()) {
            return "CineRoom đã thu " + amount + " tiền mặt tại quầy cho đơn đặt vé của bạn. "
                    + "Vé đã được xác nhận và giữ đúng chỗ — bạn không cần chuyển khoản thêm.";
        }
        if (event.isBankTransfer()) {
            return "CineRoom đã nhận " + amount + " qua chuyển khoản cho đơn đặt vé của bạn lúc " + paidAt + ". "
                    + "Vé đã được xác nhận — bạn không cần thanh toán lại.";
        }
        return "CineRoom đã nhận " + amount + " cho đơn đặt vé của bạn lúc " + paidAt + ".";
    }

    private static String methodLabel(PaymentCompletedEvent event) {
        if (event.isCash()) {
            return "tiền mặt tại quầy";
        }
        if (event.isBankTransfer()) {
            return "chuyển khoản";
        }
        return "chưa xác định";
    }

    private static List<String> guideLines(PaymentCompletedEvent event, TicketDetails details) {
        String code = orderCode(event, details);
        if (event.isCash()) {
            return List.of(
                    "Xuất trình email này hoặc mã đơn " + code + " tại quầy vé để nhận vé giấy.",
                    "Vui lòng có mặt trước giờ chiếu 15 phút.",
                    "Nếu bạn đã nhận vé tại quầy, hãy bỏ qua email này.");
        }
        return List.of(
                "Mang email này hoặc mã đơn " + code + " đến quầy vé để nhận vé.",
                "Vui lòng có mặt trước giờ chiếu 15 phút.");
    }

    private static String guideTitle(PaymentCompletedEvent event) {
        return event.isCash() ? "Nhận vé tại quầy" : "Nhận vé";
    }

    /** Mã đơn khách đọc tại quầy; event cũ không có mã nên dùng số booking. */
    private static String orderCode(PaymentCompletedEvent event, TicketDetails details) {
        String code = details == null ? null : details.bookingCode();
        return code == null || code.isBlank() ? "#" + event.bookingId() : code;
    }

    String buildHtml(UserContact contact, PaymentCompletedEvent event, TicketDetails details) {
        StringBuilder rows = new StringBuilder();
        appendRow(rows, "Mã đơn", escapeHtml(orderCode(event, details)));
        appendRow(rows, "Phim", escapeHtmlOrNull(details.movieTitle()));
        appendRow(rows, "Rạp", escapeHtmlOrNull(details.cinemaName()));
        appendRow(rows, "Phòng", escapeHtmlOrNull(details.roomName()));
        appendRow(rows, "Suất chiếu", details.startTime() == null ? null : escapeHtml(formatShowtime(details.startTime())));
        appendRow(rows, "Ghế",
                details.seatLabels() == null || details.seatLabels().isEmpty()
                        ? null
                        : escapeHtml(String.join(", ", details.seatLabels())));
        appendRow(rows, "Số tiền", escapeHtml(formatVnd(event.amount())));
        appendRow(rows, "Phương thức thanh toán", escapeHtml(methodLabel(event)));
        appendRow(rows, "Thời điểm thanh toán", escapeHtml(formatPaidAt(event)));

        StringBuilder guide = new StringBuilder();
        guide.append("<h2 style=\"margin:0 0 8px 0;font-size:16px;font-weight:bold;color:#1d1d1f;\">")
                .append(escapeHtml(guideTitle(event)))
                .append("</h2>");
        for (String line : guideLines(event, details)) {
            guide.append("<p class=\"body\" style=\"margin:0 0 12px 0;font-size:14px;line-height:1.6;color:#1d1d1f;\">")
                    .append(escapeHtml(line))
                    .append("</p>");
        }

        String support = supportContact == null || supportContact.isBlank()
                ? ""
                : "<p style=\"margin:0 0 8px 0;font-size:13px;line-height:1.6;color:#1d1d1f;\">Cần hỗ trợ? "
                        + escapeHtml(supportContact) + "</p>";

        return HTML_TEMPLATE.formatted(
                escapeHtml(heading(event) + " — vé " + orderCode(event, details)),
                escapeHtml(heading(event)),
                displayName(contact),
                escapeHtml(intro(event, details)),
                rows,
                guide,
                support,
                LocalDate.now(ZONE).getYear());
    }

    String buildText(UserContact contact, PaymentCompletedEvent event, TicketDetails details) {
        StringBuilder rows = new StringBuilder();
        appendTextRow(rows, "Mã đơn", orderCode(event, details));
        appendTextRow(rows, "Phim", details.movieTitle());
        appendTextRow(rows, "Rạp", details.cinemaName());
        appendTextRow(rows, "Phòng", details.roomName());
        appendTextRow(rows, "Suất chiếu", details.startTime() == null ? null : formatShowtime(details.startTime()));
        appendTextRow(rows, "Ghế",
                details.seatLabels() == null || details.seatLabels().isEmpty()
                        ? null
                        : String.join(", ", details.seatLabels()));
        appendTextRow(rows, "Số tiền", formatVnd(event.amount()));
        appendTextRow(rows, "Phương thức thanh toán", methodLabel(event));
        appendTextRow(rows, "Thời điểm thanh toán", formatPaidAt(event));

        String guide = guideTitle(event) + "\n" + String.join("\n", guideLines(event, details));
        String support = supportContact == null || supportContact.isBlank()
                ? ""
                : "Cần hỗ trợ? " + supportContact;

        String name = contact.fullName() == null || contact.fullName().isBlank()
                ? "Quý khách"
                : contact.fullName();
        return TEXT_TEMPLATE.formatted(
                heading(event),
                name,
                intro(event, details),
                rows.toString().stripTrailing(),
                guide,
                support,
                LocalDate.now(ZONE).getYear());
    }

    private static void appendRow(StringBuilder rows, String label, String escapedValue) {
        if (escapedValue == null || escapedValue.isBlank()) {
            return;
        }
        rows.append("""
                <tr>
                <td class="cell" style="padding:12px 16px;font-size:14px;color:#515154;border-bottom:1px solid #e5e5ea;">%s</td>
                <td class="cell" align="right" style="padding:12px 16px;font-size:14px;font-weight:bold;color:#1d1d1f;border-bottom:1px solid #e5e5ea;">%s</td>
                </tr>
                """.formatted(escapeHtml(label), escapedValue));
    }

    private static void appendTextRow(StringBuilder rows, String label, String value) {
        if (value == null || value.isBlank()) {
            return;
        }
        rows.append("- ").append(label).append(": ").append(value).append('\n');
    }

    private static String escapeHtmlOrNull(String value) {
        return value == null || value.isBlank() ? null : escapeHtml(value);
    }

    private static String displayName(UserContact contact) {
        String name = contact.fullName();
        return name == null || name.isBlank() ? "Quý khách" : escapeHtml(name);
    }

    private static String formatShowtime(OffsetDateTime startTime) {
        return formatPaidAt(startTime);
    }

    private static String formatPaidAt(PaymentCompletedEvent event) {
        return event.paymentTime() == null
                ? TIME_FMT.format(OffsetDateTime.now(ZONE))
                : formatPaidAt(event.paymentTime());
    }

    private static String formatPaidAt(OffsetDateTime value) {
        return TIME_FMT.format(value.atZoneSameInstant(ZONE));
    }

    private static String formatVnd(BigDecimal amount) {
        if (amount == null) {
            return "-";
        }
        NumberFormat fmt = NumberFormat.getNumberInstance(Locale.of("vi", "VN"));
        fmt.setMaximumFractionDigits(0);
        return fmt.format(amount) + " đ";
    }

    private static String escapeHtml(String value) {
        return value.replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
                .replace("\"", "&quot;")
                .replace("'", "&#39;");
    }
}
