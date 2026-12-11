package com.mreddy.payments.core.adapter.out.messaging;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import lombok.RequiredArgsConstructor;

import org.apache.kafka.clients.producer.ProducerRecord;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import com.mreddy.payments.core.domain.exception.OutboxPublishException;
import com.mreddy.payments.core.domain.port.out.OutboxPort;
import com.mreddy.payments.core.domain.port.out.OutboxPort.OutboxMessage;

import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
@RequiredArgsConstructor
public class OutboxRelay {
    private static final int BATCH_SIZE = 100;
    private static final long SEND_TIMEOUT_SECONDS = 10;
    private static final String EVENT_ID_HEADER = "eventId";
    private static final String EVENT_TYPE_HEADER = "eventType";

    private final OutboxPort outbox;
    private final KafkaTemplate<String, String> kafka;
    @Value("${app.kafka.topics.payments-completed}")
    private final String topic;

    @Scheduled(fixedDelayString = "${app.outbox.relay-interval-ms}")
    @Transactional
    public void relay() {
        var batch = outbox.lockUnpublished(BATCH_SIZE);
        for (var message : batch) {
            send(message);
            outbox.markPublished(message.id());
        }
        if (!batch.isEmpty()) {
            log.info("Outbox relay published {} event(s) to {}", batch.size(), topic);
        }
    }

    // Blocks for the broker ack (acks=all); any failure rolls back markPublished so the row is retried next tick.
    private void send(OutboxMessage message) {
        var producerRecord = new ProducerRecord<>(topic, message.aggregateId(), message.payload());
        producerRecord.headers()
            .add(EVENT_ID_HEADER, message.id().toString().getBytes(StandardCharsets.UTF_8))
            .add(EVENT_TYPE_HEADER, message.eventType().getBytes(StandardCharsets.UTF_8));
        try {
            kafka.send(producerRecord).get(SEND_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new OutboxPublishException(message.id(), ex);
        } catch (ExecutionException | TimeoutException ex) {
            throw new OutboxPublishException(message.id(), ex);
        }
    }
}