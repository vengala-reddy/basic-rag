package com.mreddy.payments.core.domain.model;

import java.math.BigDecimal;

public record Money(BigDecimal amount, String currency) {
    public Money {
        if(amount == null || amount.signum() <= 0) throw new IllegalArgumentException("Amount must be positive");
        if(currency == null || currency.length() != 3) throw new IllegalArgumentException("Currency must be ISO-4217");
    }
}
