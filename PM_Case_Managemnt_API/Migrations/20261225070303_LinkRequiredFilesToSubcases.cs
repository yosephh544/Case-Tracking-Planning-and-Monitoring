using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class LinkRequiredFilesToSubcases : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SubcaseDefinitionRequiredFiles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    SubcaseDefinitionId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    RequiredFileId = table.Column<Guid>(type: "uniqueidentifier", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "rowversion", rowVersion: true, nullable: false),
                    TenantId = table.Column<Guid>(type: "uniqueidentifier", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SubcaseDefinitionRequiredFiles", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SubcaseDefinitionRequiredFiles_RequiredFiles_RequiredFileId",
                        column: x => x.RequiredFileId,
                        principalTable: "RequiredFiles",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_SubcaseDefinitionRequiredFiles_SubcaseDefinitions_SubcaseDefinitionId",
                        column: x => x.SubcaseDefinitionId,
                        principalTable: "SubcaseDefinitions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SubcaseDefinitionRequiredFiles_RequiredFileId",
                table: "SubcaseDefinitionRequiredFiles",
                column: "RequiredFileId");

            migrationBuilder.CreateIndex(
                name: "IX_SubcaseDefinitionRequiredFiles_SubcaseDefinitionId_RequiredFileId",
                table: "SubcaseDefinitionRequiredFiles",
                columns: new[] { "SubcaseDefinitionId", "RequiredFileId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SubcaseDefinitionRequiredFiles");
        }
    }
}
