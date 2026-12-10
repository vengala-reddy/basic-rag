package com.mreddy.payments.core.adapter.out.cache;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;
import java.util.function.Supplier;

import java.time.Duration;
import com.mreddy.payments.core.domain.port.out.AccountCachePort;

import io.github.resilience4j.circuitbreaker.CallNotPermittedException;
import io.github.resilience4j.circuitbreaker.CircuitBreaker;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;

import com.mreddy.payments.core.domain.model.AccountView;
import java.util.Optional;

@Component
public class RedisAccountCacheAdapter implements AccountCachePort {
    private static final Logger log = LoggerFactory.getLogger(RedisAccountCacheAdapter.class);
    private static final String CIRCUIT_BREAKER = "redis-cache";
    private static final String KEY_PREFIX = "account:";
    private static final Duration TTL = Duration.ofMinutes(10);

    private final RedisTemplate<String, AccountView> redis;
    private final CircuitBreaker circuitBreaker;

    public RedisAccountCacheAdapter(RedisTemplate<String, AccountView> accountRedisTemplate,
            CircuitBreakerRegistry registry) {
        this.redis = accountRedisTemplate;
        this.circuitBreaker = registry.circuitBreaker(CIRCUIT_BREAKER);
        this.circuitBreaker.getEventPublisher()
                .onStateTransition(
                        event -> log.warn("Circuit breaker '{}' {} -> {}", event.getCircuitBreakerName(),
                                event.getStateTransition().getFromState(), event.getStateTransition().getToState()));
    }

    @Override
    public Optional<AccountView> get(Long accountId) {
        return guarded(() -> Optional.ofNullable(redis.opsForValue().get(key(accountId))), Optional.empty());
    }

    @Override
    public void put(AccountView account) {
        guarded(() -> {
            redis.opsForValue().set(key(account.id()), account, TTL);
            return Boolean.TRUE;
        }, Boolean.FALSE);
    }

    @Override
    public void evict(Long accountId) {
        guarded(() -> redis.delete(key(accountId)), Boolean.FALSE);
    }

    private <T> T guarded(Supplier<T> redisCall, T fallback) {
        T result;
        try {
            result = circuitBreaker.executeSupplier(redisCall);
        } catch (CallNotPermittedException | DataAccessException ex) {
            log.warn("Redis bypassed [circuit={}]: {}", circuitBreaker.getState(), ex.getMessage());
            result = fallback;
        }
        return result;
    }

    private static String key(Long accountId) {
        return KEY_PREFIX + accountId;
    }

}
