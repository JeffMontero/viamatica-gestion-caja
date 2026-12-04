using System.Security.Claims;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Viamatica.Application.Helpers;
using Viamatica.Application.Validators;
using Viamatica.Domain.Entities;
using Viamatica.Infrastructure.Persistence;

namespace Viamatica.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize(Roles = "Administrador,Gestor")]
public class UsersController : ControllerBase
{
    private readonly AppDbContext _context;

    public UsersController(AppDbContext context)
    {
        _context = context;
    }

    public record CreateUserRequest(string Username, string Email, string Password, string RoleName);
    public record UpdateUserRequest(string Username, string Email, string RoleName, string? Password);
    public record ChangeUserStatusRequest(string StatusId);

    public class UserImportRow
    {
        public string Username { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public string RoleName { get; set; } = string.Empty;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var users = await _context.Users
            .Include(u => u.Rol)
            .Include(u => u.UserStatus)
            .OrderBy(u => u.UserId)
            .Select(u => new
            {
                u.UserId,
                u.Username,
                u.Email,
                Role = u.Rol!.RolName,
                StatusId = u.UserStatusId,
                Status = u.UserStatus!.Description,
                u.IsApproved,
                u.IsLocked,
                u.IsSessionActive,
                u.CreationDate,
                u.DateApproval
            })
            .ToListAsync();

        return Ok(users);
    }

    [HttpGet("cajeros")]
    public async Task<IActionResult> GetCajeros()
    {
        var cajeros = await _context.Users
            .Include(u => u.Rol)
            .Where(u => u.Rol != null && u.Rol.RolName == "Cajero" && u.UserStatusId == "ACT" && u.IsApproved)
            .OrderBy(u => u.Username)
            .Select(u => new
            {
                u.UserId,
                u.Username,
                u.Email
            })
            .ToListAsync();

        return Ok(cajeros);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateUserRequest request)
    {
        try
        {
            DomainValidators.ValidateUsername(request.Username);
            DomainValidators.ValidatePassword(request.Password);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        if (request.RoleName is not ("Gestor" or "Cajero"))
            return BadRequest(new { message = "Solo se pueden crear usuarios con rol Gestor o Cajero." });

        bool exists = await _context.Users
            .IgnoreQueryFilters()
            .AnyAsync(u => u.Username == request.Username);
        if (exists)
            return Conflict(new { message = "El nombre de usuario ya existe." });

        var role = await _context.Roles.FirstOrDefaultAsync(r => r.RolName == request.RoleName);
        if (role is null)
            return BadRequest(new { message = "Rol no encontrado." });

        var creatorIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(creatorIdClaim, out var creatorId);
        var creatorRole = User.FindFirstValue(ClaimTypes.Role);

        bool isAdmin = creatorRole == "Administrador";

        var user = new User
        {
            Username = request.Username,
            Email = request.Email,
            PasswordHash = AuthController.HashPassword(request.Password),
            RolId = role.RolId,
            UserStatusId = "ACT",
            IsApproved = isAdmin,
            UserCreate = creatorId > 0 ? creatorId : null,
            UserApproval = isAdmin && creatorId > 0 ? creatorId : null,
            DateApproval = isAdmin ? DateTimeOffset.UtcNow : null,
            CreationDate = DateTimeOffset.UtcNow
        };

        _context.Users.Add(user);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetAll), new { id = user.UserId }, new
        {
            user.UserId,
            user.Username,
            Role = role.RolName,
            user.IsApproved,
            message = isAdmin
                ? "Usuario creado y aprobado."
                : "Usuario creado. Queda pendiente de aprobación por un Administrador."
        });
    }

