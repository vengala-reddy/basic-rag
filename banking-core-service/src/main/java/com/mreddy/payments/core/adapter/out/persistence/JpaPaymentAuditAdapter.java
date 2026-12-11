package com.mreddy.payments.core.adapter.out.persistence;

import java.util.UUID;

import org.springframework.stereotype.Repository;

import com.mreddy.payments.core.domain.event.PaymentCompletedIntegrationEvent;
import com.mreddy.payments.core.domain.port.out.PaymentAuditPort;
import com.mreddy.payments.core.domain.port.out.persistence.PaymentAuditLogEntity;
import com.mreddy.payments.core.domain.port.out.persistence.PaymentAuditLogRepository;

import lombok.RequiredArgsConstructor;

@Repository
@RequiredArgsConstructor
public class JpaPaymentAuditAdapter implements PaymentAuditPort {
    private final PaymentAuditLogRepository repository;

    @Override
    public boolean markProcessed(UUID eventId, String consumerName) {
        return repository.markProcessed(eventId, consumerName) == 1;
    }

    @Override
    public void append(PaymentCompletedIntegrationEvent event) {
        repository.save(PaymentAuditLogEntity.from(event));
    }
}
