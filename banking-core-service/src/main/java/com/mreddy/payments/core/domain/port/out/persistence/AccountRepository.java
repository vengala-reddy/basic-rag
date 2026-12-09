package com.mreddy.payments.core.domain.port.out.persistence;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface AccountRepository extends JpaRepository<AccountEntity, Long> 
{
    @EntityGraph(attributePaths = "payments")
    Optional<AccountEntity> findWithPaymentsById(Long id);
}
