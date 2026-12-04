using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Viamatica.Domain.Entities;
using Viamatica.Infrastructure.Persistence;

namespace Viamatica.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class TurnsAndCashController : ControllerBase
{
    private readonly AppDbContext _context;

    public TurnsAndCashController(AppDbContext context)
    {
        _context = context;
    }

    public record CreateCashRequest(string CashDescription);
    public record AssignUserCashRequest(int UserId, int CashId);
    public record CreateTurnRequest(int CashId, string AttentionTypeId, int? ClientId);
    public record UpdateTurnStatusRequest(int AttentionStatusId, int? UserCajeroId);

    [HttpGet("cashes")]
    public async Task<IActionResult> GetCashes()
    {
        var cashes = await _context.Cashes
            .OrderBy(c => c.CashId)
            .Select(c => new
            {
                c.CashId,
                c.CashDescription,
                c.Active,
                c.ActiveUserId,
                AssignedUsersCount = _context.UserCashes.Count(uc => uc.CashId == c.CashId && !uc.IsDeleted),
                AssignedUsers = _context.UserCashes
                    .Where(uc => uc.CashId == c.CashId && !uc.IsDeleted && uc.User != null)
                    .Select(uc => new { uc.UserId, uc.User!.Username })
                    .ToList()
            })
            .ToListAsync();

        return Ok(cashes);
    }

    [Authorize(Roles = "Administrador,Gestor")]
    [HttpPost("cashes")]
    public async Task<IActionResult> CreateCash([FromBody] CreateCashRequest request)
    {
        var cash = new Cash
        {
            CashDescription = request.CashDescription.Trim(),
            Active = "S"
        };
        _context.Cashes.Add(cash);
        await _context.SaveChangesAsync();
        return Ok(cash);
    }

    [Authorize(Roles = "Administrador,Gestor")]
    [HttpPost("cashes/assign-user")]
    public async Task<IActionResult> AssignUserToCash([FromBody] AssignUserCashRequest request)
    {
        var cash = await _context.Cashes.FirstOrDefaultAsync(c => c.CashId == request.CashId);
        if (cash is null)
            return NotFound(new { message = "Caja no encontrada." });

        var user = await _context.Users
            .Include(u => u.Rol)
            .FirstOrDefaultAsync(u => u.UserId == request.UserId);
        if (user is null)
            return NotFound(new { message = "Usuario no encontrado." });

        if (user.Rol?.RolName != "Cajero")
            return BadRequest(new { message = "Solo se pueden asignar usuarios con rol Cajero a las cajas." });

        var existing = await _context.UserCashes
            .FirstOrDefaultAsync(uc => uc.UserId == request.UserId && uc.CashId == request.CashId);

        if (existing is not null && !existing.IsDeleted)
            return BadRequest(new { message = "El usuario ya está asignado a esta caja." });

        int assignedCount = await _context.UserCashes
            .CountAsync(uc => uc.CashId == request.CashId && !uc.IsDeleted);

        if (assignedCount >= 2)
            return BadRequest(new { message = "Cada caja puede tener máximo 2 usuarios asignados." });

        if (existing is not null)
        {
            existing.IsDeleted = false;
        }
        else
        {
            _context.UserCashes.Add(new UserCash
            {
                UserId = request.UserId,
                CashId = request.CashId
            });
        }

        await _context.SaveChangesAsync();
        return Ok(new { message = "Usuario asignado a la caja correctamente." });
    }

    [Authorize(Roles = "Administrador,Gestor")]
    [HttpDelete("cashes/{cashId:int}/users/{userId:int}")]
    public async Task<IActionResult> UnassignUserFromCash(int cashId, int userId)
    {
        var assignment = await _context.UserCashes
            .FirstOrDefaultAsync(uc => uc.CashId == cashId && uc.UserId == userId);
        if (assignment is null)
            return NotFound(new { message = "Asignación no encontrada." });

        assignment.IsDeleted = true;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Usuario desasignado de la caja." });
    }

