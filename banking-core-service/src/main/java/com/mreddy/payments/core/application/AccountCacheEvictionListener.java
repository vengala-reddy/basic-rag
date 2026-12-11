package com.mreddy.payments.core.application;


import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import com.mreddy.payments.core.domain.event.PaymentCompletedEvent;
import com.mreddy.payments.core.domain.port.out.AccountCachePort;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
@RequiredArgsConstructor
public class AccountCacheEvictionListener {
    
    private final AccountCachePort cache;

    @TransactionalEventListener
    public void onPaymentCompleted(PaymentCompletedEvent event) {
        log.debug("Cache EVICT account={} (after commit)", event.accountId());
        cache.evict(event.accountId());
    }
}
