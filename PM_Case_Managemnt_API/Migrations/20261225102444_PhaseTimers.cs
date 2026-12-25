using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class PhaseTimers : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Due dates are replaced by phase timers (StartedAt -> CompletedAt minus applicant waiting).
            // Not a rename: an old due date is not a "waiting since" time.
            migrationBuilder.DropColumn(
                name: "DueAt",
                table: "CaseSubcases");

            migrationBuilder.AddColumn<DateTime>(
                name: "WaitingSince",
                table: "CaseSubcases",
                type: "datetime2",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "WaitingMinutes",
                table: "CaseSubcases",
                type: "int",
                nullable: false,
                defaultValue: 0);

            // Case deadlines are no longer used; clear them so no screen shows a stale date.
            migrationBuilder.Sql("UPDATE Cases SET DueAt = NULL WHERE DueAt IS NOT NULL;");

            // Subcases returned before this change: start their wait now so later time is not counted.
            migrationBuilder.Sql("UPDATE CaseSubcases SET WaitingSince = SYSUTCDATETIME() WHERE Status = 'Returned';");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "WaitingMinutes",
                table: "CaseSubcases");

            migrationBuilder.DropColumn(
                name: "WaitingSince",
                table: "CaseSubcases");

            migrationBuilder.AddColumn<DateTime>(
                name: "DueAt",
                table: "CaseSubcases",
                type: "datetime2",
                nullable: true);
        }
    }
}
