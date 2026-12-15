package com.ttcsn.booking.config;

import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.Queue;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Khoá lại cấu hình dead-letter: nếu ai xoá mất args của queue chính thì message lỗi
 * sẽ quay lại requeue vô hạn và không còn chỗ nào xem message hỏng.
 */
class RabbitMQConfigTest {

    private final RabbitMQConfig config = new RabbitMQConfig();

    @Test
    void queueChinhTroSangDeadLetterExchange() {
        Queue queue = config.bookingPaymentQueue();

        assertThat(queue.getName()).isEqualTo(RabbitMQConfig.BOOKING_QUEUE);
        assertThat(queue.getArguments())
                .containsEntry("x-dead-letter-exchange", RabbitMQConfig.DLX)
                .containsEntry("x-dead-letter-routing-key", RabbitMQConfig.BOOKING_DLQ_KEY);
    }

    @Test
    void dlqDuocBindBangKhoaRieng() {
        Binding binding = config.bookingPaymentDeadLetterBinding(
                config.bookingPaymentDeadLetterQueue(), config.mbDeadLetterExchange());

        assertThat(binding.getDestination()).isEqualTo(RabbitMQConfig.BOOKING_DLQ);
        assertThat(binding.getExchange()).isEqualTo(RabbitMQConfig.DLX);
        assertThat(binding.getRoutingKey()).isEqualTo(RabbitMQConfig.BOOKING_DLQ_KEY);
    }
}
