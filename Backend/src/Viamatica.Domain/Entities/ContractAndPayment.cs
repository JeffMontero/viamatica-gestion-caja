using Viamatica.Domain.Common;

namespace Viamatica.Domain.Entities;

public class StatusContract : BaseEntity
{
    public string StatusId { get; set; } = string.Empty;
    public string Description { get; set; } = string.Empty;
}

public class MethodPayment : BaseEntity
{
    public int MethodPaymentId { get; set; }
    public string Description { get; set; } = string.Empty;
}

public class Contract : BaseEntity
{
    public int ContractId { get; set; }
    public DateTimeOffset StartDate { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset EndDate { get; set; }
    public int ServiceId { get; set; }
    public string StatusContractId { get; set; } = "VIG";
    public int ClientId { get; set; }
    public int MethodPaymentId { get; set; }
    public int? ParentContractId { get; set; }

    public Service? Service { get; set; }
    public StatusContract? StatusContract { get; set; }
    public Client? Client { get; set; }
    public MethodPayment? MethodPayment { get; set; }
}

public class Payment : BaseEntity
{
    public int PaymentId { get; set; }
    public DateTimeOffset PaymentDate { get; set; } = DateTimeOffset.UtcNow;
    public decimal Amount { get; set; }
    public int ClientId { get; set; }
    public int? ContractId { get; set; }

    public Client? Client { get; set; }
    public Contract? Contract { get; set; }
}