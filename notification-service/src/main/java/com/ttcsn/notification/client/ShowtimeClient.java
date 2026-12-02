package com.ttcsn.notification.client;

import com.ttcsn.notification.dto.ShowtimeContact;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Đọc giờ chiếu, rạp, phòng của vé từ movie-service (dữ liệu công khai, không cần token). */
@FeignClient(name = "movie-service", contextId = "notificationShowtimeClient")
public interface ShowtimeClient {

    @GetMapping("/api/getShowtimeById")
    ShowtimeContact getShowtime(@RequestParam("id") Long showtimeId);
}
