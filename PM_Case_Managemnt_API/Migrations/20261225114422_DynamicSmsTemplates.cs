using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class DynamicSmsTemplates : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_SmsTemplates_TenantId_Key",
                table: "SmsTemplates");

            migrationBuilder.RenameColumn(
                name: "Key",
                table: "SmsTemplates",
                newName: "EventKey");

            migrationBuilder.AlterColumn<string>(
                name: "Body",
                table: "SmsTemplates",
                type: "nvarchar(480)",
                maxLength: 480,
                nullable: false,
                collation: "Latin1_General_100_CI_AS",
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldCollation: "Latin1_General_100_CI_AS");

            migrationBuilder.AddColumn<Guid>(
                name: "CaseTypeId",
                table: "SmsTemplates",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Name",
                table: "SmsTemplates",
                type: "nvarchar(150)",
                maxLength: 150,
                nullable: false,
                defaultValue: "",
                collation: "Latin1_General_100_CI_AS");

            // Existing rows were one per event: give each the event's name. {due_date} no longer exists.
            migrationBuilder.Sql(@"
UPDATE t SET t.Name = e.Name, t.Body = LTRIM(RTRIM(REPLACE(t.Body, N'{due_date}', N'')))
FROM SmsTemplates t
JOIN (VALUES
    (N'case.submitted', N'Request submitted', N'Your request {case_number} for {service_name} has been received. Use this number to track it.', 0),
    (N'case.accepted', N'Request accepted', N'Your request {case_number} has been accepted and is now {status}.', 1),
    (N'case.info_requested', N'More information needed', N'We need more information for {case_number}: {reason}', 2),
    (N'case.approved', N'Request approved', N'Good news: your request {case_number} has been approved.', 3),
    (N'case.rejected', N'Request rejected', N'Your request {case_number} was not approved. Reason: {reason}', 4),
    (N'case.completed', N'Request completed', N'Your request {case_number} is complete. Thank you.', 5)
) AS e(EventKey, Name, Body, Ord) ON e.EventKey = t.EventKey;
DELETE FROM SmsTemplates WHERE Name = N'';
");

            // Templates are now explicit: every organization starts with one active template per event
            // (before, a missing row meant the built-in default text).
            migrationBuilder.Sql(@"
INSERT INTO SmsTemplates (Id, TenantId, Name, EventKey, CaseTypeId, Body, IsActive, CreatedAt)
SELECT NEWID(), tn.Id, e.Name, e.EventKey, NULL, e.Body, 1, SYSUTCDATETIME()
FROM Tenants tn
CROSS JOIN (VALUES
    (N'case.submitted', N'Request submitted', N'Your request {case_number} for {service_name} has been received. Use this number to track it.', 0),
    (N'case.accepted', N'Request accepted', N'Your request {case_number} has been accepted and is now {status}.', 1),
    (N'case.info_requested', N'More information needed', N'We need more information for {case_number}: {reason}', 2),
    (N'case.approved', N'Request approved', N'Good news: your request {case_number} has been approved.', 3),
    (N'case.rejected', N'Request rejected', N'Your request {case_number} was not approved. Reason: {reason}', 4),
    (N'case.completed', N'Request completed', N'Your request {case_number} is complete. Thank you.', 5)
) AS e(EventKey, Name, Body, Ord)
WHERE NOT EXISTS (SELECT 1 FROM SmsTemplates s WHERE s.TenantId = tn.Id AND s.EventKey = e.EventKey);
");

            migrationBuilder.CreateIndex(
                name: "IX_SmsTemplates_CaseTypeId",
                table: "SmsTemplates",
                column: "CaseTypeId");

            migrationBuilder.CreateIndex(
                name: "IX_SmsTemplates_TenantId_EventKey",
                table: "SmsTemplates",
                columns: new[] { "TenantId", "EventKey" });

            migrationBuilder.CreateIndex(
                name: "IX_SmsTemplates_TenantId_Name",
                table: "SmsTemplates",
                columns: new[] { "TenantId", "Name" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_SmsTemplates_CaseTypes_CaseTypeId",
                table: "SmsTemplates",
                column: "CaseTypeId",
                principalTable: "CaseTypes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_SmsTemplates_CaseTypes_CaseTypeId",
                table: "SmsTemplates");

            migrationBuilder.DropIndex(
                name: "IX_SmsTemplates_CaseTypeId",
                table: "SmsTemplates");

            migrationBuilder.DropIndex(
                name: "IX_SmsTemplates_TenantId_EventKey",
                table: "SmsTemplates");

            migrationBuilder.DropIndex(
                name: "IX_SmsTemplates_TenantId_Name",
                table: "SmsTemplates");

            migrationBuilder.DropColumn(
                name: "CaseTypeId",
                table: "SmsTemplates");

            migrationBuilder.DropColumn(
                name: "Name",
                table: "SmsTemplates");

            migrationBuilder.RenameColumn(
                name: "EventKey",
                table: "SmsTemplates",
                newName: "Key");

            migrationBuilder.AlterColumn<string>(
                name: "Body",
                table: "SmsTemplates",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: false,
                collation: "Latin1_General_100_CI_AS",
                oldClrType: typeof(string),
                oldType: "nvarchar(480)",
                oldMaxLength: 480,
                oldCollation: "Latin1_General_100_CI_AS");

            migrationBuilder.CreateIndex(
                name: "IX_SmsTemplates_TenantId_Key",
                table: "SmsTemplates",
                columns: new[] { "TenantId", "Key" },
                unique: true);
        }
    }
}
