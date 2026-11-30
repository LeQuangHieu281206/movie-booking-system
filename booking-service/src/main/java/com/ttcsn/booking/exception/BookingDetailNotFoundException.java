package com.ttcsn.booking.exception;

import com.ttcsn.common.exception.NotFoundException;

public class BookingDetailNotFoundException extends NotFoundException {
    public BookingDetailNotFoundException(Long bookingDetailId) {
        super("Không tìm thấy chi tiết vé. Chi tiết có thể đã bị xoá.");
    }
    public BookingDetailNotFoundException(String message) {
        super(message);
    }
}
