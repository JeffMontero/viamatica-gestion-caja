using Viamatica.Domain.Common;

namespace Viamatica.Domain.Entities;

public class Cash : BaseEntity
{
    public int CashId { get; set; }
    public string CashDescription { get; set; } = string.Empty;
    public string Active { get; set; } = "S";
    public int? ActiveUserId { get; set; }
}

public class UserCash : BaseEntity
{
    public int UserId { get; set; }
    public int CashId { get; set; }

    public User? User { get; set; }
    public Cash? Cash { get; set; }
}

public class AttentionType : BaseEntity
{
    public string AttentionTypeId { get; set; } = string.Empty;
    public string Prefix { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class AttentionStatus : BaseEntity
{
    public int StatusId { get; set; }
    public string Description { get; set; } = string.Empty;
}

public class Turn : BaseEntity
{
    public int TurnId { get; set; }
    public string Description { get; set; } = string.Empty; 
    public DateTimeOffset Date { get; set; } = DateTimeOffset.UtcNow;
    public int CashId { get; set; }
    public int UserGestorId { get; set; }
    public int? UserCajeroId { get; set; }
    public string AttentionTypeId { get; set; } = string.Empty;
    public int AttentionStatusId { get; set; }

    public Cash? Cash { get; set; }
    public AttentionType? AttentionType { get; set; }
    public AttentionStatus? AttentionStatus { get; set; }
}

public class Attention : BaseEntity
{
    public int AttentionId { get; set; }
    public int TurnId { get; set; }
    public int ClientId { get; set; }
    public string AttentionTypeId { get; set; } = string.Empty;
    public int AttentionStatusId { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    public Turn? Turn { get; set; }
    public Client? Client { get; set; }
}