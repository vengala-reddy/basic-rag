package com.mreddy.payments.core.domain.port.out.persistence;
import java.math.BigDecimal;

import jakarta.persistence.Version;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.FetchType;
import jakarta.persistence.Column;
import jakarta.persistence.Table;

@Entity
@Table(name = "payments")
public class PaymentEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "account_id")
    private AccountEntity account;
    @Column(nullable = false)
    private BigDecimal amount;
    @Column(nullable = false, length = 3)
    private String currency;
    @Column(nullable = false)
    private String status;
    @Version
    private Long version;

    protected PaymentEntity() {}
    public PaymentEntity(AccountEntity account, BigDecimal amount, String currency, String status) {
        this.account = account;
        this.amount = amount;
        this.currency = currency;
        this.status = status;
    }
    
    public Long getId() {
        return id;
    }

    public AccountEntity getAccount() {
        return account;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public String getCurrency() {
        return currency;
    }
    public String getStatus() {
        return status;
    }
}
