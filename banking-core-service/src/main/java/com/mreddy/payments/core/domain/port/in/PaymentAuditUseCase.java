package com.mreddy.payments.core.domain.port.in;

import com.mreddy.payments.core.domain.event.PaymentCompletedIntegrationEvent;

public interface PaymentAuditUseCase {
    boolean record(PaymentCompletedIntegrationEvent event);
}
