package com.mreddy.payments.core.domain.port.in;

import com.mreddy.payments.core.domain.model.PaymentResult;
import com.mreddy.payments.core.domain.model.Money;


public interface PaymentUseCase {
    PaymentResult initiate(Long accountId, Money money);
    java.util.List<PaymentView> findByAccount(Long accountId);

    record PaymentView(Long id, java.math.BigDecimal amount, String currency, String status) {}
}
