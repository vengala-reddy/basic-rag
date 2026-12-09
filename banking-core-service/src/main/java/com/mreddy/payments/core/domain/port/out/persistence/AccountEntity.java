package com.mreddy.payments.core.domain.port.out.persistence;

import java.math.BigDecimal;
import java.util.List;
import java.util.ArrayList;
import jakarta.persistence.FetchType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

@Entity
@Table(name = "accounts")
public class AccountEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @Column(nullable = false, unique = true)
    private String owner;
    @Column(nullable = false)
    private BigDecimal balance;
    @Column(nullable = false, length = 3)
    private String currency;
    @Version
    private Long version;
    @OneToMany(mappedBy = "account", fetch=FetchType.LAZY)
    private List<PaymentEntity> payments = new ArrayList<>();

    protected AccountEntity() {}

    public Long getId() {
        return id;
    }
    
    public String getOwner() {
        return owner;
    }

    public BigDecimal getBalance() {
        return balance;
    }

    public String getCurrency() {
        return currency;
    }

    public List<PaymentEntity> getPayments() {
        return payments;
    }

    public void debit(BigDecimal amount) {
        this.balance = this.balance.subtract(amount);
    }
}
