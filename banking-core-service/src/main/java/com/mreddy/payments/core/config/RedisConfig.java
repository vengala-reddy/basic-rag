package com.mreddy.payments.core.config;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.serializer.JacksonJsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializer;

import com.mreddy.payments.core.domain.model.AccountView;

@Configuration(proxyBeanMethods = false)
public class RedisConfig {
    @Bean
    public RedisTemplate<String, AccountView> accountRedisTemplate(RedisConnectionFactory connectionFactory) {
        var template = new RedisTemplate<String, AccountView>();
        template.setConnectionFactory(connectionFactory);
        template.setKeySerializer(RedisSerializer.string());
        template.setValueSerializer(new JacksonJsonRedisSerializer<>(AccountView.class));
        return template;
    }
}
