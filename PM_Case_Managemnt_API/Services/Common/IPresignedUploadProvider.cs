using PM_Case_Managemnt_API.DTOS.Case;

namespace PM_Case_Managemnt_API.Services.Common;

public interface IPresignedUploadProvider
{
    bool IsAvailable { get; }

    Task<PublicUploadPresignResult> CreatePresignedUploadAsync(
        Guid tenantId,
        Guid? caseId,
        Guid? requestId,
        string requirementId,
        string fileName,
        string contentType,
        long sizeBytes,
        CancellationToken ct);
}

public sealed class UnavailablePresignedUploadProvider : IPresignedUploadProvider
{
    public bool IsAvailable => false;

    public Task<PublicUploadPresignResult> CreatePresignedUploadAsync(
        Guid tenantId,
        Guid? caseId,
        Guid? requestId,
        string requirementId,
        string fileName,
        string contentType,
        long sizeBytes,
        CancellationToken ct) =>
        throw new Helpers.AppException("File uploads are unavailable until object storage and malware scanning are configured.",
            StatusCodes.Status503ServiceUnavailable);
}
