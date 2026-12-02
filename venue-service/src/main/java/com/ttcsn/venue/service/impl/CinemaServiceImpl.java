/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.venue.service.impl;

import com.ttcsn.venue.dto.request.CinemaRequest;
import com.ttcsn.venue.dto.response.CinemaResponse;
import com.ttcsn.venue.entity.Cinema;
import com.ttcsn.venue.exception.CinemaNotFoundException;
import com.ttcsn.venue.repository.CinemaRepository;
import com.ttcsn.venue.service.CinemaService;
import com.ttcsn.common.dto.PageResponse;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
/**
 *
 * @author quanghieu
 */
@Service
@RequiredArgsConstructor
public class CinemaServiceImpl implements CinemaService {

    // Thứ tự cố định để offset không bị lệch giữa các lần gọi.
    private static final Sort CINEMA_ORDER = Sort.by(Sort.Direction.ASC, "cinemaId");

    private final CinemaRepository cinemaRepository;

    @Override
    public List<CinemaResponse> getAllCinemas() {
        return cinemaRepository.findAll(CINEMA_ORDER)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<CinemaResponse> getCinemasPage(String city, int offset, int size) {
        // Lấy từ đầu tới hết đoạn cần rồi bỏ phần trước offset: đoạn luôn bắt đầu
        // đúng vị trí dù kích thước trang đổi giữa các lần gọi (6 rạp rồi 3 rạp).
        Page<Cinema> found = city == null || city.isBlank()
                ? cinemaRepository.findAll(PageRequest.of(0, offset + size, CINEMA_ORDER))
                : cinemaRepository.findByCityIgnoreCase(
                        city.trim(), PageRequest.of(0, offset + size, CINEMA_ORDER));
        List<CinemaResponse> items = PageResponse.slice(found.getContent(), offset, size)
                .stream()
                .map(this::toResponse)
                .toList();
        return PageResponse.of(items, offset, size, found.getTotalElements());
    }

    @Override
    public CinemaResponse getCinemaById(Long cinemaId) {
        Cinema cinema = findCinemaOrThrow(cinemaId);
        return toResponse(cinema);
    }

    @Override
    public List<String> getAllCities() {
        return cinemaRepository.findDistinctCities();
    }

    @Override
    public List<CinemaResponse> getCinemasByCity(String city) {
        return cinemaRepository.findByCityIgnoreCase(city)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional
    public CinemaResponse createCinema(CinemaRequest request) {
        Cinema cinema = new Cinema();
        cinema.setName(request.name());
        cinema.setAddress(request.address());
        cinema.setCity(request.city());
        cinema.setPhoneNumber(request.phoneNumber());
        return toResponse(cinemaRepository.save(cinema));
    }

    @Override
    @Transactional
    public CinemaResponse updateCinema(Long cinemaId, CinemaRequest request) {
        Cinema cinema = findCinemaOrThrow(cinemaId);
        cinema.setName(request.name());
        cinema.setAddress(request.address());
        cinema.setCity(request.city());
        cinema.setPhoneNumber(request.phoneNumber());
        return toResponse(cinemaRepository.save(cinema));
    }

    @Override
    @Transactional
    public void deleteCinema(Long cinemaId) {
        Cinema cinema = findCinemaOrThrow(cinemaId);
        cinemaRepository.delete(cinema);
    }

    private Cinema findCinemaOrThrow(Long cinemaId) {
        return cinemaRepository.findById(cinemaId)
                .orElseThrow(() -> new CinemaNotFoundException(cinemaId));
    }

    private CinemaResponse toResponse(Cinema cinema) {
        return new CinemaResponse(
                cinema.getCinemaId(),
                cinema.getName(),
                cinema.getAddress(),
                cinema.getCity(),
                cinema.getPhoneNumber(),
                cinema.getCreatedAt(),
                cinema.getUpdatedAt()
        );
    }
}