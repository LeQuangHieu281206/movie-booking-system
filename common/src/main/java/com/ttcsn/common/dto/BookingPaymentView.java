/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.common.dto;

import java.math.BigDecimal;
import java.util.List;
/**
 *
 * @author quanghieu
 */
public record BookingPaymentView(
        Long bookingId,
        Long userId,
        BigDecimal totalAmount,
        String status,
        /** Mã đơn khách đọc tại quầy, ví dụ BK-3A963584. */
        String bookingCode,
        /** Suất chiếu của vé — notification-service dùng để in phim/rạp/giờ chiếu trong email. */
        Long showtimeId,
        /** CASH | BANK_TRANSFER. */
        String paymentMethod,
        /** Vị trí ghế đã đặt, ví dụ "H7"; rỗng nếu venue-service không trả được. */
        List<String> seatLabels
) {
}
