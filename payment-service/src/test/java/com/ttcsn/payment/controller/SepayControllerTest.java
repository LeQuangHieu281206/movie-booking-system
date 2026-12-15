package com.ttcsn.payment.controller;

import com.ttcsn.payment.config.SepayProperties;
import com.ttcsn.payment.dto.request.SePayWebhookDto;
import com.ttcsn.payment.service.PaymentService;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class SepayControllerTest {
    @Test
    void acceptsOfficialHeaderAndReturnsJsonAcknowledgement() {
        PaymentService service = mock(PaymentService.class);
        var controller = new SepayController(service,
                new SepayProperties("Vietcombank", "123456", "test-key", "TEST", "DH"));
        var dto = new SePayWebhookDto();
        var response = controller.sepayWebhook("Apikey test-key", dto);
        assertEquals(201, response.getStatusCode().value());
        assertEquals(Boolean.TRUE, response.getBody().get("success"));
        verify(service).processSePayWebhook(dto);
    }

    @Test
    void rejectsMissingWrongAndUnconfiguredKeys() {
        PaymentService service = mock(PaymentService.class);
        var controller = new SepayController(service,
                new SepayProperties("Vietcombank", "123456", "test-key", "TEST", "DH"));
        var dto = new SePayWebhookDto();
        assertEquals(401, controller.sepayWebhook(null, dto).getStatusCode().value());
        assertEquals(401, controller.sepayWebhook("Apikey wrong", dto).getStatusCode().value());
        var unconfigured = new SepayController(service,
                new SepayProperties("Vietcombank", "123456", "", "TEST", "DH"));
        assertEquals(401, unconfigured.sepayWebhook(null, dto).getStatusCode().value());
        verifyNoInteractions(service);
    }
}
