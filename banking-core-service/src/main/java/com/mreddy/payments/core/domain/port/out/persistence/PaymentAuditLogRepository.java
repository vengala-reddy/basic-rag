package com.mreddy.payments.core.domain.port.out.persistence;

import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PaymentAuditLogRepository extends JpaRepository<PaymentAuditLogEntity, Long> {

    // Atomic "insert if absent": JPA has no portable equivalent, so this one statement stays native.
    @Modifying
    @Query(value = """
            INSERT INTO processed_events (event_id, consumer_name)
            VALUES (:eventId, :consumerName)
            ON CONFLICT DO NOTHING
            """, nativeQuery = true)
    int markProcessed(@Param("eventId") UUID eventId, @Param("consumerName") String consumerName);
}
