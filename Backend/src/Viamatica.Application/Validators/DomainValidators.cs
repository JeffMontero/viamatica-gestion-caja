using System.Text.RegularExpressions;

namespace Viamatica.Application.Validators;

public static partial class DomainValidators
{
    // 8-20 chars, letras y al menos un número, sin caracteres especiales
    [GeneratedRegex(@"^(?=.*[A-Za-z])(?=.*\d)[A-Za-z\d]{8,20}$")]
    private static partial Regex UsernameRegex();

    // 8-30 chars, al menos una mayúscula y al menos un número
    [GeneratedRegex(@"^(?=.*[A-Z])(?=.*\d).{8,30}$")]
    private static partial Regex PasswordRegex();

    // 10-13 dígitos numéricos
    [GeneratedRegex(@"^\d{10,13}$")]
    private static partial Regex IdentificationRegex();

    // 10 a 13 dígitos numéricos, empezando con 09
    [GeneratedRegex(@"^09\d{8,11}$")]
    private static partial Regex PhoneRegex();

    // 2 letras mayúsculas + 4 dígitos
    [GeneratedRegex(@"^[A-Z]{2}\d{4}$")]
    private static partial Regex TurnCodeRegex();

    public static void ValidateUsername(string username)
    {
        if (string.IsNullOrWhiteSpace(username) || !UsernameRegex().IsMatch(username))
            throw new ArgumentException("El nombre de usuario debe tener entre 8 y 20 caracteres, letras, al menos un número y sin caracteres especiales.");
    }

    public static void ValidatePassword(string password)
    {
        if (string.IsNullOrWhiteSpace(password) || !PasswordRegex().IsMatch(password))
            throw new ArgumentException("La contraseña debe tener entre 8 y 30 caracteres, al menos una letra mayúscula y al menos un número.");
    }

    public static void ValidateClientData(
        string identification,
        string phoneNumber,
        string address,
        string referenceAddress)
    {
        if (string.IsNullOrWhiteSpace(identification) || !IdentificationRegex().IsMatch(identification))
            throw new ArgumentException("La identificación debe tener entre 10 y 13 dígitos numéricos.");

        if (string.IsNullOrWhiteSpace(phoneNumber) || !PhoneRegex().IsMatch(phoneNumber))
            throw new ArgumentException("El teléfono debe tener entre 10 y 13 dígitos numéricos y empezar con 09.");

        if (string.IsNullOrWhiteSpace(address) || address.Trim().Length < 20 || address.Trim().Length > 100)
            throw new ArgumentException("La dirección debe tener entre 20 y 100 caracteres.");

        if (string.IsNullOrWhiteSpace(referenceAddress) || referenceAddress.Trim().Length < 20 || referenceAddress.Trim().Length > 100)
            throw new ArgumentException("La referencia de la dirección debe tener entre 20 y 100 caracteres.");
    }

    public static void ValidateTurnCode(string code)
    {
        if (string.IsNullOrWhiteSpace(code) || !TurnCodeRegex().IsMatch(code))
            throw new ArgumentException("El turno debe tener 2 letras mayúsculas y 4 números (ej: AC0001).");
    }
}