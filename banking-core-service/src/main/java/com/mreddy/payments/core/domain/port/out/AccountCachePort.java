package com.mreddy.payments.core.domain.port.out;

import java.util.Optional;

import com.mreddy.payments.core.domain.model.AccountView;

public interface AccountCachePort {
    Optional<AccountView> get(Long accountId);
    void put(AccountView account);
    void evict(Long accountId);
}
