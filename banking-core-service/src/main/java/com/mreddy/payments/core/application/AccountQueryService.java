package com.mreddy.payments.core.application;

import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.mreddy.payments.core.domain.exception.AccountNotFoundException;
import com.mreddy.payments.core.domain.model.AccountView;
import com.mreddy.payments.core.domain.port.in.AccountQueryUseCase;
import com.mreddy.payments.core.domain.port.out.AccountCachePort;
import com.mreddy.payments.core.domain.port.out.persistence.AccountRepository;

@Service
public class AccountQueryService implements AccountQueryUseCase {
    private static final Logger log = LoggerFactory.getLogger(AccountQueryService.class);

    private final AccountRepository accounts;
    private final AccountCachePort cache;

    public AccountQueryService(AccountRepository accounts, AccountCachePort cache) {
        this.accounts = accounts;
        this.cache = cache;
    }

    @Override
    public AccountView getAccount(Long accountId) {
        var cached = cache.get(accountId);
        cached.ifPresent(a -> log.debug("Cache HIT account={}", accountId));
        return cached.orElseGet(() -> loadAndCache(accountId));
    }

    private AccountView loadAndCache(Long accountId) {
        log.debug("Cache MISS account={} -> loading from PostgreSQL", accountId);
        var view = accounts.findById(accountId)
            .map(a -> new AccountView(a.getId(), a.getOwner(), a.getBalance(), a.getCurrency()))
            .orElseThrow(() -> new AccountNotFoundException(accountId));
        cache.put(view);
        return view;
    }
}
