using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class AddSubcaseActions : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "AssignedUserId",
                table: "CaseSubcases",
                type: "uniqueidentifier",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AssignedUserName",
                table: "CaseSubcases",
                type: "nvarchar(150)",
                maxLength: 150,
                nullable: true,
                collation: "Latin1_General_100_CI_AS");

            migrationBuilder.CreateTable(
                name: "CaseSubcaseActions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseRecordId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CaseSubcaseId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    Action = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    FromStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    ToStatus = table.Column<string>(type: "nvarchar(30)", maxLength: 30, nullable: false),
                    Note = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true, collation: "Latin1_General_100_CI_AS"),
                    UserId = table.Column<Guid>(type: "uniqueidentifier", nullable: true),
                    UserName = table.Column<string>(type: "nvarchar(150)", maxLength: 150, nullable: true, collation: "Latin1_General_100_CI_AS"),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_CaseSubcaseActions", x => x.Id);
                    table.ForeignKey(
                        name: "FK_CaseSubcaseActions_CaseSubcases_CaseSubcaseId",
                        column: x => x.CaseSubcaseId,
                        principalTable: "CaseSubcases",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_CaseSubcaseActions_CaseRecordId_CreatedAt",
                table: "CaseSubcaseActions",
                columns: new[] { "CaseRecordId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_CaseSubcaseActions_CaseSubcaseId",
                table: "CaseSubcaseActions",
                column: "CaseSubcaseId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "CaseSubcaseActions");

            migrationBuilder.DropColumn(
                name: "AssignedUserId",
                table: "CaseSubcases");

            migrationBuilder.DropColumn(
                name: "AssignedUserName",
                table: "CaseSubcases");
        }
    }
}
