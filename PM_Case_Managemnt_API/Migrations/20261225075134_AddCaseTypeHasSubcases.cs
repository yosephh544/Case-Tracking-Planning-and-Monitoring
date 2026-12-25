using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class AddCaseTypeHasSubcases : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "HasSubcases",
                table: "CaseTypes",
                type: "bit",
                nullable: false,
                defaultValue: true);

            // Case types already set up with their own unit type and no subcases work without subcases.
            migrationBuilder.Sql(@"
UPDATE ct SET HasSubcases = 0
FROM CaseTypes ct
WHERE ct.OrgUnitType IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM SubcaseDefinitions s WHERE s.CaseTypeId = ct.Id);

UPDATE CaseTypes SET OrgUnitType = NULL, SlaMinutes = NULL WHERE HasSubcases = 1;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "HasSubcases",
                table: "CaseTypes");
        }
    }
}
