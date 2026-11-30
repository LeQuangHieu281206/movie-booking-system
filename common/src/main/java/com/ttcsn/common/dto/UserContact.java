package com.ttcsn.common.dto;

/**
 * Thông tin liên hệ tối thiểu của người dùng, dùng cho notification-service
 * khi cần gửi email (không lộ các trường nhạy cảm như password hash).
 */
public record UserContact(
        Long userId,
        String fullName,
        String email
) {
}
