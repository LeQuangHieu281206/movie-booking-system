package com.ttcsn.notification.service;

import com.ttcsn.common.dto.UserContact;
import com.ttcsn.common.event.PaymentCompletedEvent;
import com.ttcsn.notification.client.BookingClient;
import com.ttcsn.notification.client.MovieClient;
import com.ttcsn.notification.client.ShowtimeClient;
import com.ttcsn.notification.client.UserClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;

class TicketMailServiceTest {

    private static final UserContact CONTACT = new UserContact(7L, "Nguyễn An", "khach@example.com");

    private static final PaymentCompletedEvent BANK_EVENT = event(
            PaymentCompletedEvent.METHOD_BANK_TRANSFER);
    private static final PaymentCompletedEvent CASH_EVENT = event(
            PaymentCompletedEvent.METHOD_CASH);
    private static final PaymentCompletedEvent LEGACY_EVENT = event(null);

    private static PaymentCompletedEvent event(String method) {
        return new PaymentCompletedEvent(
                UUID.randomUUID(), 1234L, 7L, new BigDecimal("250000"),
                OffsetDateTime.parse("2026-12-01T13:15:00Z"), PaymentCompletedEvent.STATUS_SUCCESS,
                method, "BK-3A963584");
    }

    private static final TicketMailService.TicketDetails DETAILS = new TicketMailService.TicketDetails(
            "BK-3A963584", "Dune: Part Two", "CGV Vincom Bà Triệu", "Phòng 3",
            OffsetDateTime.parse("2026-12-02T11:30:00Z"), List.of("H7", "H8"));

    @Test
    void bankTransferMailTalksAboutTransferAndTicketPickup() {
        TicketMailService service = newService("email hotro@cineroom.vn");

        String subject = subject(service, BANK_EVENT, DETAILS);
        String html = service.buildHtml(CONTACT, BANK_EVENT, DETAILS);
        String text = service.buildText(CONTACT, BANK_EVENT, DETAILS);

        assertTrue(subject.contains("chuyển khoản"), subject);
        assertTrue(subject.contains("BK-3A963584"), subject);
        assertTrue(html.contains("Đã nhận thanh toán chuyển khoản"), "tiêu đề mail");
        assertTrue(html.contains("qua chuyển khoản"), "mở đầu nói rõ đã nhận chuyển khoản");
        assertTrue(html.contains("không cần thanh toán lại"), "trấn an khách");
        assertTrue(html.contains("Mang email này hoặc mã đơn BK-3A963584"), "hướng dẫn nhận vé");
        assertTrue(text.contains("Đã nhận thanh toán chuyển khoản"));
        assertFalse(html.contains("tiền mặt tại quầy"), "không lẫn nội dung tiền mặt");
        assertFalse(html.contains("Xuất trình email này"), "hướng dẫn tiền mặt phải ở mail khác");
    }

    @Test
    void cashMailSaysPaidAtCounterAndIsNotATransfer() {
        TicketMailService service = newService("");

        String subject = subject(service, CASH_EVENT, DETAILS);
        String html = service.buildHtml(CONTACT, CASH_EVENT, DETAILS);
        String text = service.buildText(CONTACT, CASH_EVENT, DETAILS);

        assertTrue(subject.contains("tiền mặt"), subject);
        assertTrue(html.contains("Vé đã được thanh toán tiền mặt"), "tiêu đề mail");
        assertTrue(html.contains("đã thu 250.000 đ tiền mặt tại quầy"), "mở đầu nói rõ đã thu tiền");
        assertTrue(html.contains("không cần chuyển khoản thêm"), "trấn an khách");
        assertTrue(html.contains("Xuất trình email này hoặc mã đơn BK-3A963584"), "hướng dẫn nhận vé giấy");
        assertTrue(html.contains("Nhận vé tại quầy"), "tiêu đề khối hướng dẫn");
        assertTrue(text.contains("Vé đã được thanh toán tiền mặt"));
        assertFalse(html.contains("qua chuyển khoản"), "không lẫn nội dung chuyển khoản");
    }