    [Authorize(Roles = "Administrador")]
    [HttpPost("{id:int}/approve")]
    public async Task<IActionResult> Approve(int id)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == id);
        if (user is null)
            return NotFound(new { message = "Usuario no encontrado." });

        var adminIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(adminIdClaim, out var adminId);

        user.IsApproved = true;
        user.UserApproval = adminId > 0 ? adminId : null;
        user.DateApproval = DateTimeOffset.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Usuario aprobado correctamente.", user.UserId, user.IsApproved });
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> ChangeStatus(int id, [FromBody] ChangeUserStatusRequest request)
    {
        if (request.StatusId is not ("ACT" or "INA" or "BLO"))
            return BadRequest(new { message = "Estado inválido. Use ACT, INA o BLO." });

        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == id);
        if (user is null)
            return NotFound(new { message = "Usuario no encontrado." });

        user.UserStatusId = request.StatusId;
        user.IsLocked = request.StatusId == "BLO";
        if (request.StatusId == "ACT")
            user.FailedAttempts = 0;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Estado de usuario actualizado.", user.UserId, user.UserStatusId });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == id);
        if (user is null)
            return NotFound(new { message = "Usuario no encontrado." });

        user.IsDeleted = true;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Usuario eliminado lógicamente." });
    }

    [Authorize(Roles = "Administrador")]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] UpdateUserRequest request)
    {
        var user = await _context.Users.FirstOrDefaultAsync(u => u.UserId == id);
        if (user is null)
            return NotFound(new { message = "Usuario no encontrado." });

        try
        {
            DomainValidators.ValidateUsername(request.Username);
            if (!string.IsNullOrWhiteSpace(request.Password))
                DomainValidators.ValidatePassword(request.Password);
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        if (string.IsNullOrWhiteSpace(request.Email))
            return BadRequest(new { message = "El correo electrónico es obligatorio." });

        if (request.RoleName is not ("Gestor" or "Cajero" or "Administrador"))
            return BadRequest(new { message = "Rol inválido." });

        bool duplicate = await _context.Users
            .IgnoreQueryFilters()
            .AnyAsync(u => u.Username == request.Username && u.UserId != id);
        if (duplicate)
            return Conflict(new { message = "El nombre de usuario ya está siendo utilizado." });

        var role = await _context.Roles.FirstOrDefaultAsync(r => r.RolName == request.RoleName);
        if (role is null)
            return BadRequest(new { message = "Rol no encontrado." });

        user.Username = request.Username.Trim();
        user.Email = request.Email.Trim();
        user.RolId = role.RolId;
        if (!string.IsNullOrWhiteSpace(request.Password))
            user.PasswordHash = AuthController.HashPassword(request.Password);

        await _context.SaveChangesAsync();
        return Ok(new { message = "Usuario actualizado correctamente.", user.UserId, user.Username, Role = role.RolName });
    }

    [HttpPost("import")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> Import(IFormFile file)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { message = "Debe adjuntar un archivo .csv o .xlsx." });

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        var rows = new List<(int RowNumber, UserImportRow Data)>();

        if (ext == ".csv")
        {
            using var stream = file.OpenReadStream();
            foreach (var (rowNum, cols) in CsvParsingHelper.ReadCsvRows(stream))
            {
                rows.Add((rowNum, new UserImportRow
                {
                    Username = cols.ElementAtOrDefault(0)?.Trim() ?? string.Empty,
                    Email = cols.ElementAtOrDefault(1)?.Trim() ?? string.Empty,
                    Password = cols.ElementAtOrDefault(2)?.Trim() ?? string.Empty,
                    RoleName = cols.ElementAtOrDefault(3)?.Trim() ?? string.Empty
                }));
            }
        }
        else if (ext == ".xlsx")
        {
            using var workbook = new XLWorkbook(file.OpenReadStream());
            var worksheet = workbook.Worksheets.First();
            var lastRow = worksheet.LastRowUsed()?.RowNumber() ?? 1;

            for (int r = 2; r <= lastRow; r++)
            {
                rows.Add((r, new UserImportRow
                {
                    Username = worksheet.Cell(r, 1).GetString().Trim(),
                    Email = worksheet.Cell(r, 2).GetString().Trim(),
                    Password = worksheet.Cell(r, 3).GetString().Trim(),
                    RoleName = worksheet.Cell(r, 4).GetString().Trim()
                }));
            }
        }
        else
        {
            return BadRequest(new { message = "Formato no soportado. Use .csv o .xlsx." });
        }

        var creatorIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(creatorIdClaim, out var creatorId);
        var creatorRole = User.FindFirstValue(ClaimTypes.Role);
        bool isAdmin = creatorRole == "Administrador";

        var roles = await _context.Roles.ToDictionaryAsync(r => r.RolName, r => r.RolId, StringComparer.OrdinalIgnoreCase);
        var existingUsernames = (await _context.Users.IgnoreQueryFilters().Select(u => u.Username).ToListAsync())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        int imported = 0;
        var errors = new List<object>();

        foreach (var (rowNumber, item) in rows)
        {
            try
            {
                DomainValidators.ValidateUsername(item.Username);
                DomainValidators.ValidatePassword(item.Password);

                if (string.IsNullOrWhiteSpace(item.Email) || !item.Email.Contains('@'))
                    throw new ArgumentException("El correo electrónico no es válido.");

                if (item.RoleName is not ("Gestor" or "Cajero"))
                    throw new ArgumentException("El rol debe ser 'Gestor' o 'Cajero'.");

                if (!roles.TryGetValue(item.RoleName, out var roleId))
                    throw new ArgumentException("Rol no configurado.");

                if (!existingUsernames.Add(item.Username))
                {
                    errors.Add(new { row = rowNumber, username = item.Username, error = "El nombre de usuario ya existe o está duplicado en el archivo." });
                    continue;
                }

                _context.Users.Add(new User
                {
                    Username = item.Username,
                    Email = item.Email,
                    PasswordHash = AuthController.HashPassword(item.Password),
                    RolId = roleId,
                    UserStatusId = "ACT",
                    IsApproved = isAdmin,
                    UserCreate = creatorId > 0 ? creatorId : null,
                    UserApproval = isAdmin && creatorId > 0 ? creatorId : null,
                    DateApproval = isAdmin ? DateTimeOffset.UtcNow : null,
                    CreationDate = DateTimeOffset.UtcNow
                });
                imported++;
            }
            catch (Exception ex)
            {
                errors.Add(new { row = rowNumber, username = item.Username, error = ex.Message });
            }
        }

        if (imported > 0)
            await _context.SaveChangesAsync();

        return Ok(new
        {
            totalRows = rows.Count,
            imported,
            failed = errors.Count,
            errors
        });
    }
}