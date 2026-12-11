package com.mreddy.payments.core.domain.port.out.persistence;

import java.util.List;
import java.util.UUID;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.QueryHints;

import jakarta.persistence.LockModeType;
import jakarta.persistence.QueryHint;

public interface OutboxEventRepository extends JpaRepository<OutboxEventEntity, UUID> {

    // lock.timeout = -2 is Hibernate's SKIP_LOCKED -> "FOR UPDATE SKIP LOCKED" on PostgreSQL
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "-2"))
    List<OutboxEventEntity> findByPublishedAtIsNullOrderByCreatedAtAsc(Limit limit);
}
