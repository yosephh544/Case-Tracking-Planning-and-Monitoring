using System.Diagnostics;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using PM_Case_Managemnt_API.DTOS.Common;

namespace PM_Case_Managemnt_API.Helpers;

// Thrown by services for expected failures; becomes an ApiResponse with the given status.
public sealed class AppException(string message, int statusCode = StatusCodes.Status400BadRequest) : Exception(message)
{
    public int StatusCode { get; } = statusCode;
}

// Every unhandled error becomes an ApiResponse; stack traces and SQL are never sent to the client.
public sealed class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext context, Exception exception, CancellationToken ct)
    {
        var (status, message) = exception switch
        {
            AppException app => (app.StatusCode, app.Message),
            DbUpdateConcurrencyException => (StatusCodes.Status409Conflict, "This record was changed by someone else. Reload and try again."),
            _ => (StatusCodes.Status500InternalServerError, "An unexpected error occurred."),
        };

        if (status >= 500) logger.LogError(exception, "Unhandled exception");

        context.Response.StatusCode = status;
        var traceId = Activity.Current?.Id ?? context.TraceIdentifier;
        await context.Response.WriteAsJsonAsync(ApiResponse<object>.Fail(message, traceId: traceId), ct);
        return true;
    }
}
