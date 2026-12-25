using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class SmsDefaultsServiceName : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Default texts now name the service; only rows nobody edited are updated.
            migrationBuilder.Sql(@"
UPDATE SmsTemplates SET Body = N'Your request {case_number} for {service_name} has been accepted and is now {status}.' WHERE Body = N'Your request {case_number} has been accepted and is now {status}.';
UPDATE SmsTemplates SET Body = N'ለ{service_name} ያቀረቡት ጥያቄ {case_number} ተቀባይነት አግኝቶ {status} ነው።' WHERE Body = N'ጥያቄዎ {case_number} ተቀባይነት አግኝቶ {status} ነው።';
UPDATE SmsTemplates SET Body = N'We need more information for your request {case_number} for {service_name}: {reason}' WHERE Body = N'We need more information for {case_number}: {reason}';
UPDATE SmsTemplates SET Body = N'ለ{service_name} ያቀረቡት ጥያቄ {case_number} ተጨማሪ መረጃ ያስፈልገዋል፦ {reason}' WHERE Body = N'ለጥያቄዎ {case_number} ተጨማሪ መረጃ ያስፈልጋል፦ {reason}';
UPDATE SmsTemplates SET Body = N'Good news: your request {case_number} for {service_name} has been approved.' WHERE Body = N'Good news: your request {case_number} has been approved.';
UPDATE SmsTemplates SET Body = N'ለ{service_name} ያቀረቡት ጥያቄ {case_number} ጸድቋል።' WHERE Body = N'ጥያቄዎ {case_number} ጸድቋል።';
UPDATE SmsTemplates SET Body = N'Your request {case_number} for {service_name} was not approved. Reason: {reason}' WHERE Body = N'Your request {case_number} was not approved. Reason: {reason}';
UPDATE SmsTemplates SET Body = N'ለ{service_name} ያቀረቡት ጥያቄ {case_number} አልጸደቀም። ምክንያት፦ {reason}' WHERE Body = N'ጥያቄዎ {case_number} አልጸደቀም። ምክንያት፦ {reason}';
UPDATE SmsTemplates SET Body = N'Your request {case_number} for {service_name} is complete. Thank you.' WHERE Body = N'Your request {case_number} is complete. Thank you.';
UPDATE SmsTemplates SET Body = N'ለ{service_name} ያቀረቡት ጥያቄ {case_number} ተጠናቋል። እናመሰግናለን።' WHERE Body = N'ጥያቄዎ {case_number} ተጠናቋል። እናመሰግናለን።';
");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
