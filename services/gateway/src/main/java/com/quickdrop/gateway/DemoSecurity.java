package com.quickdrop.gateway;

import jakarta.servlet.DispatcherType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
class DemoSecurity {
    @Bean
    InMemoryUserDetailsManager demoShoppers(@Value("${SHOPPER_PASSWORD}") String password) {
        if (!password.matches("[0-9a-fA-F]{32,}")) {
            throw new IllegalArgumentException("SHOPPER_PASSWORD must contain at least 32 hexadecimal characters");
        }
        var encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
        var shopper = User.withUsername("demo-shopper")
                .password(encoder.encode(password))
                .roles("SHOPPER")
                .build();
        return new InMemoryUserDetailsManager(shopper);
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) {
        return http.authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ERROR).permitAll()
                        .requestMatchers(HttpMethod.GET, "/actuator/health/**", "/actuator/prometheus",
                                "/api/sales/current", "/api/products/*").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/session", "/api/orders/*").hasRole("SHOPPER")
                        .anyRequest().denyAll())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .httpBasic(Customizer.withDefaults())
                .build();
    }
}
