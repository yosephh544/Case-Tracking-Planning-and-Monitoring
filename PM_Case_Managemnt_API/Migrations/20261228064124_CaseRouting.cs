using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class CaseRouting : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "AssignedAt",
                table: "CaseSubcases",
                type: "datetime2",
                nullable: true);

            // Stages already taken count as given at the time they were started.
            migrationBuilder.Sql("UPDATE CaseSubcases SET AssignedAt = StartedAt WHERE AssignedUserId IS NOT NULL;");

            migrationBuilder.CreateTable(
                name: "CaseRoutingRules",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseTypeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SubcaseDefinitionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    OrgUnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseRoutingRules", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseRoutingRules_CaseTypes_CaseTypeId",
                        column: x => x.CaseTypeId,
                        principalTable: "CaseTypes",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CaseRoutingRules_OrgUnits_OrgUnitId",
                        column: x => x.OrgUnitId,
                        principalTable: "OrgUnits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CaseRoutingRules_SubcaseDefinitions_SubcaseDefinitionId",
                        column: x => x.SubcaseDefinitionId,
                        principalTable: "SubcaseDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CaseRoutingRules_CaseTypeId",
                table: "CaseRoutingRules",
                column: "CaseTypeId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseRoutingRules_OrgUnitId",
                table: "CaseRoutingRules",
                column: "OrgUnitId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseRoutingRules_SubcaseDefinitionId",
                table: "CaseRoutingRules",
                column: "SubcaseDefinitionId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseRoutingRules_TenantId_CaseTypeId_SubcaseDefinitionId",
                table: "CaseRoutingRules",
                columns: new[] { "TenantId", "CaseTypeId", "SubcaseDefinitionId" },
                unique: true,
                filter: "[SubcaseDefinitionId] IS NOT NULL");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CaseRoutingRules");

            migrationBuilder.DropColumn(
                name: "AssignedAt",
                table: "CaseSubcases");
        }
    }
}
