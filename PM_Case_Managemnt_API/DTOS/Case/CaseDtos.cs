using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.DTOS.Case;

public sealed class CaseQuery : PagedRequest
{
    public CaseStatus? Status { get; set; }
    public CaseSource? Source { get; set; }
}

public sealed record CaseListItemDto(
    Guid Id,
    string CaseNumber,
    string Title,
    CaseSource Source,
    CaseStatus Status,
    string? ClientName,
    DateTime CreatedAt,
    DateTime? DueAt);

public sealed record CaseDetailDto(
    Guid Id,
    string CaseNumber,
    string Title,
    CaseSource Source,
    CaseStatus Status,
    string? ClientName,
    DateTime CreatedAt,
    DateTime? UpdatedAt,
    DateTime? DueAt,
    byte[] RowVersion);

public sealed record CaseSummaryDto(int Total, int Open, int PendingClient, int Resolved);
