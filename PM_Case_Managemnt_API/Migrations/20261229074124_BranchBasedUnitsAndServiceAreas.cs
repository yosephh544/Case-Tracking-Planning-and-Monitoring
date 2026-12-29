using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class BranchBasedUnitsAndServiceAreas : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ServiceAreaId",
                table: "Users",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ServiceAreaId",
                table: "CaseSubcases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_ServiceAreaId",
                table: "Users",
                column: "ServiceAreaId");

            migrationBuilder.CreateIndex(
                name: "IX_CaseSubcases_ServiceAreaId",
                table: "CaseSubcases",
                column: "ServiceAreaId");

            migrationBuilder.AddForeignKey(
                name: "FK_CaseSubcases_ServiceAreas_ServiceAreaId",
                table: "CaseSubcases",
                column: "ServiceAreaId",
                principalTable: "ServiceAreas",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_Users_ServiceAreas_ServiceAreaId",
                table: "Users",
                column: "ServiceAreaId",
                principalTable: "ServiceAreas",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_CaseSubcases_ServiceAreas_ServiceAreaId",
                table: "CaseSubcases");

            migrationBuilder.DropForeignKey(
                name: "FK_Users_ServiceAreas_ServiceAreaId",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Users_ServiceAreaId",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_CaseSubcases_ServiceAreaId",
                table: "CaseSubcases");

            migrationBuilder.DropColumn(
                name: "ServiceAreaId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "ServiceAreaId",
                table: "CaseSubcases");
        }
    }
}
