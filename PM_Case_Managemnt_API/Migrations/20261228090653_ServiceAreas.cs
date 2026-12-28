using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class ServiceAreas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ServiceAreaId",
                table: "Cases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ServiceAreas",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    ParentId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    Name = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: false, collation: "Latin1_General_100_CI_AS"),
                    OrgUnitId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ServiceAreas", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ServiceAreas_OrgUnits_OrgUnitId",
                        column: x => x.OrgUnitId,
                        principalTable: "OrgUnits",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ServiceAreas_ServiceAreas_ParentId",
                        column: x => x.ParentId,
                        principalTable: "ServiceAreas",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Cases_ServiceAreaId",
                table: "Cases",
                column: "ServiceAreaId");

            migrationBuilder.CreateIndex(
                name: "IX_ServiceAreas_OrgUnitId",
                table: "ServiceAreas",
                column: "OrgUnitId");

            migrationBuilder.CreateIndex(
                name: "IX_ServiceAreas_ParentId",
                table: "ServiceAreas",
                column: "ParentId");

            migrationBuilder.CreateIndex(
                name: "IX_ServiceAreas_TenantId_ParentId_Name",
                table: "ServiceAreas",
                columns: new[] { "TenantId", "ParentId", "Name" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_Cases_ServiceAreas_ServiceAreaId",
                table: "Cases",
                column: "ServiceAreaId",
                principalTable: "ServiceAreas",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Cases_ServiceAreas_ServiceAreaId",
                table: "Cases");

            migrationBuilder.DropTable(
                name: "ServiceAreas");

            migrationBuilder.DropIndex(
                name: "IX_Cases_ServiceAreaId",
                table: "Cases");

            migrationBuilder.DropColumn(
                name: "ServiceAreaId",
                table: "Cases");
        }
    }
}
