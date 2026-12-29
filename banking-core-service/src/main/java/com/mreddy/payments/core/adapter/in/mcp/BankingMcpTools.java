package com.mreddy.payments.core.adapter.in.mcp;

import java.util.List;

import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Component;

import com.mreddy.payments.core.domain.model.AccountView;
import com.mreddy.payments.core.domain.port.in.AccountQueryUseCase;
import com.mreddy.payments.core.domain.port.in.PaymentUseCase;
import com.mreddy.payments.core.domain.port.in.PaymentUseCase.PaymentView;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Component
@Slf4j
@RequiredArgsConstructor
public class BankingMcpTools {

    private final AccountQueryUseCase accountQuery;
    private final PaymentUseCase payments;

    @McpTool(name = "get-account",
            description = "Get an account's owner, balance and currency by account id.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false,
                    idempotentHint = true, openWorldHint = false))
    @PreAuthorize("hasAnyRole('TELLER', 'AUDITOR')")
    public AccountView getAccount(
            @McpToolParam(description = "Numeric account id, for example 1", required = true) Long accountId) {
        log.info("MCP get-account account={}", accountId);
        return accountQuery.getAccount(accountId);
    }

    @McpTool(name = "list-payments",
            description = "List the payments (id, amount, currency, status) of an account.",
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false,
                    idempotentHint = true, openWorldHint = false))
    @PreAuthorize("hasAnyRole('TELLER', 'AUDITOR')")
    public List<PaymentView> listPayments(
            @McpToolParam(description = "Numeric account id, for example 1", required = true) Long accountId) {
        log.info("MCP list-payments account={}", accountId);
        return payments.findByAccount(accountId);
    }
}