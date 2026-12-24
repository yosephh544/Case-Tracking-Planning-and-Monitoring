using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class AddCharterFieldsToCaseTypes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.RenameColumn(
                name: "SlaDays",
                table: "SubcaseDefinitions",
                newName: "SlaMinutes");

            migrationBuilder.Sql(
                "UPDATE [SubcaseDefinitions] SET [SlaMinutes] = [SlaMinutes] * 1440 WHERE [SlaMinutes] IS NOT NULL;");

            migrationBuilder.AddColumn<decimal>(
                name: "FeeAmount",
                table: "SubcaseDefinitions",
                type: "decimal(18,2)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "CustomerObligations",
                table: "CaseTypes",
                type: "nvarchar(4000)",
                maxLength: 4000,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Prerequisites",
                table: "CaseTypes",
                type: "nvarchar(4000)",
                maxLength: 4000,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FeeAmount",
                table: "SubcaseDefinitions");

            migrationBuilder.DropColumn(
                name: "CustomerObligations",
                table: "CaseTypes");

            migrationBuilder.DropColumn(
                name: "Prerequisites",
                table: "CaseTypes");

            migrationBuilder.Sql(
                "UPDATE [SubcaseDefinitions] SET [SlaMinutes] = CASE WHEN [SlaMinutes] < 1440 THEN 1 ELSE [SlaMinutes] / 1440 END WHERE [SlaMinutes] IS NOT NULL;");

            migrationBuilder.RenameColumn(
                name: "SlaMinutes",
                table: "SubcaseDefinitions",
                newName: "SlaDays");
        }
    }
}
