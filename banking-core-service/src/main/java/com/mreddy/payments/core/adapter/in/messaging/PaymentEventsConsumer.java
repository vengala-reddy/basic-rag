package com.mreddy.payments.core.adapter.in.messaging;

import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
import lombok.RequiredArgsConstructor;

import com.mreddy.payments.core.domain.event.PaymentCompletedIntegrationEvent;
import com.mreddy.payments.core.domain.exception.PoisonEventException;
import com.mreddy.payments.core.domain.port.in.PaymentAuditUseCase;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
@RequiredArgsConstructor
public class PaymentEventsConsumer {

    private final JsonMapper json;
    private final PaymentAuditUseCase useCase;

    @KafkaListener(topics = "${app.kafka.topics.payments-completed}")
    public void onMessage(ConsumerRecord<String, String> consumerRecord) {
        log.debug("Received {}-{}@{} key={}", consumerRecord.topic(), consumerRecord.partition(),
                consumerRecord.offset(), consumerRecord.key());
        useCase.record(parse(consumerRecord.value()));
    }

    private PaymentCompletedIntegrationEvent parse(String value) {
        PaymentCompletedIntegrationEvent event;
        try {
            event = json.readValue(value, PaymentCompletedIntegrationEvent.class);
        } catch (JacksonException ex) {
            throw new PoisonEventException("Unreadable payment event", ex);
        }
        if (event.eventId() == null) {
            throw new PoisonEventException("Payment event has no eventId");
        }
        return event;
    }
}