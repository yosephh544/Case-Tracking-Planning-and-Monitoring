using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class SmsLanguages : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "Language",
                table: "SmsTemplates",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "English");

            migrationBuilder.AddColumn<string>(
                name: "Language",
                table: "Clients",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "Amharic");

            // Existing templates were written in English; applicants default to Amharic. Every organization
            // also gets the Amharic defaults, so Amharic-speaking applicants get Amharic SMS from day one.
            migrationBuilder.Sql(@"
INSERT INTO SmsTemplates (Id, TenantId, Name, EventKey, CaseTypeId, Language, Body, IsActive, CreatedAt)
SELECT NEWID(), tn.Id, e.Name, e.EventKey, NULL, N'Amharic', e.Body, 1, SYSUTCDATETIME()
FROM Tenants tn
CROSS JOIN (VALUES
    (N'case.submitted', N'Request submitted (Amharic)', N'ለ{service_name} ያቀረቡት ጥያቄ {case_number} ደርሶናል። ሂደቱን ለመከታተል ይህን ቁጥር ይጠቀሙ።'),
    (N'case.accepted', N'Request accepted (Amharic)', N'ጥያቄዎ {case_number} ተቀባይነት አግኝቶ {status} ነው።'),
    (N'case.info_requested', N'More information needed (Amharic)', N'ለጥያቄዎ {case_number} ተጨማሪ መረጃ ያስፈልጋል፦ {reason}'),
    (N'case.approved', N'Request approved (Amharic)', N'ጥያቄዎ {case_number} ጸድቋል።'),
    (N'case.rejected', N'Request rejected (Amharic)', N'ጥያቄዎ {case_number} አልጸደቀም። ምክንያት፦ {reason}'),
    (N'case.completed', N'Request completed (Amharic)', N'ጥያቄዎ {case_number} ተጠናቋል። እናመሰግናለን።')
) AS e(EventKey, Name, Body)
WHERE NOT EXISTS (SELECT 1 FROM SmsTemplates s WHERE s.TenantId = tn.Id AND s.EventKey = e.EventKey AND s.Language = N'Amharic')
  AND NOT EXISTS (SELECT 1 FROM SmsTemplates s WHERE s.TenantId = tn.Id AND s.Name = e.Name);
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Language",
                table: "SmsTemplates");

            migrationBuilder.DropColumn(
                name: "Language",
                table: "Clients");
        }
    }
}
