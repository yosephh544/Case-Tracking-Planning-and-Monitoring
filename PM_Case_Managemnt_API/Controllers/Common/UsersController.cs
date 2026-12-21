using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.Data;
using PM_Case_Managemnt_API.DTOS.Auth;
using PM_Case_Managemnt_API.DTOS.Common;
using PM_Case_Managemnt_API.Helpers;
using PM_Case_Managemnt_API.Helpers.Security;

namespace PM_Case_Managemnt_API.Controllers.Common;

// Reference use of the shared pieces: permission check, org scope, tenant filter, pagination, ApiResponse.
[ApiController]
[Route("api/v1/users")]
public sealed class UsersController(AppDbContext db, ICurrentUser currentUser) : ControllerBase
{
    [HasPermission(Permissions.UserView)]
    [HttpGet]
    public async Task<ActionResult<ApiResponse<PagedResult<UserListItemDto>>>> List([FromQuery] PagedRequest request, CancellationToken ct)
    {
        var scope = currentUser.OrgPath ?? "\0";
        var query = db.Users.AsNoTracking().Where(u => u.OrgUnit.Path.StartsWith(scope));

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var s = request.Search.Trim();
            query = query.Where(u => u.Username.Contains(s) || u.FullName.Contains(s));
        }

        var page = await query.OrderBy(u => u.FullName).ThenBy(u => u.Id)
            .Select(u => new UserListItemDto(u.Id, u.Username, u.FullName, u.Email, u.Status, u.OrgUnit.Name, u.LastLoginAt))
            .ToPagedResultAsync(request, ct);

        return ApiResponse<PagedResult<UserListItemDto>>.Ok(page);
    }
}
