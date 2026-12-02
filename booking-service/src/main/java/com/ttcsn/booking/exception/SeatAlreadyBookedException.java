package com.ttcsn.booking.exception;

import com.ttcsn.common.exception.ConflictException;

public class SeatAlreadyBookedException extends ConflictException {
    public SeatAlreadyBookedException(Long seatId) {
        super("Ghế bạn chọn vừa được người khác đặt. Vui lòng chọn ghế khác.");
    }
    public SeatAlreadyBookedException(String message) {
        super(message);
    }
}
