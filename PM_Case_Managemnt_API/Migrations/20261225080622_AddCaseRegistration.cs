using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class AddCaseRegistration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "CaseTypeId",
                table: "Cases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "OrgUnitId",
                table: "Cases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "RegisteredByUserId",
                table: "Cases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "CaseSubcases",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SubcaseDefinitionId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false, collation: "Latin1_General_100_CI_AS"),
                    Order = table.Column<int>(type: "int", nullable: false),
                    ExecutionMode = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    OrgUnitType = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    OrgUnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    RoleId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    SlaMinutes = table.Column<int>(type: "int", nullable: true),
                    FeeAmount = table.Column<decimal>(type: "decimal(18,2)", precision: 18, scale: 2, nullable: false),
                    Status = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    StartedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    DueAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CompletedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseSubcases", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseSubcases_Cases_CaseRecordId",
                        column: x => x.CaseRecordId,
                        principalTable: "Cases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CaseSubcases_OrgUnits_OrgUnitId",
                        column: x => x.OrgUnitId,
                        principalTable: "OrgUnits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_CaseSubcases_SubcaseDefinitions_SubcaseDefinitionId",
                        column: x => x.SubcaseDefinitionId,
                        principalTable: "SubcaseDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Cases_CaseTypeId",
                table: "Cases",
                column: "CaseTypeId");

            migrationBuilder.CreateIndex(
                name: "IX_Cases_OrgUnitId",
                table: "Cases",
                column: "OrgUnitId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseSubcases_CaseRecordId_Order",
                table: "CaseSubcases",
                columns: new[] { "CaseRecordId", "Order" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseSubcases_OrgUnitId_Status",
                table: "CaseSubcases",
                columns: new[] { "OrgUnitId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseSubcases_SubcaseDefinitionId",
                table: "CaseSubcases",
                column: "SubcaseDefinitionId");

            migrationBuilder.AddForeignKey(
                name: "FK_Cases_CaseTypes_CaseTypeId",
                table: "Cases",
                column: "CaseTypeId",
                principalTable: "CaseTypes",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Cases_OrgUnits_OrgUnitId",
                table: "Cases",
                column: "OrgUnitId",
                principalTable: "OrgUnits",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Cases_CaseTypes_CaseTypeId",
                table: "Cases");

            migrationBuilder.DropForeignKey(
                name: "FK_Cases_OrgUnits_OrgUnitId",
                table: "Cases");

            migrationBuilder.DropTable(
                name: "CaseSubcases");

            migrationBuilder.DropIndex(
                name: "IX_Cases_CaseTypeId",
                table: "Cases");

            migrationBuilder.DropIndex(
                name: "IX_Cases_OrgUnitId",
                table: "Cases");

            migrationBuilder.DropColumn(
                name: "CaseTypeId",
                table: "Cases");

            migrationBuilder.DropColumn(
                name: "OrgUnitId",
                table: "Cases");

            migrationBuilder.DropColumn(
                name: "RegisteredByUserId",
                table: "Cases");
        }
    }
}
