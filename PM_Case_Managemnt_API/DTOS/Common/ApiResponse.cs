namespace PM_Case_Managemnt_API.DTOS.Common;

// The one envelope every endpoint returns, success or failure.
public sealed record ApiResponse<T>(
    bool Success,
    string Message,
    T? Data = default,
    IDictionary<string, string[]>? Errors = null,
    string? TraceId = null)
{
    public static ApiResponse<T> Ok(T data, string message = "OK") => new(true, message, data);

    public static ApiResponse<T> Fail(string message, IDictionary<string, string[]>? errors = null, string? traceId = null) =>
        new(false, message, default, errors, traceId);
}
