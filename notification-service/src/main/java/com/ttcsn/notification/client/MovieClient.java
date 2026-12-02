package com.ttcsn.notification.client;

import com.ttcsn.notification.dto.MovieContact;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;

/** Đọc tên phim của vé từ movie-service (dữ liệu công khai, không cần token). */
@FeignClient(name = "movie-service", contextId = "notificationMovieClient")
public interface MovieClient {

    @GetMapping("/api/getMovieById")
    MovieContact getMovie(@RequestParam("id") Long movieId);
}
