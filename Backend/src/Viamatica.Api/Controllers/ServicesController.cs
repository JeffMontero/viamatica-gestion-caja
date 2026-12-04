using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Viamatica.Domain.Entities;
using Viamatica.Infrastructure.Persistence;

namespace Viamatica.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ServicesController : ControllerBase
{
    private readonly AppDbContext _context;

    public ServicesController(AppDbContext context)
    {
        _context = context;
    }

    public record ServiceRequest(
        string ServiceName,
        string ServiceDescription,
        int SpeedMbps,
        decimal Price,
        List<string>? Devices
    );

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var services = await _context.Services
            .Include(s => s.Devices.Where(d => !d.IsDeleted))
            .OrderBy(s => s.ServiceId)
            .ToListAsync();

        return Ok(services);
    }

    [Authorize(Roles = "Administrador")]
    [HttpPost]
    public async Task<IActionResult> Create([FromBody] ServiceRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.ServiceName) || request.SpeedMbps <= 0 || request.Price <= 0)
            return BadRequest(new { message = "Nombre, velocidad (Mbps) y precio válidos son obligatorios." });

        var service = new Service
        {
            ServiceName = request.ServiceName.Trim(),
            ServiceDescription = request.ServiceDescription.Trim(),
            SpeedMbps = request.SpeedMbps,
            Price = request.Price
        };

        if (request.Devices is not null)
        {
            foreach (var devName in request.Devices.Where(d => !string.IsNullOrWhiteSpace(d)))
            {
                service.Devices.Add(new Device { DeviceName = devName.Trim() });
            }
        }

        _context.Services.Add(service);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetAll), new { id = service.ServiceId }, service);
    }

    [Authorize(Roles = "Administrador")]
    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] ServiceRequest request)
    {
        var service = await _context.Services.FirstOrDefaultAsync(s => s.ServiceId == id);
        if (service is null)
            return NotFound(new { message = "Servicio no encontrado." });

        if (string.IsNullOrWhiteSpace(request.ServiceName) || request.SpeedMbps <= 0 || request.Price <= 0)
            return BadRequest(new { message = "Nombre, velocidad (Mbps) y precio válidos son obligatorios." });

        service.ServiceName = request.ServiceName.Trim();
        service.ServiceDescription = request.ServiceDescription.Trim();
        service.SpeedMbps = request.SpeedMbps;
        service.Price = request.Price;

        await _context.SaveChangesAsync();
        return Ok(service);
    }

    [Authorize(Roles = "Administrador")]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var service = await _context.Services.FirstOrDefaultAsync(s => s.ServiceId == id);
        if (service is null)
            return NotFound(new { message = "Servicio no encontrado." });

        service.IsDeleted = true;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Servicio eliminado lógicamente." });
    }

    [HttpGet("payment-methods")]
    public async Task<IActionResult> GetPaymentMethods()
    {
        var methods = await _context.MethodPayments
            .OrderBy(m => m.MethodPaymentId)
            .ToListAsync();

        return Ok(methods);
    }
}
