package com.ttcsn.payment.dto.response;

import com.ttcsn.payment.entity.Payment;
import com.ttcsn.payment.entity.PaymentStatus;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Một dòng lịch sử giao dịch của booking, trả cho trang chi tiết vé.
 * Không trả rawPayload (payload webhook thô) ra ngoài.
 */
public record PaymentHistoryResponse(
        Long paymentId,
        Long bookingId,
        BigDecimal amount,
        String currency,
        PaymentStatus status,
        String provider,
        String providerTxnId,
        String referenceCode,
        String qrUrl,
        String failureReason,
        OffsetDateTime paidAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {

    public static PaymentHistoryResponse from(Payment payment) {
        return new PaymentHistoryResponse(
                payment.getPaymentId(),
                payment.getBookingId(),
                payment.getAmount(),
                payment.getCurrency(),
                payment.getStatus(),
                payment.getProvider(),
                payment.getProviderTxnId(),
                payment.getReferenceCode(),
                payment.getQrUrl(),
                payment.getFailureReason(),
                payment.getPaidAt(),
                payment.getCreatedAt(),
                payment.getUpdatedAt());
    }
}
