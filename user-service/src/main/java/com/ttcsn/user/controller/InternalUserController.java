/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.user.controller;

import com.ttcsn.common.dto.UserContact;
import com.ttcsn.common.exception.NotFoundException;
import com.ttcsn.user.repository.UserRepository;

import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
/**
 *
 * @author quanghieu
 */
/** Internal API — booking-service kiểm tra user tồn tại, notification-service lấy email để gửi vé. */
@RestController
@RequestMapping("/internal/users")
@RequiredArgsConstructor
public class InternalUserController {

    private final UserRepository userRepository;

    @GetMapping("/{userId}/exists")
    public boolean exists(@PathVariable Long userId) {
        return userRepository.existsById(userId);
    }

    /** Email + tên người đặt vé (notification-service dùng sau khi thanh toán thành công). */
    @GetMapping("/{userId}/contact")
    public UserContact contact(@PathVariable Long userId) {
        return userRepository.findById(userId)
                .map(user -> new UserContact(user.getUserId(), user.getFullName(), user.getEmail()))
                .orElseThrow(() -> new NotFoundException("Không tìm thấy người dùng " + userId));
    }
}