package com.mreddy.payments.core.domain.event;
import java.math.BigDecimal;

public record PaymentCompletedEvent(Long paymentId, Long accountId, BigDecimal amount, String currency) {}
