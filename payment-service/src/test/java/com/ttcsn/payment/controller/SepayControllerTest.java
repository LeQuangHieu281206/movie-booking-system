package com.ttcsn.payment.controller;

import com.ttcsn.payment.config.SepayProperties;
import com.ttcsn.payment.dto.request.SePayWebhookDto;
import com.ttcsn.payment.service.PaymentService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Xác thực webhook SePay: dashboard hiện gửi Authorization: Apikey <key>, bản cũ
 * gửi Bearer <key>. Cả hai phải được chấp nhận, sai key thì không xử lý giao dịch.
 */
class SepayControllerTest {

    private static final String API_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

    private static final String PAYLOAD = """
            {"id":92704,"gateway":"Vietcombank","transactionDate":"2026-12-14 21:12:00",
             "accountNumber":"9938668675","transferType":"in","content":"DH78 chuyen tien",
             "referenceCode":"FT1","transferAmount":90000}
            """;

    @Test
    void acceptsApikeySchemeUsedByDashboard() throws Exception {
        PaymentService service = mock(PaymentService.class);
        SepayProperties properties = new SepayProperties(
                "Vietcombank", "9938668675", API_KEY, "VI TIEN THANH", "DH");
        mvcWith(service, properties)
                .perform(post("/api/sepayWebhook")
                        .header("Authorization", "Apikey " + API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(PAYLOAD))
                .andExpect(status().isOk());
        verify(service).processSePayWebhook(any(SePayWebhookDto.class));
    }

    @Test
    void acceptsLegacyBearerScheme() throws Exception {
        PaymentService service = mock(PaymentService.class);
        SepayProperties properties = new SepayProperties(
                "Vietcombank", "9938668675", API_KEY, "VI TIEN THANH", "DH");
        mvcWith(service, properties)
                .perform(post("/api/sepayWebhook")
                        .header("Authorization", "Bearer " + API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(PAYLOAD))
                .andExpect(status().isOk());
        verify(service).processSePayWebhook(any(SePayWebhookDto.class));
    }

    @Test
    void acceptsSecretKeyHeader() throws Exception {
        PaymentService service = mock(PaymentService.class);
        SepayProperties properties = new SepayProperties(
                "Vietcombank", "9938668675", API_KEY, "VI TIEN THANH", "DH");
        mvcWith(service, properties)
                .perform(post("/api/sepayWebhook")
                        .header("X-Secret-Key", API_KEY)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(PAYLOAD))
                .andExpect(status().isOk());
        verify(service).processSePayWebhook(any(SePayWebhookDto.class));
    }

    @Test
    void rejectsWrongKeyWithoutProcessing() throws Exception {
        PaymentService service = mock(PaymentService.class);
        SepayProperties properties = new SepayProperties(
                "Vietcombank", "9938668675", API_KEY, "VI TIEN THANH", "DH");
        mvcWith(service, properties)
                .perform(post("/api/sepayWebhook")
                        .header("Authorization", "Apikey sai-key")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(PAYLOAD))
                .andExpect(status().isUnauthorized());
        verify(service, never()).processSePayWebhook(any());
    }

    @Test
    void rejectsRequestWithoutCredentials() throws Exception {
        PaymentService service = mock(PaymentService.class);
        SepayProperties properties = new SepayProperties(
                "Vietcombank", "9938668675", API_KEY, "VI TIEN THANH", "DH");
        mvcWith(service, properties)
                .perform(post("/api/sepayWebhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(PAYLOAD))
                .andExpect(status().isUnauthorized());
        verify(service, never()).processSePayWebhook(any());
    }

    @Test
    void allowsAnyCallerWhenKeyNotConfigured() throws Exception {
        PaymentService service = mock(PaymentService.class);
        SepayProperties properties = new SepayProperties(
                "Vietcombank", "9938668675", "", "VI TIEN THANH", "DH");
        mvcWith(service, properties)
                .perform(post("/api/sepayWebhook")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(PAYLOAD))
                .andExpect(status().isOk());
        verify(service).processSePayWebhook(any(SePayWebhookDto.class));
    }

    private MockMvc mvcWith(PaymentService service, SepayProperties properties) {
        return MockMvcBuilders
                .standaloneSetup(new SepayController(service, properties))
                .build();
    }
}
