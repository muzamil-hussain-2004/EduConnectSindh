# EduConnect Sindh

[![Backend CI](https://github.com/muzamil-hussain-2004/EduConnectSindh/actions/workflows/backend-ci.yml/badge.svg)](https://github.com/muzamil-hussain-2004/EduConnectSindh/actions/workflows/backend-ci.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A520-339933?logo=node.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![License](https://img.shields.io/badge/license-UNLICENSED-lightgrey)

**A smart tutor discovery, verification and online learning platform for Jamshoro, Sindh.**

Final Year Project 2026 · Department of Information Technology · University of Sindh, Jamshoro.

EduConnect Sindh connects students and parents with verified local tutors, and adds online courses, scheduled classes and an AI-assisted learning module. Jamshoro is the pilot city; the data model is built so Hyderabad and other cities can be added without code changes.

---

## Features

| Module                                                                      | Status  |
| --------------------------------------------------------------------------- | ------- |
| Project foundation (config, logging, errors, security, DB, tests, docs, CI) | ✅ Done |
| Authentication and role-based access (student, parent, tutor, admin)        | ✅ Done |
| Tutor profiles, subjects and areas                                          | ✅ Done |
| Admin-controlled tutor verification (documents stay private)                | ✅ Done |
| Tutor search and filters (cached in Redis)                                  | ✅ Done |
| Requests, shortlist, matching and recommendations                           | ✅ Done |
| Reviews and ratings with moderation                                         | ✅ Done |
| Courses, lessons, enrollment and progress (backend)                         | ✅ Done |
| Notifications (real-time with Socket.IO)                                    | ✅ Done |
| Course pages: browse, detail, learning view, tutor course builder           | ✅ Done |
| Virtual class scheduling and seat booking                                   | ✅ Done |
| AI learning assistant (grounded in course lessons)                          | ✅ Done |
| Admin overview (stats, 14-day sign-ups) and user management                 | ✅ Done |

Detailed progress, with explanations of every step: **[PROGRESS.md](./PROGRESS.md)**. How the code and data flow: **[docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)**, and every package explained in **[docs/DEPENDENCIES.md](./docs/DEPENDENCIES.md)**.

## Tech stack

| Area                    | Technology                                                                |
| ----------------------- | ------------------------------------------------------------------------- |
| Runtime and language    | Node.js 20+, TypeScript (strict)                                          |
| API                     | Express 5, REST, OpenAPI/Swagger                                          |
| Database                | PostgreSQL 16 with Prisma ORM                                             |
| Cache, queues, realtime | Redis 7, BullMQ (jobs), Socket.IO (live push)                             |
| Auth                    | JWT access tokens, rotating refresh tokens, argon2 password hashing, RBAC |
| Validation              | Zod                                                                       |
| Security                | helmet, CORS, rate limiting                                               |
| Logging                 | Pino                                                                      |
| Testing                 | Vitest, Supertest                                                         |
| Quality                 | ESLint, Prettier, Husky, lint-staged                                      |
| DevOps                  | Docker Compose, GitHub Actions                                            |
| Frontend                | React 19, Vite, Tailwind CSS 4, Redux Toolkit + RTK Query, React Router   |

## Architecture

Every feature is a self-contained module, and every request flows the same way:

```
routes → middlewares (auth, validation, rate limit) → controller → service → repository → PostgreSQL / Redis
```

- **Controller:** reads the request and sends the response. No business logic.
- **Service:** business rules.
- **Repository:** the only layer that talks to the database.

Errors are thrown as `AppError` and one global handler returns a consistent JSON shape:

```json
{
  "success": false,
  "error": { "code": "NOT_FOUND", "message": "Tutor not found" }
}
```

## Project structure

```
EduConnectSindh/
├─ backend/
│  ├─ src/
│  │  ├─ app.ts, server.ts      # Express app / process startup
│  │  ├─ config/                # env (Zod), logger, database, swagger
│  │  ├─ middlewares/           # auth, validation, errors, rate limiting
│  │  ├─ modules/               # features: auth, users, tutors, ... (routes/controller/service/repository)
│  │  ├─ shared/                # AppError, utils, constants, types
│  │  ├─ integrations/          # AI, maps, mail, storage wrappers
│  │  ├─ jobs/, sockets/        # background workers, real-time
│  │  └─ database/              # Prisma schema, migrations, seeds
│  ├─ tests/                    # unit/, integration/, e2e/
│  └─ docker-compose.yml        # PostgreSQL + Redis
├─ frontend/                    # React app (see docs/FRONTEND.md)
├─ .github/workflows/           # CI
├─ PROGRESS.md                  # build guide and tracker
└─ README.md
```

## Getting started

### Run the whole project with Docker, Neon and Cloudinary

This local setup runs the frontend, API and Redis in Docker. PostgreSQL stays on Neon and new
uploads go to Cloudinary.

1. Start Docker Desktop and make sure its engine is running.
2. In `backend/.env`, set `DATABASE_URL` to your Neon connection string, `CLOUDINARY_URL` to your
   Cloudinary API environment variable, and set strong `JWT_ACCESS_SECRET` and
   `JWT_REFRESH_SECRET` values. Copy `backend/.env.example` to `backend/.env` first if needed.
   Never commit or share this file.
3. From the project root, run:

   ```powershell
   docker compose -p educonnect-cloud -f docker-compose.cloud.yml up --build -d
   ```

4. Open <http://localhost:8080>. Check the services and the database connection with:

   ```powershell
   docker compose -p educonnect-cloud -f docker-compose.cloud.yml ps
   Invoke-RestMethod http://localhost:8080/health
   ```

   The health response should include `status: ok` and `database: up`. The API applies existing
   Prisma migrations to the configured Neon database on startup; review migrations before starting
   it against a database containing important data. This setup does **not** seed an admin account.
   If starter data is needed, configure a strong `ADMIN_PASSWORD` and the desired `ADMIN_EMAIL` in
   `backend/.env`, then run:

   ```powershell
   docker compose -p educonnect-cloud -f docker-compose.cloud.yml run --rm --no-deps api npm run db:seed
   ```

   Seeding changes the configured Neon database; an existing admin account's password is not reset.

To stop the project without deleting data:

```powershell
docker compose -p educonnect-cloud -f docker-compose.cloud.yml down
```

Port `8080` must be free. The cloud setup is for local development over HTTP, not production
hosting. It keeps existing files from `backend/uploads/.private` accessible via a bind mount; files
from the separate Docker demo volume are not automatically migrated. Cloudinary holds new files,
while Neon holds their metadata. Docker Desktop must be able to start containers before this works.
Docker administrators can inspect container environment variables, so do not share the output of
`docker inspect` or `docker compose config` when it contains credentials.

If startup hangs at `redis Starting`, check Docker Desktop's engine and restart it if safe for
other Docker users. To inspect the cloud stack without deleting data, run
`docker compose -p educonnect-cloud -f docker-compose.cloud.yml ps -a`.

### Run without Docker using cloud services

Install Node.js 20 or newer. Configure `backend/.env` with the Neon `DATABASE_URL`, Cloudinary
`CLOUDINARY_URL`, and a managed Redis `REDIS_URL` using a TLS `rediss://` TCP connection. Do not
use a Redis REST URL, and never share or commit these credentials. Redis must support the Redis
commands used by BullMQ; check the provider's limits and pricing, since workers can issue commands
even when idle.

On first setup, install dependencies in both `backend` and `frontend` with `npm install`. If the
Neon database has not been migrated, review the migrations and run `npm run db:deploy` from
`backend`; this changes the configured database. Seeding is optional and also changes that database.

From the project root, start the services in two PowerShell windows:

```powershell
cd backend
npm run dev
```

```powershell
cd frontend
npm run dev
```

Open <http://localhost:5173>. The API runs on port 5000; check it with
`Invoke-RestMethod http://localhost:5000/health`. This checks the database without using the
Redis-backed rate limiter; it does not check Redis. Other routes still use rate limiting.
Cloudinary holds new uploads, while Neon stores application data and file metadata. Docker and WSL
are not required for this setup.

### Quick demo with Docker (no Node, no database setup)

Install [Docker Desktop](https://www.docker.com/products/docker-desktop/), then from the project root:

```bash
docker compose up --build
```

This separate demo uses local PostgreSQL and local uploads, **not Neon or Cloudinary**. Open
<http://localhost:8080> and log in as `admin@educonnect.local` / `ChangeMe123!`. Stop with
`Ctrl+C`; `docker compose down -v` also wipes the demo data. The secrets in `docker-compose.yml`
are for demos only. Do not run both Docker setups on port 8080 at once.

### Manual setup with local PostgreSQL and Redis

### Prerequisites

- Node.js 20 or newer
- Docker Desktop (for PostgreSQL and Redis)
- Git

### Setup

```bash
git clone https://github.com/muzamil-hussain-2004/EduConnectSindh.git
cd EduConnectSindh/backend

npm install
cp .env.example .env          # Windows: copy .env.example .env
# edit .env: set strong JWT secrets (see comments inside the file)

npm run docker:up             # start PostgreSQL (port 5433) and Redis (6379)
npm run db:migrate            # create the tables
npm run db:seed               # starter data: Jamshoro, areas, subjects, admin user
npm run dev                   # API on http://localhost:5000
```

### Frontend

```bash
cd frontend
npm install
npm run dev                   # http://localhost:5173 (proxies /api to the backend on :5000)
```

Other scripts: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`. See [docs/FRONTEND.md](./docs/FRONTEND.md) for structure and flow.

Backend integration tests need PostgreSQL and Redis and expect the test database to be migrated and seeded (`npm run db:migrate` and `npm run db:seed`) before `npm test`. Use a separate test database; tests create and delete records.

For Cloudinary file storage, set `CLOUDINARY_URL` in the backend's private `.env`. New uploads then
use Cloudinary; existing files on disk are not migrated automatically. See
[docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md#2b-cloudinary-uploaded-files) for privacy, limits and deployment details.

**Frontend features:** home, tutor search with filters (URL-based; sidebar on desktop, sheet on mobile), tutor profile with reviews and request form, student/parent dashboard (requests, shortlist), tutor dashboard (incoming requests, profile editor, verification upload), admin screens (verification queue, review moderation), and live notifications via Socket.IO. Design follows the E-Tutor Figma (orange `#FF6636`, Inter) and is responsive down to 360px.

Course payments are not integrated yet: students can enroll in free courses, but new enrollments in priced courses are blocked. Existing enrollments remain accessible. Easypaisa integration requires merchant approval, official credentials, and server-side payment verification.

Only published profiles belonging to active, verified tutors are visible in public tutor discovery.

The study assistant uses course lesson and material text. When an AI provider is configured, questions and relevant course content are sent to that provider; otherwise, the assistant uses keyword search.

Email addresses are not currently verified during registration.

For production requirements and known limitations, see the
[deployment readiness checklist](./docs/DEPLOYMENT.md#production-readiness-checklist).

### Useful URLs

| URL                            | What                              |
| ------------------------------ | --------------------------------- |
| http://localhost:5000/health   | Health check (API and database)   |
| http://localhost:5000/api/docs | Interactive Swagger documentation |

## Scripts (run inside `backend/`)

| Command                               | Purpose                              |
| ------------------------------------- | ------------------------------------ |
| `npm run dev`                         | Start with auto-reload               |
| `npm run build` / `npm start`         | Compile and run production build     |
| `npm test`                            | Run all tests (needs Docker running) |
| `npm run test:coverage`               | Tests with coverage report           |
| `npm run lint` / `npm run format`     | ESLint / Prettier                    |
| `npm run typecheck`                   | TypeScript check without output      |
| `npm run db:migrate -- --name <name>` | Create and apply a migration         |
| `npm run db:seed`                     | Insert starter data (safe to repeat) |
| `npm run db:studio`                   | Browse data in the browser           |
| `npm run docker:up` / `docker:down`   | Start / stop PostgreSQL and Redis    |

## API overview

Base path: `/api/v1`. Full interactive reference at `/api/docs`.

| Method | Path                                 | Description                                             | Auth            |
| ------ | ------------------------------------ | ------------------------------------------------------- | --------------- |
| POST   | `/auth/register`                     | Create a student, parent or tutor account               | Public          |
| POST   | `/auth/login`                        | Log in, receive an access token and refresh cookie      | Public          |
| POST   | `/auth/refresh`                      | Rotate the refresh token, get a new access token        | Cookie          |
| POST   | `/auth/logout`                       | Revoke the refresh token                                | Cookie          |
| PATCH  | `/users/me`                          | Update my name / phone                                  | Bearer token    |
| POST   | `/users/me/password`                 | Change password (logs out all devices)                  | Bearer token    |
| GET    | `/users`                             | List users (pagination, role/status/search filters)     | Admin           |
| PATCH  | `/users/:id/status`                  | Suspend or reactivate a user                            | Admin           |
| GET    | `/tutors/me`                         | My tutor profile                                        | Tutor           |
| PUT    | `/tutors/me`                         | Create or replace my tutor profile                      | Tutor           |
| GET    | `/tutors`                            | Search tutors (filters, sort, pagination, Redis cached) | Public          |
| GET    | `/tutors/recommended`                | Best-matching tutors with score and reasons             | Public          |
| GET    | `/tutors/:id`                        | Public tutor profile (published only)                   | Public          |
| POST   | `/requests`                          | Send a tutoring request                                 | Student/Parent  |
| GET    | `/requests/mine`                     | My sent requests                                        | Student/Parent  |
| GET    | `/requests/incoming`                 | Requests I received                                     | Tutor           |
| POST   | `/requests/:id/accept`               | Accept a pending request (shares contact)               | Tutor           |
| POST   | `/requests/:id/decline`              | Decline a pending request                               | Tutor           |
| POST   | `/requests/:id/cancel`               | Cancel my pending request                               | Student/Parent  |
| GET    | `/shortlist`                         | My saved tutors                                         | Student/Parent  |
| PUT    | `/shortlist/:id`                     | Save a tutor (idempotent)                               | Student/Parent  |
| DELETE | `/shortlist/:id`                     | Remove a saved tutor                                    | Student/Parent  |
| GET    | `/tutors/:id/reviews`                | Visible reviews of a tutor                              | Public          |
| PUT    | `/tutors/:id/reviews`                | Create or edit my review (needs accepted request)       | Student/Parent  |
| DELETE | `/tutors/:id/reviews`                | Delete my review                                        | Student/Parent  |
| GET    | `/reviews`                           | Moderation queue                                        | Admin           |
| POST   | `/reviews/:id/hide`                  | Hide a review                                           | Admin           |
| POST   | `/reviews/:id/unhide`                | Restore a review                                        | Admin           |
| GET    | `/notifications`                     | My notifications (`unreadOnly`, pagination)             | Any user        |
| GET    | `/notifications/unread-count`        | Unread count for the bell badge                         | Any user        |
| POST   | `/notifications/:id/read`            | Mark one as read                                        | Any user        |
| POST   | `/notifications/read-all`            | Mark all as read                                        | Any user        |
| GET    | `/courses`                           | Browse published courses (filters, sort, paging)        | Public          |
| GET    | `/courses/:id`                       | Course outline (no lesson content)                      | Public          |
| POST   | `/courses`                           | Create a draft course                                   | Tutor           |
| GET    | `/courses/mine`                      | My courses incl. drafts                                 | Tutor           |
| PATCH  | `/courses/:id`                       | Edit my course                                          | Tutor (owner)   |
| DELETE | `/courses/:id`                       | Delete (409 if students enrolled)                       | Tutor (owner)   |
| POST   | `/courses/:id/publish`               | Publish (needs ≥ 1 lesson); `/unpublish` reverses       | Tutor (owner)   |
| POST   | `/courses/:id/lessons`               | Add lesson; `PATCH`/`DELETE /:lessonId` edit or remove  | Tutor (owner)   |
| POST   | `/courses/:id/enroll`                | Enroll; `DELETE` leaves; `GET /enrollment` for progress | Student/Parent  |
| GET    | `/courses/:id/lessons/:lid`          | Read lesson (owner, enrolled, admin)                    | Signed in       |
| POST   | `/courses/:id/lessons/:lid/complete` | Mark lesson done; `DELETE` unmarks                      | Student/Parent  |
| GET    | `/enrollments/mine`                  | My learning with progress %                             | Student/Parent  |
| POST   | `/courses/:id/assistant`             | Ask a question; answered from the course lessons        | Owner/Enrolled  |
| GET    | `/classes`                           | Upcoming live classes (filter by `courseId`)            | Public          |
| POST   | `/classes`                           | Schedule a class; `PATCH /:id`, `POST /:id/cancel`      | Tutor           |
| GET    | `/classes/mine`, `/classes/booked`   | My scheduled classes / my booked seats                  | Tutor / Student |
| POST   | `/classes/:id/book`                  | Book a seat (no overselling); `DELETE` cancels          | Student/Parent  |
| GET    | `/classes/:id/join`                  | Private meeting link (owner, booked student, admin)     | Signed in       |
| GET    | `/admin/stats`                       | Platform counts and 14-day sign-ups                     | Admin           |

Live events: connect to Socket.IO on the same port with `auth: { token: <accessToken> }` and listen for the `notification` event.
| GET | `/catalog/cities` | Cities with their areas | Public |
| GET | `/catalog/subjects` | All subjects | Public |
| GET | `/verification/me` | My verification status and documents | Tutor |
| POST | `/verification/documents` | Upload a CNIC/degree file (JPG, PNG, PDF, max 5 MB) | Tutor |
| DELETE | `/verification/documents/:id` | Delete my document | Tutor |
| POST | `/verification/submit` | Submit documents for review | Tutor |
| GET | `/verification/documents/:id/file` | Download a document | Owner / Admin |
| GET | `/verification/requests` | List requests (filter by status) | Admin |
| GET | `/verification/requests/:id` | Request details with documents | Admin |
| POST | `/verification/requests/:id/approve` | Approve (tutor becomes VERIFIED) | Admin |
| POST | `/verification/requests/:id/reject` | Reject with a reason | Admin |
| GET | `/auth/me` | Current user | Bearer token |

## Security highlights

- Passwords hashed with **argon2id**; never stored or logged in plain text.
- Short-lived **JWT access tokens** (15 min). **Refresh tokens** are random, stored only as an HMAC hash, delivered in an `httpOnly` cookie, rotated on every use, with reuse detection.
- Each authenticated API request checks the account's current status and role, so suspension blocks existing access tokens immediately.
- Login, register and refresh are rate limited; login answers are identical for unknown email and wrong password.
- Rate limits are shared through Redis. If Redis is unavailable, protected requests fail closed with HTTP 503; login, registration and refresh use separate limits.
- Strict env validation: the app refuses to start with weak or missing secrets.
- Identity documents are stored privately and are accessible only to their owner and admins.

## Workflow and conventions

- Branches: `main` is always working. Larger features may use `feat/<module>` branches.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `feat(auth): add login`, `fix: ...`, `docs: ...`, `test: ...`.
- A pre-commit hook formats and lints staged files. CI runs format check, lint, typecheck, tests and build on every push.
- Every new endpoint ships with tests and an OpenAPI entry.

## Team

| Name                   | Roll No.    | Role                  |
| ---------------------- | ----------- | --------------------- |
| Muzamil Hussain Burfat | 2k23/IT/116 | Project Lead, backend |

Supervisor: Prof. Muhammad Ali Nizamani.

## License

Academic project, all rights reserved (UNLICENSED).
