package com.mreddy.payments.core.domain.port.out;
import java.util.UUID;

import com.mreddy.payments.core.domain.event.PaymentCompletedIntegrationEvent;

public interface PaymentAuditPort {
    /** @return true on first delivery, false if this consumer already processed the event */
    boolean markProcessed(UUID eventId, String consumerName);

    void append(PaymentCompletedIntegrationEvent event);
}
