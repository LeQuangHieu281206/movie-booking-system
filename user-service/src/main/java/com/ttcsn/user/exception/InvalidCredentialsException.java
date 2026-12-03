/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.user.exception;

import com.ttcsn.common.exception.UnauthorizedException;

/**
 *
 * @author quanghieu
 */
/** Sai email hoặc mật khẩu khi login. Thông báo chung, không tiết lộ email có tồn tại hay không. */
public class InvalidCredentialsException extends UnauthorizedException {
    public InvalidCredentialsException(String message) {
        super(message);
    }
}