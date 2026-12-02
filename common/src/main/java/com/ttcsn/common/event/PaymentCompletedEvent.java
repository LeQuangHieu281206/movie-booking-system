/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.common.event;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;
/**
 *
 * @author quanghieu
 */
public record PaymentCompletedEvent(
        
        UUID paymentId,
        
        Long bookingId,
        
        Long userId,
        
        BigDecimal amount,
        
        OffsetDateTime paymentTime,
        
        String status,

        /**
         * CASH | BANK_TRANSFER — quyết định nội dung email xác nhận vé.
         * Null với message phát trước khi thêm field (queue đang giữ message cũ).
         */
        String paymentMethod,

        /** Mã đơn khách xuất trình tại quầy; null nếu không đọc được. */
        String bookingCode
) {
    public static final String STATUS_SUCCESS = "SUCCESS";
    public static final String STATUS_FAILED  = "FAILED";

    public static final String METHOD_CASH          = "CASH";
    public static final String METHOD_BANK_TRANSFER = "BANK_TRANSFER";

    public boolean isSuccessful() {
        return STATUS_SUCCESS.equalsIgnoreCase(this.status);
    }

    /** Event cũ không có paymentMethod nên coi như chưa biết phương thức. */
    public boolean isCash() {
        return METHOD_CASH.equalsIgnoreCase(paymentMethod);
    }

    public boolean isBankTransfer() {
        return METHOD_BANK_TRANSFER.equalsIgnoreCase(paymentMethod);
    }
}
