# USDT Calculator

## Database migrations

Set `DATABASE_URL` (or the supported PostgreSQL connection variables) and run
`npm run migrate` once before deploying an application version that changes the
schema. The API server does not run schema migrations during startup.
