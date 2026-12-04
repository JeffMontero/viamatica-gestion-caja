using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Viamatica.Domain.Entities;
using Viamatica.Infrastructure.Persistence;

namespace Viamatica.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
[Authorize]
public class ContractsController : ControllerBase
{
    private readonly AppDbContext _context;

    public ContractsController(AppDbContext context)
    {
        _context = context;
    }

    public record CreateContractRequest(
        int ClientId,
        int ServiceId,
        int MethodPaymentId,
        DateTimeOffset StartDate,
        DateTimeOffset EndDate
    );

    public record ChangeContractServiceRequest(int NewServiceId);
    public record ChangePaymentMethodRequest(int NewMethodPaymentId);
    public record RegisterPaymentRequest(int ClientId, int? ContractId, decimal Amount);

    [HttpGet]
    public async Task<IActionResult> GetAll([FromQuery] int? clientId = null)
    {
        var query = _context.Contracts
            .Include(c => c.Client)
            .Include(c => c.Service)
            .Include(c => c.StatusContract)
            .Include(c => c.MethodPayment)
            .AsQueryable();

        if (clientId.HasValue)
            query = query.Where(c => c.ClientId == clientId.Value);

        var contracts = await query
            .OrderByDescending(c => c.ContractId)
            .ToListAsync();

        return Ok(contracts);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] CreateContractRequest request)
    {
        var client = await _context.Clients.FirstOrDefaultAsync(c => c.ClientId == request.ClientId);
        if (client is null || !client.IsActive)
            return BadRequest(new { message = "El cliente no existe o no se encuentra activo." });

        var service = await _context.Services.FirstOrDefaultAsync(s => s.ServiceId == request.ServiceId);
        if (service is null)
            return BadRequest(new { message = "El servicio seleccionado no existe." });

        var method = await _context.MethodPayments.FirstOrDefaultAsync(m => m.MethodPaymentId == request.MethodPaymentId);
        if (method is null)
            return BadRequest(new { message = "La forma de pago seleccionada no existe." });

        if (request.EndDate <= request.StartDate)
            return BadRequest(new { message = "La fecha de fin debe ser posterior a la fecha de inicio." });

        var contract = new Contract
        {
            ClientId = request.ClientId,
            ServiceId = request.ServiceId,
            MethodPaymentId = request.MethodPaymentId,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            StatusContractId = "VIG"
        };

        _context.Contracts.Add(contract);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetAll), new { id = contract.ContractId }, contract);
    }

    [HttpPost("{id:int}/change-service")]
    public async Task<IActionResult> ChangeService(int id, [FromBody] ChangeContractServiceRequest request)
    {
        var currentContract = await _context.Contracts
            .Include(c => c.Service)
            .FirstOrDefaultAsync(c => c.ContractId == id);

        if (currentContract is null)
            return NotFound(new { message = "Contrato no encontrado." });

        var newService = await _context.Services.FirstOrDefaultAsync(s => s.ServiceId == request.NewServiceId);
        if (newService is null)
            return BadRequest(new { message = "El nuevo servicio no existe." });

        if (currentContract.ServiceId == request.NewServiceId)
            return BadRequest(new { message = "El contrato ya tiene asignado ese servicio." });

        if (currentContract.StatusContractId is "CAN" or "SUS")
            return BadRequest(new { message = "No se puede cambiar el servicio de un contrato cancelado o sustituido." });

        // El contrato actual pasa a SUS (Contrato sustituido)
        currentContract.StatusContractId = "SUS";

        // Se crea un nuevo registro de contrato con estado REN, conservando la EndDate original
        var renewedContract = new Contract
        {
            StartDate = DateTimeOffset.UtcNow,
            EndDate = currentContract.EndDate,
            ServiceId = newService.ServiceId,
            StatusContractId = "REN",
            ClientId = currentContract.ClientId,
            MethodPaymentId = currentContract.MethodPaymentId,
            ParentContractId = currentContract.ContractId
        };

        _context.Contracts.Add(renewedContract);
        await _context.SaveChangesAsync();

        return Ok(new
        {
            previousContract = currentContract,
            newContract = renewedContract,
            message = "Cambio de servicio aplicado: contrato anterior marcado como SUS y nuevo contrato creado conservando EndDate."
        });
    }

    [HttpPost("{id:int}/cancel")]
    public async Task<IActionResult> Cancel(int id)
    {
        var contract = await _context.Contracts.FirstOrDefaultAsync(c => c.ContractId == id);
        if (contract is null)
            return NotFound(new { message = "Contrato no encontrado." });

        if (contract.StatusContractId == "CAN")
            return BadRequest(new { message = "El contrato ya se encuentra cancelado." });

        contract.StatusContractId = "CAN";
        contract.EndDate = DateTimeOffset.UtcNow;

        await _context.SaveChangesAsync();
        return Ok(new { message = "Contrato cancelado y fecha de finalización actualizada.", contract });
    }

    [HttpPatch("{id:int}/payment-method")]
    public async Task<IActionResult> ChangePaymentMethod(int id, [FromBody] ChangePaymentMethodRequest request)
    {
        var contract = await _context.Contracts.FirstOrDefaultAsync(c => c.ContractId == id);
        if (contract is null)
            return NotFound(new { message = "Contrato no encontrado." });

        if (contract.StatusContractId is "CAN" or "SUS")
            return BadRequest(new { message = "No se puede cambiar la forma de pago de un contrato cancelado o sustituido." });

        var method = await _context.MethodPayments.FirstOrDefaultAsync(m => m.MethodPaymentId == request.NewMethodPaymentId);
        if (method is null)
            return BadRequest(new { message = "Forma de pago no válida." });

        contract.MethodPaymentId = request.NewMethodPaymentId;
        await _context.SaveChangesAsync();

        return Ok(new { message = "Forma de pago actualizada.", contract });
    }

    [HttpPost("payments")]
    public async Task<IActionResult> RegisterPayment([FromBody] RegisterPaymentRequest request)
    {
        if (request.Amount <= 0)
            return BadRequest(new { message = "El monto del pago debe ser mayor a cero." });

        var client = await _context.Clients.FirstOrDefaultAsync(c => c.ClientId == request.ClientId);
        if (client is null)
            return NotFound(new { message = "Cliente no encontrado." });

        if (request.ContractId.HasValue)
        {
            var contractExists = await _context.Contracts.AnyAsync(c => c.ContractId == request.ContractId.Value);
            if (!contractExists)
                return BadRequest(new { message = "El contrato indicado no existe." });
        }

        var payment = new Payment
        {
            PaymentDate = DateTimeOffset.UtcNow,
            Amount = request.Amount,
            ClientId = request.ClientId,
            ContractId = request.ContractId
        };

        _context.Payments.Add(payment);
        await _context.SaveChangesAsync();

        return Ok(payment);
    }

    [HttpGet("payments")]
    public async Task<IActionResult> GetPayments([FromQuery] int? clientId = null)
    {
        var query = _context.Payments
            .Include(p => p.Client)
            .Include(p => p.Contract)
                .ThenInclude(c => c!.Service)
            .AsQueryable();

        if (clientId.HasValue)
            query = query.Where(p => p.ClientId == clientId.Value);

        var payments = await query
            .OrderByDescending(p => p.PaymentDate)
            .ToListAsync();

        return Ok(payments);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var contract = await _context.Contracts.FirstOrDefaultAsync(c => c.ContractId == id);
        if (contract is null)
            return NotFound(new { message = "Contrato no encontrado." });

        contract.IsDeleted = true;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Contrato eliminado lógicamente." });
    }
}