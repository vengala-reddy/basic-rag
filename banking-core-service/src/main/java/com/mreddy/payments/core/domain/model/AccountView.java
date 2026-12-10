package com.mreddy.payments.core.domain.model;

import java.math.BigDecimal;


public record AccountView(Long id, String owner, BigDecimal balance, String currency) {}

