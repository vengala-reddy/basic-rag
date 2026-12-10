package com.mreddy.payments.core.application;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

import com.mreddy.payments.core.domain.event.PaymentCompletedEvent;
import com.mreddy.payments.core.domain.port.out.AccountCachePort;

@Component
public class AccountCacheEvictionListener {
    private static final Logger log = LoggerFactory.getLogger(AccountCacheEvictionListener.class);

    private final AccountCachePort cache;

    public AccountCacheEvictionListener(AccountCachePort cache) {
        this.cache = cache;
    }

    @TransactionalEventListener
    public void onPaymentCompleted(PaymentCompletedEvent event) {
        log.debug("Cache EVICT account={} (after commit)", event.accountId());
        cache.evict(event.accountId());
    }
}
