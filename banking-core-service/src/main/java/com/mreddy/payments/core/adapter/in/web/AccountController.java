package com.mreddy.payments.core.adapter.in.web;

import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PathVariable;

import com.mreddy.payments.core.config.OpenApiConfig;
import com.mreddy.payments.core.domain.model.AccountView;
import com.mreddy.payments.core.domain.port.in.AccountQueryUseCase;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;

@RestController
@RequestMapping("/api/v1/accounts")
@Tag(name = "Accounts")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
public class AccountController {
    private final AccountQueryUseCase useCase;

    public AccountController(AccountQueryUseCase useCase) {
        this.useCase = useCase;
    }

    @GetMapping("/{accountId}")
    @PreAuthorize("hasAnyRole('TELLER', 'AUDITOR')")
    @Operation(summary = "Get account balance (Redis cache-aside)")
    public AccountView get(@PathVariable Long accountId) {
        return useCase.getAccount(accountId);
    }
}
