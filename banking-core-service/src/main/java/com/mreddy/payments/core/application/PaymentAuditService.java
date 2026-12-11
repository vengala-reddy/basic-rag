package com.mreddy.payments.core.application;

import lombok.extern.slf4j.Slf4j;

import org.springframework.beans.factory.annotation.Value;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.mreddy.payments.core.domain.event.PaymentCompletedIntegrationEvent;
import com.mreddy.payments.core.domain.port.in.PaymentAuditUseCase;
import com.mreddy.payments.core.domain.port.out.PaymentAuditPort;

@Service
@Slf4j
@RequiredArgsConstructor
public class PaymentAuditService implements PaymentAuditUseCase {

    private final PaymentAuditPort audit;
    @Value("${spring.kafka.consumer.group-id}")
    private final String consumerName;

    @Override
    @Transactional
    public boolean record(PaymentCompletedIntegrationEvent event) {
        boolean firstDelivery = audit.markProcessed(event.eventId(), consumerName);
        if (firstDelivery) {
            audit.append(event);
            log.info("Audit recorded event={} payment={} account={}", event.eventId(), event.paymentId(), event.accountId());
        } else {
            log.info("Duplicate event={} skipped (already processed by {})", event.eventId(), consumerName);
        }
        return firstDelivery;
    }
}
