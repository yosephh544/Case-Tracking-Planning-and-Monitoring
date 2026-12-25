using System.ComponentModel.DataAnnotations;
using Microsoft.Extensions.Options;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Services.Storage;

public sealed class FileStorageOptions
{
    public const string Section = "FileStorage";

    // Relative paths resolve against the content root. Keep it outside wwwroot: files are served only through the API.
    [Required] public string RootPath { get; set; } = "App_Data/uploads";
    // Hard ceiling for any single upload; each required file sets its own, smaller limit.
    [Range(1, 100 * 1024 * 1024)] public long MaxFileBytes { get; set; } = 50 * 1024 * 1024;
}

// Local-disk storage. Keys are generated here (never from the client's file name), so paths cannot escape the root.
public sealed class FileStorage(IOptions<FileStorageOptions> options, IWebHostEnvironment env)
{
    private static readonly Dictionary<RequiredFileType, string[]> Extensions = new()
    {
        [RequiredFileType.Pdf] = [".pdf"],
        [RequiredFileType.Image] = [".jpg", ".jpeg", ".png"],
        [RequiredFileType.Word] = [".doc", ".docx"],
        [RequiredFileType.Excel] = [".xls", ".xlsx"],
    };

    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".doc"] = "application/msword",
        [".docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        [".xls"] = "application/vnd.ms-excel",
        [".xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };

    private string Root => Path.GetFullPath(Path.Combine(env.ContentRootPath, options.Value.RootPath));

    public long MaxFileBytes => options.Value.MaxFileBytes;

    public long LimitFor(int maxSizeMb) => Math.Min(MaxFileBytes, maxSizeMb * 1024L * 1024L);

    // Checks size, extension and the file's leading bytes against the required type. Returns the content type to store.
    public async Task<string> ValidateAsync(IFormFile file, RequiredFileType type, int maxSizeMb, string label, CancellationToken ct)
    {
        var limit = LimitFor(maxSizeMb);
        if (file.Length == 0)
            throw new AppException($"{label}: the file is empty.");
        if (file.Length > limit)
            throw new AppException($"{label}: the file is larger than {limit / (1024 * 1024)} MB.");

        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (type != RequiredFileType.Any)
        {
            if (!Extensions[type].Contains(ext))
                throw new AppException($"{label}: upload a {string.Join(", ", Extensions[type])} file.");
            if (!await HasExpectedSignatureAsync(file, ext, ct))
                throw new AppException($"{label}: the file content does not match its {ext} extension.");
        }
        return ContentTypes.GetValueOrDefault(ext, "application/octet-stream");
    }

    public async Task<string> SaveAsync(IFormFile file, Guid tenantId, Guid caseId, CancellationToken ct)
    {
        var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (ext.Length > 10 || ext.Any(c => !char.IsLetterOrDigit(c) && c != '.')) ext = "";
        var key = $"{tenantId:N}/{caseId:N}/{Guid.NewGuid():N}{ext}";
        var path = Resolve(key);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        await using var target = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true);
        await file.CopyToAsync(target, ct);
        return key;
    }

    public Stream OpenRead(string key) =>
        new FileStream(Resolve(key), FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true);

    public void TryDelete(string key)
    {
        try { File.Delete(Resolve(key)); }
        catch (IOException) { }
        catch (UnauthorizedAccessException) { }
    }

    private string Resolve(string key)
    {
        var root = Root + Path.DirectorySeparatorChar;
        var full = Path.GetFullPath(Path.Combine(root, key));
        if (!full.StartsWith(root, StringComparison.Ordinal))
            throw new AppException("Invalid file reference.", StatusCodes.Status400BadRequest);
        return full;
    }

    private static async Task<bool> HasExpectedSignatureAsync(IFormFile file, string ext, CancellationToken ct)
    {
        var head = new byte[8];
        await using var stream = file.OpenReadStream();
        var read = await stream.ReadAtLeastAsync(head, head.Length, throwOnEndOfStream: false, ct);
        bool Starts(params byte[] sig) => read >= sig.Length && head.AsSpan(0, sig.Length).SequenceEqual(sig);

        return ext switch
        {
            ".pdf" => Starts(0x25, 0x50, 0x44, 0x46),                         // %PDF
            ".png" => Starts(0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A),
            ".jpg" or ".jpeg" => Starts(0xFF, 0xD8, 0xFF),
            ".docx" or ".xlsx" => Starts(0x50, 0x4B, 0x03, 0x04),             // zip container
            ".doc" or ".xls" => Starts(0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1), // OLE container
            _ => false,
        };
    }
}
