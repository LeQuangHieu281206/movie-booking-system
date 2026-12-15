package com.ttcsn.notification.config;

import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.Queue;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Khoá lại cấu hình dead-letter của queue gửi email vé: mất args dead-letter là
 * message lỗi bị requeue vô hạn, khách có thể nhận trùng nhiều email.
 */
class RabbitMQConfigTest {

    private final RabbitMQConfig config = new RabbitMQConfig();

    @Test
    void queueChinhTroSangDeadLetterExchange() {
        Queue queue = config.notificationPaymentQueue();

        assertThat(queue.getName()).isEqualTo(RabbitMQConfig.NOTIFICATION_QUEUE);
        assertThat(queue.getArguments())
                .containsEntry("x-dead-letter-exchange", RabbitMQConfig.DLX)
                .containsEntry("x-dead-letter-routing-key", RabbitMQConfig.NOTIFICATION_DLQ_KEY);
    }

    @Test
    void dlqDuocBindBangKhoaRieng() {
        Binding binding = config.notificationPaymentDeadLetterBinding(
                config.notificationPaymentDeadLetterQueue(), config.mbDeadLetterExchange());

        assertThat(binding.getDestination()).isEqualTo(RabbitMQConfig.NOTIFICATION_DLQ);
        assertThat(binding.getExchange()).isEqualTo(RabbitMQConfig.DLX);
        assertThat(binding.getRoutingKey()).isEqualTo(RabbitMQConfig.NOTIFICATION_DLQ_KEY);
    }
}
