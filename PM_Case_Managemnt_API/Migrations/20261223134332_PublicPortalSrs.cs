using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class PublicPortalSrs : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ServiceDefinitionId",
                table: "Cases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "ServiceVersion",
                table: "Cases",
                type: "int",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "WorkflowSnapshotId",
                table: "Cases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ClientUpdateRequests",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Title = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    FieldsSchemaJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DocumentRequirementsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClientUpdateRequests", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClientUpdateRequests_Cases_CaseRecordId",
                        column: x => x.CaseRecordId,
                        principalTable: "Cases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "OutboxEvents",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    EventType = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    PayloadJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    OccurredAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    DispatchedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    Attempts = table.Column<int>(type: "int", nullable: false),
                    LastError = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OutboxEvents", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "PublicIdempotencyRecords",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Key = table.Column<string>(type: "nvarchar(128)", maxLength: 128, nullable: false),
                    RequestHash = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    CaseRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CaseNumber = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: true),
                    ExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PublicIdempotencyRecords", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PublicIdempotencyRecords_Cases_CaseRecordId",
                        column: x => x.CaseRecordId,
                        principalTable: "Cases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "ServiceDefinitions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ServiceCode = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Version = table.Column<int>(type: "int", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    IsExternal = table.Column<bool>(type: "bit", nullable: false),
                    PublicName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    PublicDescription = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    FormSchemaJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    DocumentRequirementsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    FeesJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    PublicStatusLabelsJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    WorkflowDefinitionKey = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true),
                    SlaTargetDays = table.Column<int>(type: "int", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ServiceDefinitions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "ClientUpdateSubmissions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ClientUpdateRequestId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SubmittedValuesJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    SubmittedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ClientUpdateSubmissions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ClientUpdateSubmissions_ClientUpdateRequests_ClientUpdateRequestId",
                        column: x => x.ClientUpdateRequestId,
                        principalTable: "ClientUpdateRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CaseWorkflows",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ServiceDefinitionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ServiceVersion = table.Column<int>(type: "int", nullable: false),
                    DefinitionSnapshotJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseWorkflows", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseWorkflows_ServiceDefinitions_ServiceDefinitionId",
                        column: x => x.ServiceDefinitionId,
                        principalTable: "ServiceDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "Attachments",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    ClientUpdateSubmissionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    RequirementId = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    OriginalFileName = table.Column<string>(type: "nvarchar(255)", maxLength: 255, nullable: false),
                    ObjectKey = table.Column<string>(type: "nvarchar(512)", maxLength: 512, nullable: false),
                    DeclaredContentType = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    DetectedContentType = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true),
                    SizeBytes = table.Column<long>(type: "bigint", nullable: false),
                    ChecksumSha256 = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: true),
                    ScanStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Attachments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Attachments_Cases_CaseRecordId",
                        column: x => x.CaseRecordId,
                        principalTable: "Cases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_Attachments_ClientUpdateSubmissions_ClientUpdateSubmissionId",
                        column: x => x.ClientUpdateSubmissionId,
                        principalTable: "ClientUpdateSubmissions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CaseWorkflowStages",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseWorkflowId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    StageCode = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false),
                    SortOrder = table.Column<int>(type: "int", nullable: false),
                    Status = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    IsPublic = table.Column<bool>(type: "bit", nullable: false),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseWorkflowStages", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseWorkflowStages_CaseWorkflows_CaseWorkflowId",
                        column: x => x.CaseWorkflowId,
                        principalTable: "CaseWorkflows",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "CaseEvents",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseWorkflowStageId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    EventType = table.Column<string>(type: "nvarchar(80)", maxLength: 80, nullable: false),
                    Message = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: false),
                    IsPublic = table.Column<bool>(type: "bit", nullable: false),
                    OccurredAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseEvents", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseEvents_CaseWorkflowStages_CaseWorkflowStageId",
                        column: x => x.CaseWorkflowStageId,
                        principalTable: "CaseWorkflowStages",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CaseEvents_Cases_CaseRecordId",
                        column: x => x.CaseRecordId,
                        principalTable: "Cases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Cases_ServiceDefinitionId",
                table: "Cases",
                column: "ServiceDefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_Cases_WorkflowSnapshotId",
                table: "Cases",
                column: "WorkflowSnapshotId",
                unique: true,
                filter: "[WorkflowSnapshotId] IS NOT NULL");

            migrationBuilder.CreateIndex(
                name: "IX_Attachments_CaseRecordId",
                table: "Attachments",
                column: "CaseRecordId");

            migrationBuilder.CreateIndex(
                name: "IX_Attachments_ClientUpdateSubmissionId",
                table: "Attachments",
                column: "ClientUpdateSubmissionId");

            migrationBuilder.CreateIndex(
                name: "IX_Attachments_TenantId_CaseRecordId_ScanStatus",
                table: "Attachments",
                columns: new[] { "TenantId", "CaseRecordId", "ScanStatus" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseEvents_CaseRecordId_OccurredAt",
                table: "CaseEvents",
                columns: new[] { "CaseRecordId", "OccurredAt" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseEvents_CaseWorkflowStageId",
                table: "CaseEvents",
                column: "CaseWorkflowStageId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseWorkflows_ServiceDefinitionId",
                table: "CaseWorkflows",
                column: "ServiceDefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseWorkflowStages_CaseWorkflowId_SortOrder",
                table: "CaseWorkflowStages",
                columns: new[] { "CaseWorkflowId", "SortOrder" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ClientUpdateRequests_CaseRecordId",
                table: "ClientUpdateRequests",
                column: "CaseRecordId");

            migrationBuilder.CreateIndex(
                name: "IX_ClientUpdateRequests_TenantId_CaseRecordId_Status",
                table: "ClientUpdateRequests",
                columns: new[] { "TenantId", "CaseRecordId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_ClientUpdateSubmissions_ClientUpdateRequestId",
                table: "ClientUpdateSubmissions",
                column: "ClientUpdateRequestId");

            migrationBuilder.CreateIndex(
                name: "IX_OutboxEvents_TenantId_DispatchedAt_CreatedAt",
                table: "OutboxEvents",
                columns: new[] { "TenantId", "DispatchedAt", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_PublicIdempotencyRecords_CaseRecordId",
                table: "PublicIdempotencyRecords",
                column: "CaseRecordId");

            migrationBuilder.CreateIndex(
                name: "IX_PublicIdempotencyRecords_TenantId_Key",
                table: "PublicIdempotencyRecords",
                columns: new[] { "TenantId", "Key" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_ServiceDefinitions_TenantId_IsActive_IsExternal",
                table: "ServiceDefinitions",
                columns: new[] { "TenantId", "IsActive", "IsExternal" });

            migrationBuilder.CreateIndex(
                name: "IX_ServiceDefinitions_TenantId_ServiceCode_Version",
                table: "ServiceDefinitions",
                columns: new[] { "TenantId", "ServiceCode", "Version" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Cases_CaseWorkflows_WorkflowSnapshotId",
                table: "Cases",
                column: "WorkflowSnapshotId",
                principalTable: "CaseWorkflows",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Cases_ServiceDefinitions_ServiceDefinitionId",
                table: "Cases",
                column: "ServiceDefinitionId",
                principalTable: "ServiceDefinitions",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Cases_CaseWorkflows_WorkflowSnapshotId",
                table: "Cases");

            migrationBuilder.DropForeignKey(
                name: "FK_Cases_ServiceDefinitions_ServiceDefinitionId",
                table: "Cases");

            migrationBuilder.DropTable(
                name: "Attachments");

            migrationBuilder.DropTable(
                name: "CaseEvents");

            migrationBuilder.DropTable(
                name: "OutboxEvents");

            migrationBuilder.DropTable(
                name: "PublicIdempotencyRecords");

            migrationBuilder.DropTable(
                name: "ClientUpdateSubmissions");

            migrationBuilder.DropTable(
                name: "CaseWorkflowStages");

            migrationBuilder.DropTable(
                name: "ClientUpdateRequests");

            migrationBuilder.DropTable(
                name: "CaseWorkflows");

            migrationBuilder.DropTable(
                name: "ServiceDefinitions");

            migrationBuilder.DropIndex(
                name: "IX_Cases_ServiceDefinitionId",
                table: "Cases");

            migrationBuilder.DropIndex(
                name: "IX_Cases_WorkflowSnapshotId",
                table: "Cases");

            migrationBuilder.DropColumn(
                name: "ServiceDefinitionId",
                table: "Cases");

            migrationBuilder.DropColumn(
                name: "ServiceVersion",
                table: "Cases");

            migrationBuilder.DropColumn(
                name: "WorkflowSnapshotId",
                table: "Cases");
        }
    }
}
