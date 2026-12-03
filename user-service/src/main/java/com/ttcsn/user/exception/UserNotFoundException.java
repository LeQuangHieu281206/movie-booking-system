/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.user.exception;

import com.ttcsn.common.exception.NotFoundException;

/**
 *
 * @author quanghieu
 */
public class UserNotFoundException extends NotFoundException {
    public UserNotFoundException(Long userId) {
        super("Không tìm thấy người dùng. Tài khoản có thể đã bị xoá.");
    }
    public UserNotFoundException(String message) {
        super(message);
    }
}