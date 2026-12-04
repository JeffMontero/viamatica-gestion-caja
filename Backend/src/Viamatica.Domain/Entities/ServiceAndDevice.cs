using Viamatica.Domain.Common;

namespace Viamatica.Domain.Entities;

public class Service : BaseEntity
{
    public int ServiceId { get; set; }
    public string ServiceName { get; set; } = string.Empty;
    public string ServiceDescription { get; set; } = string.Empty;
    public int SpeedMbps { get; set; }
    public decimal Price { get; set; }

    public ICollection<Device> Devices { get; set; } = new List<Device>();
}

public class Device : BaseEntity
{
    public int DeviceId { get; set; }
    public string DeviceName { get; set; } = string.Empty;
    public int ServiceId { get; set; }

    public Service? Service { get; set; }
}