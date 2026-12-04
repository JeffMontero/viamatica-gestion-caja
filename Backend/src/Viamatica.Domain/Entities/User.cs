using Viamatica.Domain.Common;

namespace Viamatica.Domain.Entities;

public class User : BaseEntity
{
    public int UserId { get; set; }
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public int RolId { get; set; }
    public string UserStatusId { get; set; } = "ACT";
    public bool IsApproved { get; set; } = false;
    public bool IsLocked { get; set; } = false;
    public bool IsSessionActive { get; set; } = false;
    public int FailedAttempts { get; set; } = 0;
    public DateTimeOffset? LastLogin { get; set; }
    public string? ResetToken { get; set; }
    public DateTimeOffset? ResetTokenExpires { get; set; }
    public DateTimeOffset CreationDate { get; set; } = DateTimeOffset.UtcNow;
    public int? UserCreate { get; set; }
    public int? UserApproval { get; set; }
    public DateTimeOffset? DateApproval { get; set; }

    public Rol? Rol { get; set; }
    public UserStatus? UserStatus { get; set; }
}

public class Rol : BaseEntity
{
    public int RolId { get; set; }
    public string RolName { get; set; } = string.Empty;
}

public class UserStatus : BaseEntity
{
    public string StatusId { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class Menu : BaseEntity
{
    public int MenuId { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Route { get; set; } = string.Empty;
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
}

public class RoleMenu
{
    public int RolId { get; set; }
    public int MenuId { get; set; }
    public Rol? Rol { get; set; }
    public Menu? Menu { get; set; }
}