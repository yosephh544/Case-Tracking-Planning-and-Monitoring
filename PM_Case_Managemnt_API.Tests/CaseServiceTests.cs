using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Case;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Case;
using PM_Case_Managemnt_API.Models.Common;
using PM_Case_Managemnt_API.Services.CaseMGMT;

namespace PM_Case_Managemnt_API.Tests;

public sealed class CaseServiceTests
{
    [Fact]
    public async Task ListAndGet_RespectTenantIsolationAndFilters()
    {
        var tenantA = Guid.NewGuid();
        var tenantB = Guid.NewGuid();
        var callerA = new TestCurrentUser(tenantA);
        await using var db = CreateDb(callerA);

        var client = new Client { TenantId = tenantA, NationalId = "ID-10001", FullName = "Abebe Kebede", PhoneNumber = "0911000000" };
        var mineOpen = new CaseRecord { TenantId = tenantA, CaseNumber = "UTL-2026-000001", Title = "Water connection", Client = client, Source = CaseSource.External, Status = CaseStatus.InProgress };
        var mineClosed = new CaseRecord { TenantId = tenantA, CaseNumber = "UTL-2026-000002", Title = "Internal memo", Source = CaseSource.Internal, Status = CaseStatus.Closed };
        var minePending = new CaseRecord { TenantId = tenantA, CaseNumber = "UTL-2026-000003", Title = "Permit follow-up", Source = CaseSource.External, Status = CaseStatus.PendingClient };
        var mineRejected = new CaseRecord { TenantId = tenantA, CaseNumber = "UTL-2026-000004", Title = "Expired claim", Source = CaseSource.External, Status = CaseStatus.Rejected };
        var otherTenant = new CaseRecord { TenantId = tenantB, CaseNumber = "UTL-2026-999999", Title = "Other org case", Source = CaseSource.External, Status = CaseStatus.Submitted };
        db.AddRange(client, mineOpen, mineClosed, minePending, mineRejected, otherTenant);
        await db.SaveChangesAsync();

        var service = new CaseService(db);

        var filtered = await service.ListAsync(new CaseQuery { Search = "Abebe", Status = CaseStatus.InProgress, Source = CaseSource.External }, default);
        Assert.Single(filtered.Items);
        Assert.Equal(mineOpen.Id, filtered.Items[0].Id);
        Assert.Equal("Abebe Kebede", filtered.Items[0].ClientName);

        var summary = await service.GetSummaryAsync(default);
        Assert.Equal(new CaseSummaryDto(Total: 4, Open: 1, PendingClient: 1, Resolved: 2), summary);

        var error = await Assert.ThrowsAsync<AppException>(() => service.GetAsync(otherTenant.Id, default));
        Assert.Equal(404, error.StatusCode);
    }

    [Fact]
    public void PermissionsCatalog_MatchesDeclaredConstants()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null && !Directory.Exists(Path.Combine(dir.FullName, "PM_Case_Managemnt_API", "wwwroot")))
            dir = dir.Parent;

        Assert.NotNull(dir);
        Permissions.Load(Path.Combine(dir!.FullName, "PM_Case_Managemnt_API", "wwwroot"));

        Assert.Contains(Permissions.CaseView, Permissions.All);
        Assert.Contains(Permissions.WorkflowManage, Permissions.All);
    }

    private static AppDbContext CreateDb(TestCurrentUser caller) =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options, caller);

    private sealed class TestCurrentUser(Guid tenantId) : ICurrentUser
    {
        public bool IsAuthenticated => true;
        public Guid? UserId => Guid.NewGuid();
        public Guid? TenantId => tenantId;
        public string? OrgPath => "/";
        public bool HasPermission(string permission) => true;
        public bool IsInScope(string orgUnitPath) => true;
    }
}
