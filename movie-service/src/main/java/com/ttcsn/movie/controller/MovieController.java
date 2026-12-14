/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.movie.controller;

import org.springframework.web.bind.annotation.*;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

import com.ttcsn.movie.dto.request.HotMoviesRequest;
import com.ttcsn.movie.dto.request.MovieRequest;
import com.ttcsn.movie.dto.response.MovieResponse;
import com.ttcsn.movie.service.MovieService;
import com.ttcsn.movie.entity.enums.MovieStatus;
import com.ttcsn.common.dto.PageResponse;

import java.util.List;
/**
 *
 * @author quanghieu
 */
@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class MovieController {

    private final MovieService movieService;

    /**
     * Không có `offset` → trả mảng đầy đủ (trang quản trị).
     * Có `offset` → trả một đoạn danh sách cho nút "xem thêm" của trang khách.
     */
    @GetMapping("/getMovies")
    public ResponseEntity<?> getMovies(
            @RequestParam(required = false) MovieStatus status,
            @RequestParam(required = false) List<Long> genreIds,
            @RequestParam(required = false) String title,
            @RequestParam(required = false) Integer offset,
            @RequestParam(defaultValue = "12") int size) {
        if (offset == null) {
            return ResponseEntity.ok(movieService.searchMovies(status, genreIds, title));
        }
        return ResponseEntity.ok(movieService.searchMoviesPage(
                status, genreIds, title, Math.max(offset, 0), clampSize(size)));
    }

    private static int clampSize(int size) {
        return Math.min(Math.max(size, 1), 50);
    }

    @GetMapping("/searchMovies")
    public ResponseEntity<List<MovieResponse>> searchMovies(
            @RequestParam String keyword,
            @RequestParam(defaultValue = "6") int limit) {
        return ResponseEntity.ok(movieService.searchByKeyword(keyword, limit));
    }

    @GetMapping("/getMovieById")
    public ResponseEntity<MovieResponse> getMovieById(@RequestParam Long id) {
        return ResponseEntity.ok(movieService.getMovieById(id));
    }

    @PostMapping("/createMovie")
    public ResponseEntity<MovieResponse> createMovie(@Valid @RequestBody MovieRequest request) {
        MovieResponse response = movieService.createMovie(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PutMapping("/updateMovie")
    public ResponseEntity<MovieResponse> updateMovie(
            @RequestParam Long id,
            @Valid @RequestBody MovieRequest request) {
        return ResponseEntity.ok(movieService.updateMovie(id, request));
    }

    @PutMapping("/setHotMovies")
    public ResponseEntity<List<MovieResponse>> setHotMovies(@Valid @RequestBody HotMoviesRequest request) {
        return ResponseEntity.ok(movieService.setHotMovies(request.movieIds()));
    }

    @DeleteMapping("/deleteMovie")
    public ResponseEntity<Void> deleteMovie(@RequestParam Long id) {
        movieService.deleteMovie(id);
        return ResponseEntity.noContent().build();
    }
}