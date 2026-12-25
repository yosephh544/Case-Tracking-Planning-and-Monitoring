using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class AddRequiredFileRules : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "IsRequired",
                table: "RequiredFiles",
                type: "bit",
                nullable: false,
                // Existing documents keep behaving as before: required.
                defaultValue: true);

            migrationBuilder.AddColumn<int>(
                name: "MaxSizeMb",
                table: "RequiredFiles",
                type: "int",
                nullable: false,
                // Existing documents keep the previous global upload limit.
                defaultValue: 10);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "IsRequired",
                table: "RequiredFiles");

            migrationBuilder.DropColumn(
                name: "MaxSizeMb",
                table: "RequiredFiles");
        }
    }
}
