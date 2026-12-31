# Stage 1: Build Vue 3 frontend
FROM node:22-alpine AS frontend-build
WORKDIR /src/frontend

COPY src/frontend/package*.json ./
RUN npm ci

COPY src/frontend/ ./
RUN npm run build

# Stage 2: Build ASP.NET Core 10 backend + bundle frontend into wwwroot
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS backend-build
WORKDIR /src/backend/LoveTogether.Api

COPY src/backend/LoveTogether.Api/LoveTogether.Api.csproj ./
RUN dotnet restore

COPY src/backend/LoveTogether.Api/ ./
RUN mkdir -p wwwroot
COPY --from=frontend-build /src/frontend/dist/ ./wwwroot/

RUN dotnet publish LoveTogether.Api.csproj -c Release -o /app/publish /p:UseAppHost=false

# Stage 3: Runtime image
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS final
WORKDIR /app

ENV ASPNETCORE_ENVIRONMENT=Production
ENV PORT=8080

COPY --from=backend-build /app/publish ./
RUN mkdir -p /app/wwwroot/uploads

EXPOSE 8080

ENTRYPOINT ["dotnet", "LoveTogether.Api.dll"]
