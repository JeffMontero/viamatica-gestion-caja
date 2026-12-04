namespace Viamatica.Domain.Common;

public abstract class BaseEntity
{
    public bool IsDeleted { get; set; } = false;
}