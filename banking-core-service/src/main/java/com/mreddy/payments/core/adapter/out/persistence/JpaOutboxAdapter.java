package com.mreddy.payments.core.adapter.out.persistence;
import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Limit;
import org.springframework.stereotype.Repository;

import com.mreddy.payments.core.domain.port.out.OutboxPort;
import com.mreddy.payments.core.domain.port.out.persistence.OutboxEventEntity;
import com.mreddy.payments.core.domain.port.out.persistence.OutboxEventRepository;

import jakarta.persistence.EntityManager;

import lombok.RequiredArgsConstructor;
@Repository
@RequiredArgsConstructor
public class JpaOutboxAdapter implements OutboxPort {
    private final OutboxEventRepository repository;
    private final EntityManager entityManager;

    // persist() instead of save(): the UUID is assigned up front, so save() would run a SELECT before every INSERT.
    @Override
    public void append(OutboxMessage message) {
        entityManager.persist(new OutboxEventEntity(message.id(), message.aggregateType(),
                message.aggregateId(), message.eventType(), message.payload()));
    }

    @Override
    public List<OutboxMessage> lockUnpublished(int limit) {
        return repository.findByPublishedAtIsNullOrderByCreatedAtAsc(Limit.of(limit)).stream()
            .map(e -> new OutboxMessage(e.getId(), e.getAggregateType(), e.getAggregateId(), e.getEventType(), e.getPayload()))
            .toList();
    }

    // The row was locked earlier in this transaction, so findById reads the persistence context and dirty checking issues the UPDATE.
    @Override
    public void markPublished(UUID id) {
        repository.findById(id).ifPresent(OutboxEventEntity::markPublished);
    }
}
