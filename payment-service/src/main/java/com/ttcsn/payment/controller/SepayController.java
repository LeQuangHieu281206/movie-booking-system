package com.ttcsn.payment.controller;

import com.ttcsn.payment.config.SepayProperties;
import com.ttcsn.payment.dto.request.SePayWebhookDto;
import com.ttcsn.payment.service.PaymentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import java.util.Map;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST Controller đóng vai trò Webhook Listener.
 * Tiếp nhận tín hiệu callback tự động từ hệ thống SePay khi có giao dịch biến động số dư.
 *
 * Xác thực API Key theo giao thức SePay; thiếu key thì từ chối webhook.
 */
@Slf4j
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class SepayController {

    private static final String APIKEY_PREFIX = "Apikey ";

    private final PaymentService paymentService;
    private final SepayProperties sepayProperties;

    /**
     * Endpoint tiếp nhận POST request từ máy chủ SePay.
     * Lỗi xử lý để ApiExceptionHandler trả JSON lỗi chuẩn, không lộ chi tiết nội bộ.
     */
    @PostMapping("/sepayWebhook")
    public ResponseEntity<Map<String, Boolean>> sepayWebhook(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody SePayWebhookDto request) {

        if (!isAuthorizedCaller(authorization)) {
            log.warn("[payment-service] Webhook SePay bị từ chối: API key không hợp lệ");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("success", false));
        }

        paymentService.processSePayWebhook(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("success", true));
    }

    private boolean isAuthorizedCaller(String authorization) {
        String key = sepayProperties.webhookApiKey();
        if (!StringUtils.hasText(key) || authorization == null
                || !authorization.startsWith(APIKEY_PREFIX)) {
            return false;
        }
        return MessageDigest.isEqual(key.getBytes(StandardCharsets.UTF_8),
                authorization.substring(APIKEY_PREFIX.length()).getBytes(StandardCharsets.UTF_8));
    }
}