    @Test
    void legacyEventWithoutPaymentMethodStaysNeutral() {
        TicketMailService service = newService("");

        String subject = subject(service, LEGACY_EVENT, DETAILS);
        String html = service.buildHtml(CONTACT, LEGACY_EVENT, DETAILS);

        assertTrue(subject.contains("xác nhận thanh toán"), subject);
        assertFalse(subject.contains("tiền mặt"), subject);
        assertFalse(subject.contains("chuyển khoản"), subject);
        assertTrue(html.contains("chưa xác định"), "phương thức không rõ thì ghi chưa xác định");
    }

    @Test
    void ticketDetailsAppearOnlyWhenPresent() {
        TicketMailService service = newService("");
        TicketMailService.TicketDetails nothing = TicketMailService.TicketDetails.empty();

        String html = service.buildHtml(CONTACT, CASH_EVENT, nothing);

        assertTrue(html.contains("Mã đơn"), "luôn có mã đơn");
        assertFalse(html.contains("Phim"), "không có tên phim thì ẩn dòng");
        assertFalse(html.contains("Suất chiếu"), "không có giờ chiếu thì ẩn dòng");
        assertFalse(html.contains("Ghế"), "không có ghế thì ẩn dòng");
        assertFalse(html.contains("null"), "không in null ra mail");
    }

    @Test
    void buildHtmlFormatsValuesEscapesNameAndKeepsCssPercent() {
        TicketMailService service = newService("email hotro@cineroom.vn");
        UserContact contact = new UserContact(7L, "<b>An & \"B\"</b>", "khach@example.com");

        String html = service.buildHtml(contact, BANK_EVENT, DETAILS);

        assertFalse(html.contains("%1$s"), "placeholder phải được thay hết");
        assertTrue(html.contains("Xin chào &lt;b&gt;An &amp; &quot;B&quot;&lt;/b&gt;,"), "tên phải được escape");
        assertTrue(html.contains("250.000 đ"), "số tiền");
        assertTrue(html.contains("20:15 01/12/2026"), "thời điểm thanh toán theo giờ VN");
        assertTrue(html.contains("18:30 02/12/2026"), "giờ chiếu theo giờ VN");
        assertTrue(html.contains("width=\"100%\""), "%% trong CSS phải còn một %");
        assertFalse(html.contains("%%"), "không còn %% sau formatted");
        assertTrue(html.contains("Cần hỗ trợ? email hotro@cineroom.vn"), "câu hỗ trợ");
    }

    @Test
    void buildTextUsesFallbackNameWhenBlank() {
        TicketMailService service = newService("");
        UserContact contact = new UserContact(7L, "  ", "khach@example.com");

        String text = service.buildText(contact, CASH_EVENT, DETAILS);

        assertTrue(text.contains("Xin chào Quý khách,"));
        assertTrue(text.contains("Mã đơn: BK-3A963584"));
        assertFalse(text.contains("Cần hỗ trợ?"), "không cấu hình support thì bỏ câu hỗ trợ");
    }

    private static String subject(TicketMailService service, PaymentCompletedEvent event,
                                  TicketMailService.TicketDetails details) {
        return ReflectionTestUtils.invokeMethod(service, "subjectFor", event, details);
    }

    private static TicketMailService newService(String supportContact) {
        @SuppressWarnings("unchecked")
        ObjectProvider<JavaMailSender> provider = mock(ObjectProvider.class);
        TicketMailService service = new TicketMailService(
                mock(UserClient.class),
                mock(BookingClient.class),
                mock(ShowtimeClient.class),
                mock(MovieClient.class),
                provider);
        ReflectionTestUtils.setField(service, "supportContact", supportContact);
        return service;
    }
}
