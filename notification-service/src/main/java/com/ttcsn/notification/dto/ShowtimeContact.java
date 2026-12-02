package com.ttcsn.notification.dto;

import java.time.OffsetDateTime;

/** Phần cần cho email của một suất chiếu (movie-service). */
public record ShowtimeContact(
        Long showtimeId,
        Long movieId,
        String cinemaName,
        String roomName,
        OffsetDateTime startTime
) {
}
