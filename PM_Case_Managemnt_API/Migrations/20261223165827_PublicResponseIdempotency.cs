using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PM_Case_Managemnt_API.Migrations
{
    /// <inheritdoc />
    public partial class PublicResponseIdempotency : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "IdempotencyKey",
                table: "ClientUpdateSubmissions",
                type: "nvarchar(128)",
                maxLength: 128,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "RequestHash",
                table: "ClientUpdateSubmissions",
                type: "nvarchar(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "ResponseStatus",
                table: "ClientUpdateSubmissions",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_ClientUpdateSubmissions_TenantId_ClientUpdateRequestId",
                table: "ClientUpdateSubmissions",
                columns: new[] { "TenantId", "ClientUpdateRequestId" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_ClientUpdateSubmissions_TenantId_ClientUpdateRequestId",
                table: "ClientUpdateSubmissions");

            migrationBuilder.DropColumn(
                name: "IdempotencyKey",
                table: "ClientUpdateSubmissions");

            migrationBuilder.DropColumn(
                name: "RequestHash",
                table: "ClientUpdateSubmissions");

            migrationBuilder.DropColumn(
                name: "ResponseStatus",
                table: "ClientUpdateSubmissions");
        }
    }
}
