using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.DTOS.Common;

namespace PM_Case_Managemnt_API.Helpers;

public static class QueryableExtensions
{
    // Order the query before calling this, or SQL Server paging is non-deterministic.
    public static async Task<PagedResult<T>> ToPagedResultAsync<T>(this IQueryable<T> query, PagedRequest request, CancellationToken ct = default)
    {
        var pageSize = Math.Clamp(request.PageSize, 1, PagedRequest.MaxPageSize);
        var page = Math.Max(request.Page, 1);
        var total = await query.CountAsync(ct);
        var items = await query.Skip((page - 1) * pageSize).Take(pageSize).ToListAsync(ct);
        return new PagedResult<T>(items, page, pageSize, total);
    }
}
