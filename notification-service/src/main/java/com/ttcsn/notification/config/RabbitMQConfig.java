/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.notification.config;

import com.ttcsn.common.event.Topics;

import org.springframework.amqp.core.Binding;
import org.springframework.amqp.core.BindingBuilder;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.core.TopicExchange;
import org.springframework.amqp.support.converter.Jackson2JsonMessageConverter;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import com.fasterxml.jackson.databind.ObjectMapper;
/**
 * Queue nhận event thanh toán của notification-service.
 *
 * <p>Có dead-letter exchange: gửi email lỗi (SMTP sai, hết quota, timeout) sẽ được thử
 * lại vài lần rồi nằm ở {@link #NOTIFICATION_DLQ}, không quay vòng vô hạn và không làm
 * khách nhận trùng vé.
 *
 * @author quanghieu
 */
@Configuration
public class RabbitMQConfig {

    public static final String EXCHANGE            = "mb.topic.exchange";
    public static final String NOTIFICATION_QUEUE  = "q.payment-completed.notification";
    public static final String ROUTING_KEY         = Topics.PAYMENT_COMPLETED;

    /** Dead-letter exchange/queue dùng chung tên với booking-service nhưng khoá riêng. */
    public static final String DLX                 = "mb.dlx.exchange";
    public static final String NOTIFICATION_DLQ    = "q.payment-completed.notification.dlq";
    public static final String NOTIFICATION_DLQ_KEY = "payment-completed.notification.dead";

    @Bean
    public TopicExchange mbTopicExchange() {
        return new TopicExchange(EXCHANGE, true, false);
    }

    @Bean
    public Queue notificationPaymentQueue() {
        return QueueBuilder.durable(NOTIFICATION_QUEUE)
                .deadLetterExchange(DLX)
                .deadLetterRoutingKey(NOTIFICATION_DLQ_KEY)
                .build();
    }

    @Bean
    public Binding notificationPaymentBinding(Queue notificationPaymentQueue, TopicExchange mbTopicExchange) {
        return BindingBuilder.bind(notificationPaymentQueue).to(mbTopicExchange).with(ROUTING_KEY);
    }

    @Bean
    public TopicExchange mbDeadLetterExchange() {
        return new TopicExchange(DLX, true, false);
    }

    @Bean
    public Queue notificationPaymentDeadLetterQueue() {
        return QueueBuilder.durable(NOTIFICATION_DLQ).build();
    }

    @Bean
    public Binding notificationPaymentDeadLetterBinding(Queue notificationPaymentDeadLetterQueue,
                                                         TopicExchange mbDeadLetterExchange) {
        return BindingBuilder.bind(notificationPaymentDeadLetterQueue)
                .to(mbDeadLetterExchange).with(NOTIFICATION_DLQ_KEY);
    }

    @Bean
    public MessageConverter messageConverter(ObjectMapper objectMapper) {
        return new Jackson2JsonMessageConverter(objectMapper);
    }
}
