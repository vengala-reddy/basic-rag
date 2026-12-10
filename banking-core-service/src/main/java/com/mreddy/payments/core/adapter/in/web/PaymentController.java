package com.mreddy.payments.core.adapter.in.web;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;

import java.math.BigDecimal;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import java.util.List;

import com.mreddy.payments.core.config.OpenApiConfig;
import com.mreddy.payments.core.domain.model.Money;
import com.mreddy.payments.core.domain.model.PaymentResult;
import com.mreddy.payments.core.domain.port.in.PaymentUseCase;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

@RestController
@RequestMapping("/api/v1/accounts/{accountId}/payments")
@Tag(name = "Payments")
@SecurityRequirement(name = OpenApiConfig.BEARER_AUTH)
public class PaymentController {
    public record PaymentRequest(@NotNull @Positive BigDecimal amount, @NotBlank @Size(min = 3, max = 3) String currency) {}

    private final PaymentUseCase useCase;
    public PaymentController(PaymentUseCase useCase) {
        this.useCase = useCase;
    }

    @PostMapping
    @PreAuthorize("hasRole('TELLER')")
    @Operation(summary = "Initiate a payment (TELLER)")
    public ResponseEntity<?> create(@PathVariable Long accountId, @Valid @RequestBody PaymentRequest req) {
        return switch (useCase.initiate(accountId, new Money(req.amount(), req.currency()))) {
            case PaymentResult.Approved a -> ResponseEntity.status(HttpStatus.CREATED).body(a);
            case PaymentResult.Rejected r -> ResponseEntity.unprocessableEntity()
                    .body(ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_CONTENT, r.reason()));
        };
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('TELLER', 'AUDITOR')")
    @Operation(summary = "List payments for an account (TELLER, AUDITOR)")
    public List<PaymentUseCase.PaymentView> list(@PathVariable Long accountId) {
        return useCase.findByAccount(accountId);
    }
}
