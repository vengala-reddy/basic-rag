package com.mreddy.payments.core.domain.model;

public sealed interface PaymentResult {
    record Approved(Long paymentId) implements PaymentResult {}
    record Rejected(String reason) implements PaymentResult {}
}
