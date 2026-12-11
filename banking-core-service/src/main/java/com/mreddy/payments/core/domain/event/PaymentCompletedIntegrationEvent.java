package com.mreddy.payments.core.domain.event;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record PaymentCompletedIntegrationEvent(
    UUID eventId,
    Instant occurredAt,
    Long paymentId,
    Long accountId,
    BigDecimal amount,
    String currency
) {
    public static final String TYPE = "PaymentCompleted";

    public static PaymentCompletedIntegrationEvent from(PaymentCompletedEvent event) {
        return new PaymentCompletedIntegrationEvent(
            UUID.randomUUID(),
            Instant.now(),
            event.paymentId(),
            event.accountId(),
            event.amount(),
            event.currency()
        );
    }
    
}
