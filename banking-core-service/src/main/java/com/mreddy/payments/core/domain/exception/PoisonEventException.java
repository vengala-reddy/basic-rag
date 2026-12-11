package com.mreddy.payments.core.domain.exception;

public class PoisonEventException extends RuntimeException {
    private static final long serialVersionUID = 1L;
    public PoisonEventException(String message) {
        super(message);
    }
    public PoisonEventException(String message, Throwable cause) {
        super(message, cause);
    }
}
