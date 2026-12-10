package com.mreddy.payments.core.domain.port.in;
import com.mreddy.payments.core.domain.model.AccountView;

public interface AccountQueryUseCase {
    AccountView getAccount(Long accountId);
}
