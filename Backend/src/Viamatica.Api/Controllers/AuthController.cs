using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Viamatica.Application.Validators;
using Viamatica.Domain.Entities;
using Viamatica.Infrastructure.Persistence;

namespace Viamatica.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private readonly AppDbContext _context;
    private readonly IConfiguration _configuration;

    public AuthController(AppDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    public record LoginRequest(string Username, string Password);
    public record RecoverPasswordRequest(string Username, string Email, string NewPassword);

    [HttpPost("login")]
    public async Task<IActionResult> Login([FromBody] LoginRequest request)
    {
        var user = await _context.Users
            .Include(u => u.Rol)
            .FirstOrDefaultAsync(u => u.Username == request.Username);

        if (user is null)
            return Unauthorized(new { message = "Credenciales inválidas." });

        if (user.IsLocked || user.UserStatusId == "BLO")
            return BadRequest(new { message = "El usuario está bloqueado por intentos fallidos." });

        if (user.UserStatusId != "ACT")
            return BadRequest(new { message = "El usuario no se encuentra activo." });

        if (!user.IsApproved)
            return BadRequest(new { message = "El usuario está pendiente de aprobación por un Administrador." });

        bool validPassword = VerifyOrUpgradePassword(user, request.Password);
        if (!validPassword)
        {
            user.FailedAttempts += 1;
            if (user.FailedAttempts >= 3)
            {
                user.IsLocked = true;
                user.UserStatusId = "BLO";
            }
            await _context.SaveChangesAsync();
            return Unauthorized(new { message = "Credenciales inválidas.", failedAttempts = user.FailedAttempts });
        }

        user.FailedAttempts = 0;
        user.IsSessionActive = true;
        user.LastLogin = DateTimeOffset.UtcNow;
        await _context.SaveChangesAsync();

        var token = GenerateJwtToken(user);
        return Ok(new
        {
            token,
            userId = user.UserId,
            username = user.Username,
            role = user.Rol?.RolName ?? "Usuario"
        });
    }

    [Authorize]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var userId))
            return Unauthorized();

        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == userId);
        if (user is not null)
        {
            user.IsSessionActive = false;
            await _context.SaveChangesAsync();
        }

        return Ok(new { message = "Sesión cerrada correctamente." });
    }

    [HttpPost("recover-password")]
    public async Task<IActionResult> RecoverPassword([FromBody] RecoverPasswordRequest request)
    {
        var user = await _context.Users
            .FirstOrDefaultAsync(u => u.Username == request.Username && u.Email == request.Email);

        if (user is null)
            return NotFound(new { message = "No existe un usuario con ese username y correo." });

        try
        {
            DomainValidators.ValidatePassword(request.NewPassword);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        user.PasswordHash = HashPassword(request.NewPassword);
        user.IsLocked = false;
        user.FailedAttempts = 0;
        user.UserStatusId = "ACT";
        user.ResetToken = Convert.ToHexString(RandomNumberGenerator.GetBytes(16));
        user.ResetTokenExpires = DateTimeOffset.UtcNow.AddHours(1);

        await _context.SaveChangesAsync();
        return Ok(new { message = "Contraseña actualizada correctamente." });
    }

    [Authorize]
    [HttpGet("menu")]
    public async Task<IActionResult> GetMenu()
    {
        var roleName = User.FindFirstValue(ClaimTypes.Role);
        if (string.IsNullOrWhiteSpace(roleName))
            return Unauthorized();

        var menus = await _context.RoleMenus
            .Include(rm => rm.Rol)
            .Include(rm => rm.Menu)
            .Where(rm => rm.Rol != null && rm.Rol.RolName == roleName && rm.Menu != null && !rm.Menu.IsDeleted)
            .OrderBy(rm => rm.Menu!.SortOrder)
            .Select(rm => new
            {
                rm.Menu!.MenuId,
                rm.Menu.Title,
                rm.Menu.Route,
                rm.Menu.Icon,
                rm.Menu.SortOrder
            })
            .ToListAsync();

        return Ok(menus);
    }

    private string GenerateJwtToken(User user)
    {
        var jwtSection = _configuration.GetSection("Jwt");
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtSection["Key"]!));
        var creds = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);

        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.UserId.ToString()),
            new(ClaimTypes.Name, user.Username),
            new(ClaimTypes.Role, user.Rol?.RolName ?? string.Empty)
        };

        var expireMinutes = int.TryParse(jwtSection["ExpireMinutes"], out var mins) ? mins : 240;

        var token = new JwtSecurityToken(
            issuer: jwtSection["Issuer"],
            audience: jwtSection["Audience"],
            claims: claims,
            expires: DateTime.UtcNow.AddMinutes(expireMinutes),
            signingCredentials: creds
        );

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    public static string HashPassword(string password)
    {
        byte[] salt = RandomNumberGenerator.GetBytes(16);
        byte[] hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 100_000, HashAlgorithmName.SHA256, 32);
        return $"{Convert.ToHexString(salt)}:{Convert.ToHexString(hash)}";
    }

    private static bool VerifyOrUpgradePassword(User user, string plainPassword)
    {
        if (!user.PasswordHash.Contains(':'))
        {
            // Soporta seed inicial de prueba y lo actualiza a PBKDF2
            if (user.PasswordHash == plainPassword)
            {
                user.PasswordHash = HashPassword(plainPassword);
                return true;
            }
            return false;
        }

        var parts = user.PasswordHash.Split(':');
        if (parts.Length != 2) return false;

        byte[] salt = Convert.FromHexString(parts[0]);
        byte[] expectedHash = Convert.FromHexString(parts[1]);
        byte[] actualHash = Rfc2898DeriveBytes.Pbkdf2(plainPassword, salt, 100_000, HashAlgorithmName.SHA256, 32);

        return CryptographicOperations.FixedTimeEquals(actualHash, expectedHash);
    }
}