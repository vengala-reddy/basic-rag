package com.mreddy.payments.core.domain.port.out.persistence;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

import org.hibernate.annotations.CreationTimestamp;

import com.mreddy.payments.core.domain.event.PaymentCompletedIntegrationEvent;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@Table(name = "payment_audit_log")
public class PaymentAuditLogEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, unique = true) private UUID eventId;
    @Column(nullable = false) private Long paymentId;
    @Column(nullable = false) private Long accountId;
    @Column(nullable = false) private BigDecimal amount;
    @Column(nullable = false, length = 3) private String currency;
    @Column(nullable = false) private Instant occurredAt;
    @CreationTimestamp
    @Column(nullable = false, updatable = false)
    private Instant recordedAt;

    public static PaymentAuditLogEntity from(PaymentCompletedIntegrationEvent event) {
        var entity = new PaymentAuditLogEntity();
        entity.eventId = event.eventId();
        entity.paymentId = event.paymentId();
        entity.accountId = event.accountId();
        entity.amount = event.amount();
        entity.currency = event.currency();
        entity.occurredAt = event.occurredAt();
        return entity;
    }
}
