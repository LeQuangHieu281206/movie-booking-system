/*
 * Click nbfs://nbhost/SystemFileSystem/Templates/Licenses/license-default.txt to change this license
 * Click nbfs://nbhost/SystemFileSystem/Templates/Classes/Class.java to edit this template
 */
package com.ttcsn.movie.service.impl;

import com.ttcsn.movie.dto.request.MovieRequest;
import com.ttcsn.movie.dto.response.GenreResponse;
import com.ttcsn.movie.dto.response.MovieResponse;
import com.ttcsn.movie.entity.Genre;
import com.ttcsn.movie.entity.Movie;
import com.ttcsn.movie.entity.enums.MovieStatus;
import com.ttcsn.movie.exception.MovieNotFoundException;
import com.ttcsn.movie.repository.GenreRepository;
import com.ttcsn.movie.repository.MovieRepository;
import com.ttcsn.movie.service.MovieService;
import com.ttcsn.movie.specifications.MovieSpecifications;
import com.ttcsn.common.dto.PageResponse;

import jakarta.persistence.criteria.Expression;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
/**
 *
 * @author quanghieu
 */
@Service
@RequiredArgsConstructor
public class MovieServiceImpl implements MovieService {

    private static final int MAX_SUGGESTIONS = 20;
    // Thứ tự cố định để offset không bị lệch giữa các lần gọi.
    private static final Sort MOVIE_ORDER = Sort.by(Sort.Direction.ASC, "movieId");

    private final MovieRepository movieRepository;
    private final GenreRepository genreRepository;

    @Override
    @Transactional(readOnly = true)
    public MovieResponse getMovieById(Long movieId) {
        return toResponse(findMovieOrThrow(movieId));
    }

    @Override
    @Transactional(readOnly = true)
    public List<MovieResponse> getAllMovies() {
        // JOIN FETCH tránh N+1: 50 phim × 1 query thể loại riêng = ~100 round-trip qua pooler Supabase
        return movieRepository.findAllWithGenres().stream()
                .map(this::toResponse)
                .toList();
    }

    @Override
    @Transactional
    public MovieResponse createMovie(MovieRequest request) {
        Movie movie = new Movie();
        applyRequest(movie, request);
        return toResponse(movieRepository.save(movie));
    }

    @Override
    @Transactional
    public MovieResponse updateMovie(Long movieId, MovieRequest request) {
        Movie movie = findMovieOrThrow(movieId);
        applyRequest(movie, request);
        return toResponse(movieRepository.save(movie));
    }

    @Override
    @Transactional
    public void deleteMovie(Long movieId) {
        movieRepository.delete(findMovieOrThrow(movieId));
    }

    @Override
    @Transactional
    public List<MovieResponse> setHotMovies(List<Long> movieIds) {
        if (new HashSet<>(movieIds).size() != movieIds.size()) {
            throw new IllegalArgumentException("Danh sách phim hot bị trùng phim");
        }
        List<Movie> selected = movieIds.stream().map(this::findMovieOrThrow).toList();
        if (selected.stream().anyMatch(movie -> movie.getStatus() == MovieStatus.ENDED)) {
            throw new IllegalArgumentException("Không thể chọn phim đã kết thúc vào top hot");
        }

        movieRepository.findByHotRankNotNull().forEach(movie -> movie.setHotRank(null));
        for (int i = 0; i < selected.size(); i++) {
            selected.get(i).setHotRank((short) (i + 1));
        }
        return selected.stream().map(this::toResponse).toList();
    }

    @Override
    @Transactional(readOnly = true)
    public List<MovieResponse> searchMovies(MovieStatus status, List<Long> genreIds, String title) {
        // Không có điều kiện lọc → 1 câu JOIN FETCH (tránh N+1: 50 phim × 1 query thể loại × ~0.4s/pooler ≈ 20s)
        if (status == null && (genreIds == null || genreIds.isEmpty()) && (title == null || title.isBlank())) {
            return movieRepository.findAllWithGenres().stream()
                    .map(this::toResponse)
                    .toList();
        }
        Specification<Movie> spec = Specification.where(MovieSpecifications.hasStatus(status))
                .and(MovieSpecifications.hasAnyGenre(genreIds))
                .and(MovieSpecifications.titleContains(title));

        List<Movie> matched = movieRepository.findAll(spec);
        // Hydrate genres chỉ với 1 câu IN(...) rồi giữ đúng thứ tự đã match
        if (!matched.isEmpty()) {
            Set<Long> ids = matched.stream().map(Movie::getMovieId).collect(java.util.stream.Collectors.toSet());
            Map<Long, Movie> hydrated = movieRepository.findWithGenresByIds(ids).stream()
                    .collect(java.util.stream.Collectors.toMap(Movie::getMovieId, m -> m));
            return matched.stream()
                    .map(m -> toResponse(hydrated.getOrDefault(m.getMovieId(), m)))
                    .toList();
        }
        return List.of();
    }

