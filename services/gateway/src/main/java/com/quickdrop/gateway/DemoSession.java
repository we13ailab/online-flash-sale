package com.quickdrop.gateway;

import java.security.Principal;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class DemoSession {
    @GetMapping("/api/session")
    Map<String, String> session(Principal shopper) {
        return Map.of("shopperId", shopper.getName());
    }
}
