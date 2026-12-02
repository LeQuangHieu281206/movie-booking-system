package com.ttcsn.notification.client;

import com.ttcsn.notification.dto.BookingContact;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * Đọc chi tiết vé (mã đơn, suất chiếu, ghế) từ booking-service (internal, không qua gateway).
 * Chỉ để làm giàu nội dung email: lỗi mạng không được làm mất mail.
 */
@FeignClient(name = "booking-service", contextId = "notificationBookingClient")
public interface BookingClient {

    @GetMapping("/internal/bookings/{bookingId}")
    BookingContact getBooking(@PathVariable("bookingId") Long bookingId);
}
