package com.mreddy.payments.core.application;

import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import lombok.RequiredArgsConstructor;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import com.mreddy.payments.core.domain.event.PaymentCompletedEvent;
import com.mreddy.payments.core.domain.event.PaymentCompletedIntegrationEvent;
import com.mreddy.payments.core.domain.port.out.OutboxPort;
import com.mreddy.payments.core.domain.port.out.OutboxPort.OutboxMessage;


import tools.jackson.databind.json.JsonMapper;

@Component
@RequiredArgsConstructor
public class OutboxEventWriter {
    private static final String AGGREGATE_TYPE = "Account";

    private final OutboxPort outbox;
    private final JsonMapper json;
    // Synchronous listener: runs inside PaymentService's transaction, so the payment and its event commit atomically.
    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void onPaymentCompleted(PaymentCompletedEvent event) {
        var  integrationEvent = PaymentCompletedIntegrationEvent.from(event);
        outbox.append(new OutboxMessage(
            integrationEvent.eventId(),
            AGGREGATE_TYPE,
            String.valueOf(event.accountId()),
            PaymentCompletedIntegrationEvent.TYPE,
            json.writeValueAsString(integrationEvent)
        )); 

    }
}
