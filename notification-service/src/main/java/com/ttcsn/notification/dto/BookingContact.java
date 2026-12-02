package com.ttcsn.notification.dto;

import java.util.List;

/**
 * Thông tin vé đọc từ booking-service (internal) để in trong email.
 * Field nào null/rỗng thì email ẩn dòng đó, không in "null".
 */
public record BookingContact(
        Long bookingId,
        String bookingCode,
        Long showtimeId,
        String paymentMethod,
        List<String> seatLabels
) {
}