    @Override
    @Transactional(readOnly = true)
    public PageResponse<MovieResponse> searchMoviesPage(
            MovieStatus status, List<Long> genreIds, String title, int offset, int size) {
        Specification<Movie> spec = Specification.where(MovieSpecifications.hasStatus(status))
                .and(MovieSpecifications.hasAnyGenre(genreIds))
                .and(MovieSpecifications.titleContains(title));
        // Đếm trên cùng điều kiện lọc để client biết còn trang sau hay không.
        // Lấy từ đầu tới hết đoạn cần rồi bỏ phần trước offset: đoạn luôn bắt đầu
        // đúng vị trí dù kích thước trang đổi giữa các lần gọi (4 vé rồi 3 vé).
        Page<Movie> found = movieRepository.findAll(spec, PageRequest.of(0, offset + size, MOVIE_ORDER));
        List<Movie> content = PageResponse.slice(found.getContent(), offset, size);
        if (content.isEmpty()) {
            return PageResponse.of(List.of(), offset, size, found.getTotalElements());
        }
        // Hydrate genres bằng 1 câu IN(...) cho đúng đoạn này.
        Set<Long> ids = content.stream().map(Movie::getMovieId).collect(java.util.stream.Collectors.toSet());
        Map<Long, Movie> hydrated = movieRepository.findWithGenresByIds(ids).stream()
                .collect(java.util.stream.Collectors.toMap(Movie::getMovieId, m -> m));
        return PageResponse.of(
                content.stream()
                        .map(m -> toResponse(hydrated.getOrDefault(m.getMovieId(), m)))
                        .toList(),
                offset, size, found.getTotalElements());
    }

    /**
     * offset tuỳ ý (không bắt buộc chia hết cho size): lấy trang chứa offset rồi
     * bỏ phần đầu. Nhờ vậy danh sách đổi được kích thước trang giữa các lần gọi.
     */
    @Override
    @Transactional(readOnly = true)
    public List<MovieResponse> searchByKeyword(String keyword, int limit) {
        if (keyword == null || keyword.isBlank()) {
            return List.of();
        }
        int size = Math.min(Math.max(limit, 1), MAX_SUGGESTIONS);

        return movieRepository.findAll(keywordSpec(keyword.trim()), PageRequest.of(0, size))
                .getContent().stream()
                .map(this::toResponse)
                .toList();
    }

    private Specification<Movie> keywordSpec(String keyword) {
        String escaped = keyword.toLowerCase()
                .replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
        String contains = "%" + escaped + "%";
        String prefix = escaped + "%";

        return (root, query, cb) -> {
            Expression<String> title = cb.lower(root.get("title"));
            Expression<String> director = cb.lower(root.get("director"));

            if (query != null && query.getResultType() != Long.class && query.getResultType() != long.class) {
                query.orderBy(
                        cb.asc(cb.<Integer>selectCase()
                                .when(cb.like(title, prefix, '\\'), 0)
                                .otherwise(1)),
                        cb.asc(root.get("title"))
                );
            }

            return cb.or(
                    cb.like(title, contains, '\\'),
                    cb.like(director, contains, '\\')
            );
        };
    }

    private Movie findMovieOrThrow(Long movieId) {
        return movieRepository.findById(movieId)
                .orElseThrow(() -> new MovieNotFoundException(movieId));
    }

    private void applyRequest(Movie movie, MovieRequest request) {
        movie.setTitle(request.title());
        movie.setDescription(request.description());
        movie.setDurationMinutes(request.durationMinutes());
        movie.setLanguage(request.language());
        movie.setReleaseDate(request.releaseDate());
        movie.setPosterUrl(request.posterUrl());
        movie.setTrailerUrl(request.trailerUrl());
        movie.setAgeRestriction(request.ageRestriction());
        movie.setStatus(request.status());
        movie.setDirector(request.director());
        movie.setActors(request.actors());
        movie.setGenres(resolveGenres(request.genreIds()));
    }

    private Set<Genre> resolveGenres(Set<Long> genreIds) {
        if (genreIds == null || genreIds.isEmpty()) {
            return new HashSet<>();
        }
        List<Genre> found = genreRepository.findAllById(genreIds);
        if (found.size() != genreIds.size()) {
            throw new IllegalArgumentException("Một số thể loại bạn chọn không còn tồn tại. Vui lòng chọn lại.");
        }
        return new HashSet<>(found);
    }

    private MovieResponse toResponse(Movie movie) {
        List<GenreResponse> genres = movie.getGenres().stream()
                .map(g -> new GenreResponse(g.getGenreId(), g.getName()))
                .toList();

        return new MovieResponse(
                movie.getMovieId(),
                movie.getTitle(),
                movie.getDescription(),
                movie.getDurationMinutes(),
                movie.getLanguage(),
                movie.getReleaseDate(),
                movie.getPosterUrl(),
                movie.getTrailerUrl(),
                movie.getAgeRestriction(),
                movie.getStatus(),
                movie.getDirector(),
                movie.getActors(),
                genres,
                movie.getCreatedAt(),
                movie.getUpdatedAt(),
                movie.getHotRank()
        );
    }
}