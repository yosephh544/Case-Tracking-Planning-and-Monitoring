using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class StageUnits : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "OrgUnitId",
                table: "SubcaseDefinitions",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "OrgUnitId",
                table: "CaseTypes",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_SubcaseDefinitions_OrgUnitId",
                table: "SubcaseDefinitions",
                column: "OrgUnitId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseTypes_OrgUnitId",
                table: "CaseTypes",
                column: "OrgUnitId");

            migrationBuilder.AddForeignKey(
                name: "FK_CaseTypes_OrgUnits_OrgUnitId",
                table: "CaseTypes",
                column: "OrgUnitId",
                principalTable: "OrgUnits",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_SubcaseDefinitions_OrgUnits_OrgUnitId",
                table: "SubcaseDefinitions",
                column: "OrgUnitId",
                principalTable: "OrgUnits",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            // Routing rules move onto the stages they routed, where the unit's type still matches;
            // a subcase's own rule wins over its case type's rule. Then the rules table goes.
            migrationBuilder.Sql(@"
UPDATE sd SET OrgUnitId = r.OrgUnitId
FROM SubcaseDefinitions sd
JOIN CaseRoutingRules r ON r.SubcaseDefinitionId = sd.Id AND r.IsActive = 1
JOIN OrgUnits u ON u.Id = r.OrgUnitId AND u.UnitType = sd.OrgUnitType;

UPDATE sd SET OrgUnitId = r.OrgUnitId
FROM SubcaseDefinitions sd
JOIN CaseRoutingRules r ON r.CaseTypeId = sd.CaseTypeId AND r.SubcaseDefinitionId IS NULL AND r.IsActive = 1
JOIN OrgUnits u ON u.Id = r.OrgUnitId AND u.UnitType = sd.OrgUnitType
WHERE sd.OrgUnitId IS NULL;

UPDATE ct SET OrgUnitId = r.OrgUnitId
FROM CaseTypes ct
JOIN CaseRoutingRules r ON r.CaseTypeId = ct.Id AND r.SubcaseDefinitionId IS NULL AND r.IsActive = 1
JOIN OrgUnits u ON u.Id = r.OrgUnitId AND u.UnitType = ct.OrgUnitType
WHERE ct.HasSubcases = 0;
");

            migrationBuilder.DropTable(
                name: "CaseRoutingRules");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CaseTypes_OrgUnits_OrgUnitId",
                table: "CaseTypes");

            migrationBuilder.DropForeignKey(
                name: "FK_SubcaseDefinitions_OrgUnits_OrgUnitId",
                table: "SubcaseDefinitions");

            migrationBuilder.DropIndex(
                name: "IX_SubcaseDefinitions_OrgUnitId",
                table: "SubcaseDefinitions");

            migrationBuilder.DropIndex(
                name: "IX_CaseTypes_OrgUnitId",
                table: "CaseTypes");

            migrationBuilder.DropColumn(
                name: "OrgUnitId",
                table: "SubcaseDefinitions");

            migrationBuilder.DropColumn(
                name: "OrgUnitId",
                table: "CaseTypes");

            migrationBuilder.CreateTable(
                name: "CaseRoutingRules",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseTypeId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    OrgUnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SubcaseDefinitionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true)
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
    }
}
