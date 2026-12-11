package com.mreddy.payments.core.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.common.TopicPartition;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.util.backoff.FixedBackOff;

import com.mreddy.payments.core.domain.exception.PoisonEventException;

@Configuration(proxyBeanMethods = false)
public class KafkaConfig {
    public static final String DLT_SUFFIX = ".DLT";
    private static final int PARTITIONS = 3;
    private static final int REPLICAS = 1;
    private static final long RETRY_INTERVAL_MS = 1_000L;
    private static final long MAX_RETRIES = 2L;

    @Bean
    public NewTopic paymentsCompletedTopic(@Value("${app.kafka.topics.payments-completed}") String topic) {
        return TopicBuilder.name(topic).partitions(PARTITIONS).replicas(REPLICAS).build();
    }

    // DLT must have >= partitions of the source topic because the recoverer keeps the original partition.
    @Bean
    public NewTopic paymentsCompletedDeadLetterTopic(@Value("${app.kafka.topics.payments-completed}") String topic) {
        return TopicBuilder.name(topic + DLT_SUFFIX).partitions(PARTITIONS).replicas(REPLICAS).build();
    }

    // Spring Boot wires this CommonErrorHandler into the auto-configured listener container factory.
    @Bean
    public DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<String, String> template) {
        var recoverer = new DeadLetterPublishingRecoverer(template,
                (failed, ex) -> new TopicPartition(failed.topic() + DLT_SUFFIX, failed.partition()));
        var handler = new DefaultErrorHandler(recoverer, new FixedBackOff(RETRY_INTERVAL_MS, MAX_RETRIES));
        handler.addNotRetryableExceptions(PoisonEventException.class);
        return handler;
    }
}