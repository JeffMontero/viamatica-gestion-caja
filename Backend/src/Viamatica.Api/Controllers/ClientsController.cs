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
[Authorize]
public class ClientsController : ControllerBase
{
    private readonly AppDbContext _context;

    public ClientsController(AppDbContext context)
    {
        _context = context;
    }

    public record ClientRequest(
        string Name,
        string LastName,
        string Identification,
        string Email,
        string PhoneNumber,
        string Address,
        string ReferenceAddress
    );

    public record ChangeClientStatusRequest(bool IsActive);

    public class ClientImportRow
    {
        public string Name { get; set; } = string.Empty;
        public string LastName { get; set; } = string.Empty;
        public string Identification { get; set; } = string.Empty;
        public string Email { get; set; } = string.Empty;
        public string PhoneNumber { get; set; } = string.Empty;
        public string Address { get; set; } = string.Empty;
        public string ReferenceAddress { get; set; } = string.Empty;
    }

    [HttpGet]
    public async Task<IActionResult> GetAll()
    {
        var clients = await _context.Clients
            .OrderByDescending(c => c.ClientId)
            .ToListAsync();

        return Ok(clients);
    }

    [HttpGet("by-identification/{identification}")]
    public async Task<IActionResult> GetByIdentification(string identification)
    {
        var client = await _context.Clients
            .FirstOrDefaultAsync(c => c.Identification == identification);

        if (client is null)
            return NotFound(new { message = "Cliente no encontrado con esa identificación." });

        return Ok(client);
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] ClientRequest request)
    {
        try
        {
            DomainValidators.ValidateClientData(
                request.Identification,
                request.PhoneNumber,
                request.Address,
                request.ReferenceAddress
            );
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        bool exists = await _context.Clients
            .IgnoreQueryFilters()
            .AnyAsync(c => c.Identification == request.Identification);
        if (exists)
            return Conflict(new { message = "Ya existe un cliente registrado con esa identificación." });

        var client = new Client
        {
            Name = request.Name.Trim(),
            LastName = request.LastName.Trim(),
            Identification = request.Identification.Trim(),
            Email = request.Email.Trim(),
            PhoneNumber = request.PhoneNumber.Trim(),
            Address = request.Address.Trim(),
            ReferenceAddress = request.ReferenceAddress.Trim(),
            IsActive = true
        };

        _context.Clients.Add(client);
        await _context.SaveChangesAsync();

        return CreatedAtAction(nameof(GetByIdentification), new { identification = client.Identification }, client);
    }

    [HttpPut("{id:int}")]
    public async Task<IActionResult> Update(int id, [FromBody] ClientRequest request)
    {
        var client = await _context.Clients.FirstOrDefaultAsync(c => c.ClientId == id);
        if (client is null)
            return NotFound(new { message = "Cliente no encontrado." });

        try
        {
            DomainValidators.ValidateClientData(
                request.Identification,
                request.PhoneNumber,
                request.Address,
                request.ReferenceAddress
            );
        }
        catch (ArgumentException ex)
        {
            return BadRequest(new { message = ex.Message });
        }

        bool duplicateId = await _context.Clients
            .IgnoreQueryFilters()
            .AnyAsync(c => c.Identification == request.Identification && c.ClientId != id);
        if (duplicateId)
            return Conflict(new { message = "Otra cuenta ya utiliza esa identificación." });

        client.Name = request.Name.Trim();
        client.LastName = request.LastName.Trim();
        client.Identification = request.Identification.Trim();
        client.Email = request.Email.Trim();
        client.PhoneNumber = request.PhoneNumber.Trim();
        client.Address = request.Address.Trim();
        client.ReferenceAddress = request.ReferenceAddress.Trim();

        await _context.SaveChangesAsync();
        return Ok(client);
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> ChangeStatus(int id, [FromBody] ChangeClientStatusRequest request)
    {
        var client = await _context.Clients.FirstOrDefaultAsync(c => c.ClientId == id);
        if (client is null)
            return NotFound(new { message = "Cliente no encontrado." });

        client.IsActive = request.IsActive;
        await _context.SaveChangesAsync();

        return Ok(new { client.ClientId, client.IsActive, message = "Estado del cliente actualizado." });
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var client = await _context.Clients.FirstOrDefaultAsync(c => c.ClientId == id);
        if (client is null)
            return NotFound(new { message = "Cliente no encontrado." });

        client.IsDeleted = true;
        await _context.SaveChangesAsync();
        return Ok(new { message = "Cliente eliminado lógicamente." });
    }

    [HttpPost("import")]
    [Consumes("multipart/form-data")]
    public async Task<IActionResult> Import(IFormFile file)
    {
        if (file is null || file.Length == 0)
            return BadRequest(new { message = "Debe adjuntar un archivo .csv o .xlsx." });

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        var rows = new List<(int RowNumber, ClientImportRow Data)>();

        if (ext == ".csv")
        {
            using var stream = file.OpenReadStream();
            foreach (var (rowNum, cols) in CsvParsingHelper.ReadCsvRows(stream))
            {
                rows.Add((rowNum, new ClientImportRow
                {
                    Name = cols.ElementAtOrDefault(0)?.Trim() ?? string.Empty,
                    LastName = cols.ElementAtOrDefault(1)?.Trim() ?? string.Empty,
                    Identification = cols.ElementAtOrDefault(2)?.Trim() ?? string.Empty,
                    Email = cols.ElementAtOrDefault(3)?.Trim() ?? string.Empty,
                    PhoneNumber = cols.ElementAtOrDefault(4)?.Trim() ?? string.Empty,
                    Address = cols.ElementAtOrDefault(5)?.Trim() ?? string.Empty,
                    ReferenceAddress = cols.ElementAtOrDefault(6)?.Trim() ?? string.Empty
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
                rows.Add((r, new ClientImportRow
                {
                    Name = worksheet.Cell(r, 1).GetString().Trim(),
                    LastName = worksheet.Cell(r, 2).GetString().Trim(),
                    Identification = worksheet.Cell(r, 3).GetString().Trim(),
                    Email = worksheet.Cell(r, 4).GetString().Trim(),
                    PhoneNumber = worksheet.Cell(r, 5).GetString().Trim(),
                    Address = worksheet.Cell(r, 6).GetString().Trim(),
                    ReferenceAddress = worksheet.Cell(r, 7).GetString().Trim()
                }));
            }
        }
        else
        {
            return BadRequest(new { message = "Formato no soportado. Use .csv o .xlsx." });
        }

        int imported = 0;
        var errors = new List<object>();

        foreach (var (rowNumber, item) in rows)
        {
            try
            {
                if (string.IsNullOrWhiteSpace(item.Name) || string.IsNullOrWhiteSpace(item.LastName) || string.IsNullOrWhiteSpace(item.Email))
                    throw new ArgumentException("Nombres, apellidos y correo son obligatorios.");

                DomainValidators.ValidateClientData(
                    item.Identification,
                    item.PhoneNumber,
                    item.Address,
                    item.ReferenceAddress
                );

                bool exists = await _context.Clients
                    .IgnoreQueryFilters()
                    .AnyAsync(c => c.Identification == item.Identification);
                if (exists)
                {
                    errors.Add(new { row = rowNumber, identification = item.Identification, error = "Identificación ya registrada." });
                    continue;
                }

                _context.Clients.Add(new Client
                {
                    Name = item.Name.Trim(),
                    LastName = item.LastName.Trim(),
                    Identification = item.Identification.Trim(),
                    Email = item.Email.Trim(),
                    PhoneNumber = item.PhoneNumber.Trim(),
                    Address = item.Address.Trim(),
                    ReferenceAddress = item.ReferenceAddress.Trim(),
                    IsActive = true
                });
                imported++;
            }
            catch (Exception ex)
            {
                errors.Add(new { row = rowNumber, identification = item.Identification, error = ex.Message });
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