    [HttpPost("cashes/{cashId:int}/claim")]
    public async Task<IActionResult> ClaimCash(int cashId)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var userId))
            return Unauthorized();

        var cash = await _context.Cashes.FirstOrDefaultAsync(c => c.CashId == cashId);
        if (cash is null)
            return NotFound(new { message = "Caja no encontrada." });

        if (cash.Active != "S")
            return BadRequest(new { message = "La caja no se encuentra activa." });

        bool isAssigned = await _context.UserCashes
            .AnyAsync(uc => uc.CashId == cashId && uc.UserId == userId && !uc.IsDeleted);

        if (!isAssigned)
            return Forbid();

        if (cash.ActiveUserId.HasValue && cash.ActiveUserId.Value != userId)
            return Conflict(new { message = "Esta caja ya está siendo utilizada por otro usuario." });

        cash.ActiveUserId = userId;
        await _context.SaveChangesAsync();

        return Ok(new { message = "Caja tomada para operación.", cash.CashId, cash.ActiveUserId });
    }

    [HttpPost("cashes/{cashId:int}/release")]
    public async Task<IActionResult> ReleaseCash(int cashId)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var userId))
            return Unauthorized();

        var cash = await _context.Cashes.FirstOrDefaultAsync(c => c.CashId == cashId);
        if (cash is null)
            return NotFound(new { message = "Caja no encontrada." });

        if (cash.ActiveUserId.HasValue && cash.ActiveUserId.Value != userId)
            return Conflict(new { message = "Solo el usuario que ocupa la caja puede liberarla." });

        cash.ActiveUserId = null;
        await _context.SaveChangesAsync();

        return Ok(new { message = "Caja liberada correctamente.", cash.CashId });
    }

    [HttpGet("turns")]
    public async Task<IActionResult> GetTurns([FromQuery] DateTime? date = null)
    {
        var baseDate = (date ?? DateTime.UtcNow).Date;
        var targetDate = new DateTimeOffset(baseDate, TimeSpan.Zero);
        var nextDay = targetDate.AddDays(1);

        var turns = await _context.Turns
            .Include(t => t.Cash)
            .Include(t => t.AttentionType)
            .Include(t => t.AttentionStatus)
            .Where(t => t.Date >= targetDate && t.Date < nextDay)
            .OrderBy(t => t.TurnId)
            .ToListAsync();

        return Ok(turns);
    }

    [HttpPost("turns")]
    public async Task<IActionResult> CreateTurn([FromBody] CreateTurnRequest request)
    {
        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        if (!int.TryParse(userIdClaim, out var gestorId))
            return Unauthorized();

        var attentionType = await _context.AttentionTypes
            .FirstOrDefaultAsync(at => at.AttentionTypeId == request.AttentionTypeId);
        if (attentionType is null)
            return BadRequest(new { message = "Tipo de atención inválido." });

        var cash = await _context.Cashes.FirstOrDefaultAsync(c => c.CashId == request.CashId);
        if (cash is null)
            return NotFound(new { message = "Caja no encontrada." });

        if (request.ClientId.HasValue)
        {
            bool clientExists = await _context.Clients.AnyAsync(c => c.ClientId == request.ClientId.Value);
            if (!clientExists)
                return BadRequest(new { message = "El cliente indicado no existe." });
        }

        var pendingStatus = await _context.AttentionStatuses
            .FirstOrDefaultAsync(s => s.Description == "Pendiente");
        if (pendingStatus is null)
            return BadRequest(new { message = "Estado 'Pendiente' no configurado." });

        var nextCode = await _context.Database
            .SqlQueryRaw<string>("SELECT fn_generate_next_turn_code({0}) AS \"Value\"", request.AttentionTypeId)
            .SingleAsync();

        var turn = new Turn
        {
            Description = nextCode,
            Date = DateTimeOffset.UtcNow,
            CashId = request.CashId,
            UserGestorId = gestorId,
            UserCajeroId = cash.ActiveUserId,
            AttentionTypeId = request.AttentionTypeId,
            AttentionStatusId = pendingStatus.StatusId
        };

        _context.Turns.Add(turn);
        await _context.SaveChangesAsync();

        if (request.ClientId.HasValue)
        {
            _context.Attentions.Add(new Attention
            {
                TurnId = turn.TurnId,
                ClientId = request.ClientId.Value,
                AttentionTypeId = request.AttentionTypeId,
                AttentionStatusId = pendingStatus.StatusId,
                CreatedAt = DateTimeOffset.UtcNow
            });
            await _context.SaveChangesAsync();
        }

        return Ok(turn);
    }

    [HttpPatch("turns/{turnId:int}/status")]
    public async Task<IActionResult> UpdateTurnStatus(int turnId, [FromBody] UpdateTurnStatusRequest request)
    {
        var turn = await _context.Turns.FirstOrDefaultAsync(t => t.TurnId == turnId);
        if (turn is null)
            return NotFound(new { message = "Turno no encontrado." });

        bool statusExists = await _context.AttentionStatuses.AnyAsync(s => s.StatusId == request.AttentionStatusId);
        if (!statusExists)
            return BadRequest(new { message = "Estado de atención no válido." });

        turn.AttentionStatusId = request.AttentionStatusId;
        if (request.UserCajeroId.HasValue)
            turn.UserCajeroId = request.UserCajeroId.Value;

        await _context.SaveChangesAsync();
        return Ok(turn);
    }

    [HttpDelete("turns/{turnId:int}")]
    public async Task<IActionResult> DeleteTurn(int turnId)
    {
        var turn = await _context.Turns.FirstOrDefaultAsync(t => t.TurnId == turnId);
        if (turn is null)
            return NotFound(new { message = "Turno no encontrado." });

        turn.IsDeleted = true;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Turno eliminado lógicamente." });
    }

    [HttpGet("attention-types")]
    public async Task<IActionResult> GetAttentionTypes()
    {
        return Ok(await _context.AttentionTypes.OrderBy(a => a.AttentionTypeId).ToListAsync());
    }

    [HttpGet("attention-statuses")]
    public async Task<IActionResult> GetAttentionStatuses()
    {
        return Ok(await _context.AttentionStatuses.OrderBy(s => s.StatusId).ToListAsync());
    }

    [HttpGet("summary")]
    public async Task<IActionResult> GetSummary([FromQuery] DateTime? date = null)
    {
        var baseDate = (date ?? DateTime.UtcNow).Date;
        var targetDate = new DateTimeOffset(baseDate, TimeSpan.Zero);
        var nextDay = targetDate.AddDays(1);

        var userIdClaim = User.FindFirstValue(ClaimTypes.NameIdentifier);
        int.TryParse(userIdClaim, out var currentUserId);
        var currentRole = User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;

        var attendedStatusId = await _context.AttentionStatuses
            .Where(s => s.Description == "Atendido")
            .Select(s => s.StatusId)
            .FirstOrDefaultAsync();

        var dayTurnsQuery = _context.Turns
            .Where(t => t.Date >= targetDate && t.Date < nextDay);

        if (currentRole == "Gestor" && currentUserId > 0)
            dayTurnsQuery = dayTurnsQuery.Where(t => t.UserGestorId == currentUserId);
        else if (currentRole == "Cajero" && currentUserId > 0)
            dayTurnsQuery = dayTurnsQuery.Where(t => t.UserCajeroId == currentUserId);

        var turnsTodayCount = await dayTurnsQuery.CountAsync();

        var attendedTodayCount = attendedStatusId > 0
            ? await dayTurnsQuery.CountAsync(t => t.AttentionStatusId == attendedStatusId)
            : 0;

        var pendingUsersQuery = _context.Users
            .Include(u => u.Rol)
            .Where(u => !u.IsApproved);

        if (currentRole == "Gestor" && currentUserId > 0)
            pendingUsersQuery = pendingUsersQuery.Where(u => u.UserCreate == currentUserId);

        var pendingApprovals = await pendingUsersQuery
            .OrderByDescending(u => u.CreationDate)
            .Select(u => new
            {
                u.UserId,
                u.Username,
                u.Email,
                Role = u.Rol != null ? u.Rol.RolName : string.Empty,
                u.CreationDate
            })
            .ToListAsync();

        var usersByStatus = await _context.Users
            .GroupBy(u => u.UserStatusId)
            .Select(g => new { StatusId = g.Key, Count = g.Count() })
            .ToListAsync();

        var userIndicators = new
        {
            totalUsers = await _context.Users.CountAsync(),
            activeSessions = await _context.Users.CountAsync(u => u.IsSessionActive),
            inactiveSessions = await _context.Users.CountAsync(u => !u.IsSessionActive),
            activeUsers = await _context.Users.CountAsync(u => u.UserStatusId == "ACT"),
            inactiveUsers = await _context.Users.CountAsync(u => u.UserStatusId == "INA"),
            lockedUsers = await _context.Users.CountAsync(u => u.IsLocked || u.UserStatusId == "BLO")
        };

        var cashesSummary = await _context.Cashes
            .Select(c => new
            {
                c.CashId,
                c.CashDescription,
                c.Active,
                c.ActiveUserId,
                TurnsToday = _context.Turns.Count(t => t.CashId == c.CashId && t.Date >= targetDate && t.Date < nextDay)
            })
            .ToListAsync();

        var cajerosSummary = await _context.Users
            .Include(u => u.Rol)
            .Where(u => u.Rol != null && u.Rol.RolName == "Cajero")
            .Select(u => new
            {
                u.UserId,
                u.Username,
                u.IsSessionActive,
                u.UserStatusId,
                TurnsAssigned = _context.Turns.Count(t => t.UserCajeroId == u.UserId && t.Date >= targetDate && t.Date < nextDay),
                TurnsAttended = attendedStatusId > 0
                    ? _context.Turns.Count(t => t.UserCajeroId == u.UserId && t.Date >= targetDate && t.Date < nextDay && t.AttentionStatusId == attendedStatusId)
                    : 0
            })
            .ToListAsync();

        var gestoresSummary = await _context.Users
            .Include(u => u.Rol)
            .Where(u => u.Rol != null && u.Rol.RolName == "Gestor")
            .Select(u => new
            {
                u.UserId,
                u.Username,
                u.IsSessionActive,
                u.UserStatusId,
                TurnsCreated = _context.Turns.Count(t => t.UserGestorId == u.UserId && t.Date >= targetDate && t.Date < nextDay),
                TurnsAttended = attendedStatusId > 0
                    ? _context.Turns.Count(t => t.UserGestorId == u.UserId && t.Date >= targetDate && t.Date < nextDay && t.AttentionStatusId == attendedStatusId)
                    : 0
            })
            .ToListAsync();

        return Ok(new
        {
            date = targetDate,
            turnsTodayCount,
            attendedTodayCount,
            pendingApprovalsCount = pendingApprovals.Count,
            pendingApprovals,
            usersByStatus,
            userIndicators,
            cashesSummary,
            cajerosSummary,
            gestoresSummary
        });
    }
}