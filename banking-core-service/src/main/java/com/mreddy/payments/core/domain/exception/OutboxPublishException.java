package com.mreddy.payments.core.domain.exception;
import java.util.UUID;

public class OutboxPublishException extends RuntimeException {
    private static final long serialVersionUID = 1L;

    public OutboxPublishException(UUID eventId, Throwable cause) {
        super("Failed to publish outbox event with ID: " + eventId, cause);
    }
}
