# PM and Case Management

Initial .NET 10 API and Angular client foundation.

## Run locally

Start the API:

```powershell
dotnet run --project PM_Case_Managemnt_API
```

The API listens at `http://localhost:5163`; its health endpoint is
`http://localhost:5163/api/health`.

In another terminal, start the client:

```powershell
cd PM_Case_Managemnt_CLIENT
npm install
npm start
```

The Angular client is available at `http://localhost:4200`.

The API and client currently provide scaffolding only. Domain models, persistence,
authentication, and mobile functionality are not implemented yet.
