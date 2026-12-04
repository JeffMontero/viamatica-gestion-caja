using System.Text;
using Microsoft.VisualBasic.FileIO;

namespace Viamatica.Application.Helpers;

public static class CsvParsingHelper
{
    public static List<(int RowNumber, string[] Fields)> ReadCsvRows(Stream stream, bool skipHeader = true)
    {
        var results = new List<(int RowNumber, string[] Fields)>();

        using var reader = new StreamReader(stream, Encoding.UTF8, detectEncodingFromByteOrderMarks: true, leaveOpen: true);
        using var parser = new TextFieldParser(reader)
        {
            TextFieldType = FieldType.Delimited,
            HasFieldsEnclosedInQuotes = true,
            TrimWhiteSpace = true
        };
        parser.SetDelimiters(",");

        int rowNumber = 0;
        bool isFirstRow = true;

        while (!parser.EndOfData)
        {
            rowNumber++;
            var fields = parser.ReadFields();
            if (fields is null || fields.All(string.IsNullOrWhiteSpace))
                continue;

            if (skipHeader && isFirstRow)
            {
                isFirstRow = false;
                continue;
            }

            isFirstRow = false;
            results.Add((rowNumber, fields));
        }

        return results;
    }
}
