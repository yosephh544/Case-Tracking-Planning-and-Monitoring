using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class DueDatesStartOnAssignment : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Due dates used to start at registration; they now start when an employee takes the work.
            // Clear clocks on stages nobody has taken, and case deadlines where no work was assigned yet.
            migrationBuilder.Sql(@"
UPDATE CaseSubcases SET DueAt = NULL, StartedAt = NULL
WHERE AssignedUserId IS NULL AND Status IN ('Pending', 'Open');

UPDATE c SET DueAt = NULL
FROM Cases c
WHERE c.Status IN ('Submitted', 'InProgress', 'PendingClient')
  AND NOT EXISTS (SELECT 1 FROM CaseSubcases s WHERE s.CaseRecordId = c.Id AND s.AssignedUserId IS NOT NULL);");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
