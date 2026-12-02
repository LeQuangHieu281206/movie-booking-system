/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.common.dto;

import java.util.List;

/**
 * Một đoạn của danh sách dài (API "xem thêm").
 *
 * Client giữ `offset` của chính nó: lần đầu gửi offset=0, sau đó gửi
 * offset = số mục đang có. Nhờ vậy mỗi danh sách có thể đổi kích thước trang
 * (ví dụ 4 vé đầu rồi 3 vé mỗi lần) mà không bị lặp hay thiếu mục.
 *
 * @param items   các mục của đoạn này
 * @param offset  vị trí bắt đầu của đoạn trong toàn bộ danh sách
 * @param size    số mục tối đa đã yêu cầu
 * @param total   tổng số mục khớp điều kiện lọc
 * @param hasMore còn mục phía sau hay không
 */
public record PageResponse<T>(
        List<T> items,
        int offset,
        int size,
        long total,
        boolean hasMore
) {
    public static <T> PageResponse<T> of(List<T> items, int offset, int size, long total) {
        long nextOffset = (long) offset + items.size();
        return new PageResponse<>(items, offset, size, total, nextOffset < total);
    }

    /** Bỏ `offset` mục đầu và giữ tối đa `size` mục của danh sách đã sắp xếp. */
    public static <T> List<T> slice(List<T> rows, int offset, int size) {
        return rows.stream()
                .skip(Math.max(offset, 0))
                .limit(Math.max(size, 1))
                .toList();
    }
}
