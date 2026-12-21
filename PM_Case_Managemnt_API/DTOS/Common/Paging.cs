using System.ComponentModel.DataAnnotations;

namespace PM_Case_Managemnt_API.DTOS.Common;

// Bind from the query string: ?page=1&pageSize=20&search=abc
public class PagedRequest
{
    public const int MaxPageSize = 100;

    [Range(1, int.MaxValue)] public int Page { get; set; } = 1;

    // Capped so a client can't ask for the whole table in one call.
    [Range(1, MaxPageSize)] public int PageSize { get; set; } = 20;

    [MaxLength(100)] public string? Search { get; set; }
}

public sealed record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount)
{
    public int TotalPages => (int)Math.Ceiling(TotalCount / (double)PageSize);
}
