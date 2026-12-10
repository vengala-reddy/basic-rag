package com.mreddy.payments.core.application;

import org.springframework.context.ApplicationEventPublisher;
import com.mreddy.payments.core.domain.event.PaymentCompletedEvent;
import org.springframework.stereotype.Service;
import java.util.List;

import com.mreddy.payments.core.domain.model.Money;
import com.mreddy.payments.core.domain.model.PaymentResult;
import com.mreddy.payments.core.domain.port.in.PaymentUseCase;
import com.mreddy.payments.core.domain.port.out.persistence.AccountRepository;
import com.mreddy.payments.core.domain.port.out.persistence.PaymentEntity;
import com.mreddy.payments.core.domain.port.out.persistence.PaymentRepository;

import org.springframework.transaction.annotation.Transactional;

@Service
public class PaymentService implements PaymentUseCase{
    private final AccountRepository accounts;
    private final PaymentRepository payments;
    private final ApplicationEventPublisher events;

    public PaymentService(AccountRepository accounts, PaymentRepository payments, ApplicationEventPublisher events) {
        this.accounts = accounts;
        this.payments = payments;
        this.events = events;
    }

    @Override @Transactional
    public PaymentResult initiate(Long accountId, Money money) {
        var account = accounts.findById(accountId).orElse(null);
        if (account == null) return new PaymentResult.Rejected("ACCOUNT_NOT_FOUND");
        if (!account.getCurrency().equals(money.currency())) return new PaymentResult.Rejected("CURRENCY_MISMATCH");
        if (account.getBalance().compareTo(money.amount()) < 0) return new PaymentResult.Rejected("INSUFFICIENT_FUNDS");
        account.debit(money.amount());
        var saved = payments.save(new PaymentEntity(account, money.amount(), money.currency(), "COMPLETED"));
        events.publishEvent(new PaymentCompletedEvent(saved.getId(), accountId, money.amount(), money.currency()));
        return new PaymentResult.Approved(saved.getId());
    }

    @Override @Transactional(readOnly = true)
    public List<PaymentView> findByAccount(Long accountId) {
        return accounts.findWithPaymentsById(accountId).map(a -> a.getPayments().stream()
                .map(p -> new PaymentView(p.getId(), p.getAmount(), p.getCurrency(), p.getStatus())).toList())
            .orElse(List.of());
    }
}
