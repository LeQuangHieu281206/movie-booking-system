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
/** Token sai chữ ký, sai cấu hình, sai loại (access/refresh) hoặc đã hết hạn → 401. */
public class InvalidTokenException extends UnauthorizedException {
    public InvalidTokenException(String message) {
        super(message);
    }
}