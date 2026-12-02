package com.ttcsn.notification.dto;

/** Phần cần cho email của một bộ phim (movie-service). */
public record MovieContact(
        Long movieId,
        String title
) {
}
