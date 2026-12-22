# Stage 1: Build dự án bằng SDK 9.0
FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

# Copy toàn bộ mã nguồn vào trong container
COPY . .

# Publish trực tiếp project HQ.Backend để tránh chọn nhầm project test
RUN dotnet restore HQ.Backend/HQ.Backend.csproj && \
    dotnet publish HQ.Backend/HQ.Backend.csproj -c Release --no-restore -o /app/publish

# Stage 2: Chạy ứng dụng bằng Runtime 9.0 (Sử dụng bản Alpine để đảm bảo đầy đủ lệnh hệ thống shell)
FROM mcr.microsoft.com/dotnet/aspnet:9.0-alpine AS final
WORKDIR /app
COPY --from=build /app/publish .

# Cấu hình Port động theo biến PORT của Railway (mặc định 8080)
EXPOSE 8080

ENTRYPOINT ["sh", "-c", "ASPNETCORE_URLS=http://+:${PORT:-8080} exec dotnet HQ.Backend.dll"]
