package com.ttcsn.notification.client;

import com.ttcsn.common.dto.UserContact;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * Lấy email người đặt vé từ user-service (internal, không qua gateway).
 */
@FeignClient(name = "user-service")
public interface UserClient {

    @GetMapping("/internal/users/{userId}/contact")
    UserContact getContact(@PathVariable("userId") Long userId);
}
