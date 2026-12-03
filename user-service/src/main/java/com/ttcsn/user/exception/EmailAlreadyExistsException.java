/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.user.exception;

import com.ttcsn.common.exception.ConflictException;

/**
 *
 * @author quanghieu
 */
public class EmailAlreadyExistsException extends ConflictException {
    public EmailAlreadyExistsException(String email) {
        super("Email này đã được đăng ký. Vui lòng dùng email khác hoặc đăng nhập.");
    }
}