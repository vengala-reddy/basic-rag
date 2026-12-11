package com.mreddy.payments.core.domain.port.out;

import java.util.UUID;
import java.util.List;

public interface OutboxPort {
    record OutboxMessage(UUID id, String aggregateType, String aggregateId, String eventType, String payload) {}

    void append(OutboxMessage message);

    List<OutboxMessage> lockUnpublished(int limit);

    void markPublished(UUID id);
}