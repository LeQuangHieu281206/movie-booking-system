package com.ttcsn.notification.service;

import com.ttcsn.common.dto.UserContact;
import com.ttcsn.common.event.PaymentCompletedEvent;
import com.ttcsn.notification.client.UserClient;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import jakarta.mail.internet.MimeMessage;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Locale;

/**
 * Gửi email xác nhận vé khi thanh toán thành công.
 *
 * Bật/tắt bằng MAIL_ENABLED; cấu hình SMTP qua spring.mail.* (MAIL_HOST, MAIL_PORT,
 * MAIL_USERNAME, MAIL_PASSWORD). Nếu chưa cấu hình SMTP, service chỉ ghi log và bỏ qua
 * để không chặn luồng RabbitMQ.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class TicketMailService {

    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");

    private final UserClient userClient;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;

    @Value("${spring.mail.host:}")
    private String mailHost;

    @Value("${notification.mail.enabled:true}")
    private boolean enabled;

    @Value("${notification.mail.from:no-reply@cineroom.local}")
    private String from;

    @Value("${notification.mail.from-name:CineRoom}")
    private String fromName;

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

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, "UTF-8");
            helper.setFrom(from, fromName);
            helper.setTo(contact.email());
            helper.setSubject("Xác nhận thanh toán vé #" + event.bookingId() + " — CineRoom");
            helper.setText(buildHtml(contact, event), true);
            mailSender.send(message);
            log.info("[notification-service] Đã gửi email vé tới {} (booking #{}, userId={})",
                    contact.email(), event.bookingId(), event.userId());
        } catch (Exception ex) {
            log.error("[notification-service] Gửi email vé thất bại cho booking #{}: {}",
                    event.bookingId(), ex.getMessage(), ex);
        }
    }

    private String buildHtml(UserContact contact, PaymentCompletedEvent event) {
        String name = contact.fullName() == null || contact.fullName().isBlank()
                ? "Quý khách" : contact.fullName();
        String amount = formatVnd(event.amount());
        String paidAt = event.paymentTime() == null
                ? TIME_FMT.format(OffsetDateTime.now(ZONE))
                : TIME_FMT.format(event.paymentTime().atZoneSameInstant(ZONE));

        return """
                <div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#1d1d1f">
                  <h2 style="color:#0b6b57;margin:0 0 12px">Thanh toán thành công</h2>
                  <p style="margin:0 0 16px">Xin chào <strong>%s</strong>, CineRoom đã nhận được thanh toán cho đơn đặt vé của bạn.</p>
                  <table style="width:100%%;border-collapse:collapse;font-size:14px">
                    <tr><td style="padding:8px 0;color:#6e6e73">Mã đơn</td><td style="padding:8px 0;text-align:right"><strong>#%d</strong></td></tr>
                    <tr><td style="padding:8px 0;color:#6e6e73">Số tiền</td><td style="padding:8px 0;text-align:right"><strong>%s</strong></td></tr>
                    <tr><td style="padding:8px 0;color:#6e6e73">Thời điểm thanh toán</td><td style="padding:8px 0;text-align:right">%s</td></tr>
                  </table>
                  <p style="margin:20px 0 8px">Vui lòng xuất trình email này hoặc mã đơn tại quầy để nhận vé.</p>
                  <p style="margin:0;color:#6e6e73;font-size:12px">Email được gửi tự động, vui lòng không trả lời.</p>
                </div>
                """.formatted(name, event.bookingId(), amount, paidAt);
    }

    private static String formatVnd(BigDecimal amount) {
        if (amount == null) {
            return "-";
        }
        NumberFormat fmt = NumberFormat.getNumberInstance(Locale.of("vi", "VN"));
        fmt.setMaximumFractionDigits(0);
        return fmt.format(amount) + " đ";
    }
}
