FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

COPY ["Viamatica.Domain/Viamatica.Domain.csproj", "Viamatica.Domain/"]
COPY ["Viamatica.Application/Viamatica.Application.csproj", "Viamatica.Application/"]
COPY ["Viamatica.Infrastructure/Viamatica.Infrastructure.csproj", "Viamatica.Infrastructure/"]
COPY ["Viamatica.Api/Viamatica.Api.csproj", "Viamatica.Api/"]
RUN dotnet restore "Viamatica.Api/Viamatica.Api.csproj"

COPY . .
RUN dotnet publish "Viamatica.Api/Viamatica.Api.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
WORKDIR /app
EXPOSE 8080
ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Docker

COPY --from=build /app/publish .
ENTRYPOINT ["dotnet", "Viamatica.Api.dll"]
