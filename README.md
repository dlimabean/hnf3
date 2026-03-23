# hnf3

Online Hand and Foot web game built with Next.js, TypeScript, Prisma, PostgreSQL, and Socket.IO.

## Local development

1. Start PostgreSQL:

   ```powershell
   docker compose up -d
   ```

2. Create a local environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Install dependencies and generate Prisma Client:

   ```powershell
   npm install
   ```

4. Apply migrations:

   ```powershell
   npx prisma migrate dev
   ```

5. Start the app:

   ```powershell
   npm run dev
   ```

The app runs on `http://localhost:3000`.

## Production deployment on DigitalOcean

This repo is ready for DigitalOcean App Platform as a single web service. The custom `server.mjs` process serves both Next.js and Socket.IO on the same port, which keeps deployment simple.

The repo also includes a checked-in App Platform spec at `.do/app.yaml`.

### Recommended setup

- App Platform web service using the included `Dockerfile`
- App Platform pre-deploy migration job from `.do/app.yaml`
- Managed PostgreSQL database
- One app instance to start

### Required environment variable

- `DATABASE_URL`: PostgreSQL connection string for your production database

### Health check

- Path: `/api/health`
- Port: `3000`

The health endpoint verifies both the web app and database connectivity.

### App Platform steps

1. Push the latest repo state to GitHub.
2. In DigitalOcean, create a Managed PostgreSQL database.
3. Open `.do/app.yaml` and replace `REPLACE_WITH_DATABASE_URL` with the production connection string, or set that value in the DigitalOcean UI before deploy.
4. Create a new App Platform app from GitHub and select `dlimabean/hnf3`.
5. Import the app spec from `.do/app.yaml`.
6. Confirm the web service uses port `3000` and the health check path `/api/health`.
7. Deploy the app.

### Runtime behavior

- The image runs `npm run build` during Docker build.
- The pre-deploy job runs `npx prisma migrate deploy` before each deployment.
- The web service container runs `npm run start`.
- The app listens on `0.0.0.0:3000`, which is required for App Platform health checks and routing.

## Planning docs

- Product plan: `docs/plan.md`
- MVP UI plan: `docs/ui-plan.md`
- Tech stack plan: `docs/tech-stack.md`
- Rules spec: `docs/rules-spec.md`
- Data model: `docs/data-model.md`
- Architecture notes: `docs/decisions.md`
- Feature backlog: `docs/backlog.md`
- Tech debt: `docs/tech-debt.md`
