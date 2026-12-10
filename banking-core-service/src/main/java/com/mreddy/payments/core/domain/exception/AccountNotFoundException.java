package com.mreddy.payments.core.domain.exception;

public class AccountNotFoundException extends RuntimeException {
    private static final long serialVersionUID = 1L;
    
    public AccountNotFoundException(Long accountId) {
        super("Account " + accountId + " not found");
    }
}
