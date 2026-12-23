using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers.Security;
using PM_Case_Managemnt_API.Models.Common;

namespace PM_Case_Managemnt_API.Controllers.Common;

[ApiController]
[Route("api/v1/reports")]
[HasPermission(Permissions.ReportView)]
public sealed class ReportsController(AppDbContext db, ICurrentUser currentUser) : ControllerBase
{
    [HttpGet("organization-performance")]
    public async Task<ActionResult<ApiResponse<OrganizationPerformanceReportDto>>> OrganizationPerformance(CancellationToken ct)
    {
        var scope = currentUser.OrgPath ?? "\0";

        var units = await db.OrgUnits.AsNoTracking()
            .Where(unit => unit.Path.StartsWith(scope))
            .OrderBy(unit => unit.Path)
            .Select(unit => new { unit.Id, unit.ParentUnitId, unit.Name, unit.UnitType, unit.Path })
            .ToListAsync(ct);

        var users = await db.Users.AsNoTracking()
            .Where(user => user.OrgUnit.Path.StartsWith(scope))
            .Select(user => new { user.OrgUnitId, user.Status })
            .ToListAsync(ct);

        var pathByUnit = units.ToDictionary(unit => unit.Id, unit => unit.Path);

        OrgUnitPerformanceDto Build(Guid id, Guid? parentId, string name, OrgUnitType type, string path)
        {
            var total = 0;
            var active = 0;
            var inactive = 0;
            var locked = 0;

            foreach (var user in users)
            {
                if (!pathByUnit.TryGetValue(user.OrgUnitId, out var userPath) || !userPath.StartsWith(path, StringComparison.Ordinal))
                    continue;

                total++;
                switch (user.Status)
                {
                    case UserStatus.Active: active++; break;
                    case UserStatus.Inactive: inactive++; break;
                    default: locked++; break;
                }
            }

            var score = total == 0 ? 0 : (int)Math.Round(active * 100.0 / total);
            return new OrgUnitPerformanceDto(id, parentId, name, type, path, total, active, inactive, locked, score, Band(total, score));
        }

        var unitReports = units.Select(unit => Build(unit.Id, unit.ParentUnitId, unit.Name, unit.UnitType, unit.Path)).ToList();

        var totalUsers = unitReports.Count > 0 ? users.Count : 0;
        var activeUsers = users.Count(user => user.Status == UserStatus.Active);
        var inactiveUsers = users.Count(user => user.Status == UserStatus.Inactive);
        var lockedUsers = users.Count(user => user.Status == UserStatus.Locked);
        var overall = totalUsers == 0 ? 0 : (int)Math.Round(activeUsers * 100.0 / totalUsers);

        var report = new OrganizationPerformanceReportDto(
            overall,
            Band(totalUsers, overall),
            unitReports.Count,
            totalUsers,
            activeUsers,
            inactiveUsers,
            lockedUsers,
            DateTime.UtcNow,
            unitReports);

        return ApiResponse<OrganizationPerformanceReportDto>.Ok(report);
    }

    private static string Band(int total, int score) =>
        total == 0 ? "empty" : score >= 80 ? "good" : score >= 60 ? "watch" : "risk";
}
