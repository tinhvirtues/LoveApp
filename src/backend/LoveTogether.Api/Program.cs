using System.Text;
using LoveTogether.Api.Data;
using LoveTogether.Api.Hubs;
using LoveTogether.Api.Models;
using LoveTogether.Api.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddControllers();
builder.Services.AddEndpointsApiExplorer();
builder.Services.AddSwaggerGen();
builder.Services.AddSignalR();

var connectionString = builder.Configuration.GetConnectionString("PostgreSql")
    ?? throw new InvalidOperationException(
        "Không tìm thấy ConnectionStrings:PostgreSql. Hãy cấu hình bằng User Secrets khi dev hoặc biến môi trường khi publish.");

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString, npgsqlOptions =>
    {
        npgsqlOptions.EnableRetryOnFailure(
            maxRetryCount: 3,
            maxRetryDelay: TimeSpan.FromSeconds(5),
            errorCodesToAdd: null);
    }));

builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddScoped<JwtTokenService>();
builder.Services.AddScoped<WebPushService>();
builder.Services.AddHostedService<ScheduledGiftWorker>();

// Chỉ cần CORS khi chạy Vue dev server riêng ở localhost:5173.
// Khi publish, Vue được serve cùng domain với ASP.NET Core nên không cần CORS.
builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendDevelopment", policy =>
        policy.WithOrigins("http://localhost:5173", "http://localhost:4173")
            .AllowAnyHeader()
            .AllowAnyMethod()
            .AllowCredentials());
});

var jwtKey = builder.Configuration["Jwt:Key"]
    ?? throw new InvalidOperationException(
        "Jwt:Key is missing. Hãy cấu hình bằng User Secrets hoặc biến môi trường.");
var jwtIssuer = builder.Configuration["Jwt:Issuer"];
var jwtAudience = builder.Configuration["Jwt:Audience"];

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtIssuer,
            ValidAudience = jwtAudience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtKey)),
            ClockSkew = TimeSpan.FromSeconds(30)
        };

        // SignalR WebSocket gửi JWT qua query string.
        options.Events = new JwtBearerEvents
        {
            OnMessageReceived = context =>
            {
                var accessToken = context.Request.Query["access_token"];
                if (!string.IsNullOrWhiteSpace(accessToken) &&
                    context.HttpContext.Request.Path.StartsWithSegments("/hubs/love"))
                {
                    context.Token = accessToken;
                }

                return Task.CompletedTask;
            }
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddMemoryCache();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseSwagger();
    app.UseSwaggerUI();
    app.UseCors("FrontendDevelopment");
}

// Vue production build được copy vào wwwroot trước khi dotnet publish.
app.UseDefaultFiles();
app.UseStaticFiles();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();
app.MapHub<LoveHub>("/hubs/love");
app.MapGet("/health", async (AppDbContext db) =>
{
    var databaseOk = await db.Database.CanConnectAsync();
    return databaseOk
        ? Results.Ok(new { status = "ok", database = "PostgreSQL", utc = DateTime.UtcNow })
        : Results.Problem("Không kết nối được PostgreSQL.", statusCode: 503);
});

// Vue Router history mode: route không thuộc /api hoặc /hubs sẽ trả index.html.
app.MapFallbackToFile("index.html");

// Không tạo schema và KHÔNG seed dữ liệu khi app khởi động.
// Database/schema/data được quản lý thủ công bằng các script trong thư mục database.
try
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (!await db.Database.CanConnectAsync())
        throw new InvalidOperationException("Không thể kết nối PostgreSQL.");
}
catch (Exception ex)
{
    app.Logger.LogCritical(ex,
        "Không thể kết nối PostgreSQL. Kiểm tra ConnectionStrings__PostgreSql và PostgreSQL service.");
    throw;
}

app.Run();
