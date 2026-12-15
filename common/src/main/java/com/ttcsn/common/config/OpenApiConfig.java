package com.ttcsn.common.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Cấu hình tài liệu OpenAPI dùng chung cho các service servlet.
 *
 * <p>Service nào cũng có phần thông tin riêng (lấy từ {@code spring.application.name})
 * nhưng cùng một cách xác thực: JWT gửi qua header {@code Authorization: Bearer <token>}.
 * Khai báo security scheme ở đây để Swagger UI hiện nút Authorize cho mọi endpoint,
 * trừ webhook SePay (webhook tự xác thực bằng API key riêng).
 *
 * <p>Các service đều scan package {@code com.ttcsn} nên class này được nhặt tự động;
 * service nào không muốn có tài liệu thì đặt {@code springdoc.api-docs.enabled=false}.
 */
@Configuration
public class OpenApiConfig {

    private static final String BEARER = "bearerAuth";

    @Bean
    public OpenAPI cineRoomOpenApi(
            @Value("${spring.application.name:cine-room-service}") String serviceName) {
        return new OpenAPI()
                .info(new Info()
                        .title("CineRoom — " + serviceName)
                        .version("0.0.1")
                        .description("""
                                Tài liệu API của CineRoom (kiến trúc hướng dịch vụ).

                                - Gọi qua gateway: `http://localhost:9080/api/...`
                                - Endpoint cần đăng nhập: bấm **Authorize** và dán access token
                                  lấy từ `POST /api/auth/login`.
                                - `POST /api/sepayWebhook` không dùng JWT mà dùng API key của SePay.
                                - Đường dẫn `/internal/**` chỉ dành cho service gọi nhau.
                                """))
                .components(new Components()
                        .addSecuritySchemes(BEARER, new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT")
                                .description("Access token do POST /api/auth/login trả về")))
                .addSecurityItem(new SecurityRequirement().addList(BEARER));
    }
}
