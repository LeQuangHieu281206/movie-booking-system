# syntax=docker/dockerfile:1
# Một image chứa cả 8 service Java (7 service + eureka-server).
# Thay vì nhồi 8 fat jar (mỗi jar lặp lại toàn bộ thư viện), image bung jar ra:
#   /app/<service>/            -> classes + resources của service
#   /app/<service>/lib/        -> jar riêng của service đó
#   /app/lib/                  -> jar giống hệt nhau ở CẢ 8 service (chỉ giữ 1 bản)
#   /app/store/               -> mỗi jar duy nhất (theo nội dung) chỉ nằm 1 bản
# Container chọn service bằng `command` trong docker-compose.yml:
#   java -cp /app/<service>:/app/<service>/lib/* <MainClass>
# /app/<service>/lib/* chỉ chứa symlink tới /app/store, nên mỗi service vẫn nhìn thấy
# đúng bộ thư viện của mình — không có chuyện service servlet nhận nhầm webflux/JPA
# của service khác (an toàn hơn gộp mọi jar vào một classpath chung).
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src

# Layer 1: chỉ pom.xml. Đổi source Java không làm mất layer tải dependency.
COPY pom.xml ./
COPY common/pom.xml common/
COPY api-gateway/pom.xml api-gateway/
COPY eureka-server/pom.xml eureka-server/
COPY user-service/pom.xml user-service/
COPY movie-service/pom.xml movie-service/
COPY venue-service/pom.xml venue-service/
COPY booking-service/pom.xml booking-service/
COPY payment-service/pom.xml payment-service/
COPY notification-service/pom.xml notification-service/
# Cache ~/.m2 trong BuildKit: lần build sau chỉ tải phần còn thiếu.
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -q -Dmaven.test.skip=true dependency:go-offline || true

# Layer 2: source. Chỉ layer này bị invalidate khi sửa code.
COPY . .
RUN --mount=type=cache,target=/root/.m2 mvn -B -Dmaven.test.skip=true package

# Tách lib khỏi jar trong stage riêng để image cuối không phải cài unzip.
FROM eclipse-temurin:21-jre-alpine AS unpack
RUN apk add --no-cache unzip
COPY --from=build /src/api-gateway/target/api-gateway-*.jar /tmp/jars/api-gateway.jar
COPY --from=build /src/eureka-server/target/eureka-server-*.jar /tmp/jars/eureka-server.jar
COPY --from=build /src/user-service/target/user-service-*.jar /tmp/jars/user-service.jar
COPY --from=build /src/movie-service/target/movie-service-*.jar /tmp/jars/movie-service.jar
COPY --from=build /src/venue-service/target/venue-service-*.jar /tmp/jars/venue-service.jar
COPY --from=build /src/booking-service/target/booking-service-*.jar /tmp/jars/booking-service.jar
COPY --from=build /src/payment-service/target/payment-service-*.jar /tmp/jars/payment-service.jar
COPY --from=build /src/notification-service/target/notification-service-*.jar /tmp/jars/notification-service.jar
RUN set -eux; \
    mkdir -p /out/store; \
    for j in /tmp/jars/*.jar; do \
        svc="$(basename "$j" .jar)"; \
        mkdir -p "/out/$svc" "/out/$svc/lib" /tmp/x; \
        unzip -q -o "$j" 'BOOT-INF/classes/*' -d /tmp/x; \
        cp -a "/tmp/x/BOOT-INF/classes/." "/out/$svc/"; \
        rm -rf /tmp/x; \
        unzip -q -o -j "$j" 'BOOT-INF/lib/*' -d "/out/$svc/lib"; \
    done; \
    for f in /out/*/lib/*.jar; do \
        h="$(md5sum "$f" | cut -c1-32)"; \
        name="$(basename "$f")"; \
        svc="$(basename "$(dirname "$(dirname "$f")")")"; \
        [ -f "/out/store/$h-$name" ] || mv "$f" "/out/store/$h-$name"; \
        [ -f "$f" ] && rm -f "$f"; \
        ln -sf "../../store/$h-$name" "/out/$svc/lib/$name"; \
    done; \
    rm -rf /tmp/jars

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app \
    && apk add --no-cache tzdata
COPY --from=unpack /out/ /app/
ENV TZ=Asia/Ho_Chi_Minh
USER app
ENTRYPOINT ["java"]
