# Employee Manager — Backend (NestJS API)

REST API for a multi-tenant employee directory. Each user account manages its own employees; all employee queries are scoped to the logged-in account.

**Stack:** NestJS 12 (ESM) · MongoDB + Mongoose · Passport JWT (httpOnly cookie or Bearer token) · class-validator · Swagger · Vitest

The frontend lives in the sibling repo [`EMPL-MANAGER-FE`](../EMPL-MANAGER-FE).

---

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Create your env file
cp .env.example .env        # PowerShell: Copy-Item .env.example .env

# 3. Make sure MongoDB is running (local install or Docker)
docker run -d --name empl-mongo -p 27017:27017 mongo:7

# 4. Load demo data (optional, recommended)
npm run seed

# 5. Start the API in watch mode
npm run start:dev
```

- API: http://localhost:5000
- Swagger UI: http://localhost:5000/api/docs

## Environment variables

Defined in `.env` (loaded by `@nestjs/config`). See [`.env.example`](.env.example).

| Variable         | Default                                          | Purpose                                                                 |
| ---------------- | ------------------------------------------------ | ----------------------------------------------------------------------- |
| `PORT`           | `5000`                                           | HTTP port the API listens on                                            |
| `MONGODB_URI`    | `mongodb://localhost:27017/employee-management`  | MongoDB connection string                                               |
| `JWT_SECRET`     | dev-only fallback                                | Secret used to sign JWTs. **Always set a strong value outside dev.**    |
| `JWT_EXPIRES_IN` | `1d`                                             | JWT lifetime (e.g. `15m`, `12h`, `1d`)                                  |
| `FRONTEND_URL`   | `http://localhost:3000`                          | Allowed CORS origin (credentials enabled, so this must be exact)        |
| `NODE_ENV`       | —                                                | When `production`, the auth cookie is set with `Secure`                 |

## Scripts

| Command                 | What it does                                                         |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run start:dev`     | Start in watch mode                                                  |
| `npm run start`         | Start once (no watch)                                                |
| `npm run build`         | Compile to `dist/`                                                   |
| `npm run start:prod`    | Run the compiled build (`node dist/main`)                            |
| `npm run seed`          | Create/refresh demo accounts and employees (see below)              |
| `npm run seed:clear`    | Remove the demo accounts and their employees                         |
| `npm test`              | Unit tests (Vitest)                                                  |
| `npm run test:e2e`      | E2E tests in `test/`                                                 |
| `npm run test:cov`      | Unit tests with coverage                                             |
| `npm run lint`          | Lint with oxlint                                                     |
| `npm run format`        | Format with Prettier                                                 |

## Demo data

`npm run seed` connects using `MONGODB_URI` from `.env` and creates two accounts:

| Email               | Password      | Employees                         |
| ------------------- | ------------- | --------------------------------- |
| `demo@example.com`  | `password123` | 40 across all 8 departments       |
| `demo2@example.com` | `password123` | 5 (same emails as demo's first 5) |

Details:

- It only touches these two accounts. Other users and their data are left alone.
- It is safe to re-run. Each run resets the demo passwords and replaces the demo employees.
- `npm run seed -- --count=100` changes how many employees the primary account gets (0–1000).
- The data is deterministic: every run creates the same people, with ~80% active, salaries scaled by department, and joining dates spread over the last 5 years.
- The second account reuses some employee emails from the first. This shows that the unique index applies per account and that each account sees only its own records.

You don't need the API running to seed; the script writes to MongoDB directly. The app builds its indexes the next time it starts.

## Manual API testing

[`requests.http`](requests.http) contains a ready-made request sequence (VS Code REST Client / JetBrains HTTP client), including multi-account isolation and edge-case checks. Swagger at `/api/docs` also supports "Authorize" with a Bearer token.

---

## API reference

All responses are JSON. Error responses share one shape (see [Errors](#errors)).

### Auth — `/auth`

| Method | Path             | Auth | Body                          | Notes                                                    |
| ------ | ---------------- | ---- | ----------------------------- | -------------------------------------------------------- |
| POST   | `/auth/register` | —    | `{ name, email, password }`   | `201`. Sets `access_token` cookie. `409` if email taken. |
| POST   | `/auth/login`    | —    | `{ email, password }`         | `200`. Sets `access_token` cookie. `401` on bad creds.   |
| POST   | `/auth/logout`   | —    | —                             | Clears the cookie.                                       |
| GET    | `/auth/me`       | ✔    | —                             | `{ id, name, email }` of the current user.               |

Register/login response:

```json
{
  "user": { "id": "665f…", "name": "Demo Admin", "email": "demo@example.com", "createdAt": "…" },
  "accessToken": "eyJhbGciOi…"
}
```

Validation: `email` must be a valid email; `password` must be at least 6 characters on register.

### Employees — `/employees` (all routes require auth)

| Method | Path              | Body / Query                 | Notes                                                       |
| ------ | ----------------- | ---------------------------- | ----------------------------------------------------------- |
| POST   | `/employees`      | `CreateEmployeeDto`          | `201`. `409` if the email already exists in this account.   |
| GET    | `/employees`      | `page, limit, search, department, status` | Paginated list, newest first.                  |
| GET    | `/employees/:id`  | —                            | `400` invalid ObjectId, `404` not found / not yours.        |
| PATCH  | `/employees/:id`  | Any subset of the create fields | Partial update. Same `400/404/409` rules.                |
| DELETE | `/employees/:id`  | —                            | `{ "message": "Employee deleted successfully" }`            |

**Employee fields**

| Field         | Type                       | Rules                                   |
| ------------- | -------------------------- | --------------------------------------- |
| `firstName`   | string                     | required                                |
| `lastName`    | string                     | required                                |
| `email`       | string                     | valid email, unique **per account**, stored lowercased |
| `phone`       | string                     | required                                |
| `department`  | string                     | required                                |
| `designation` | string                     | required                                |
| `salary`      | number                     | ≥ 0                                     |
| `joiningDate` | ISO date string            | e.g. `2024-01-15`                       |
| `status`      | `"active"` \| `"inactive"` | optional, defaults to `active`          |

**List query parameters**

| Param        | Default | Behaviour                                                                 |
| ------------ | ------- | ------------------------------------------------------------------------- |
| `page`       | `1`     | ≥ 1                                                                       |
| `limit`      | `10`    | 1–100                                                                     |
| `search`     | —       | Case-insensitive substring match on firstName, lastName, email, designation |
| `department` | —       | Case-insensitive **exact** match                                          |
| `status`     | —       | `active` or `inactive`                                                    |

List response:

```json
{ "data": [ /* Employee */ ], "total": 40, "page": 1, "limit": 10, "totalPages": 4 }
```

### Errors

Every error passes through the global `HttpExceptionFilter` and has this shape:

```json
{
  "statusCode": 400,
  "error": "Bad Request",
  "message": ["Salary cannot be negative"],
  "timestamp": "2026-12-08T10:00:00.000Z",
  "path": "/employees"
}
```

`message` is a string, or an array of strings for validation errors. The filter also maps MongoDB duplicate-key errors (`11000`) to `409`, and Mongoose `ValidationError`/`CastError` to `400`.

---

## Architecture

```
src/
├── main.ts                 # Bootstrap: cookie-parser, CORS, ValidationPipe, exception filter, Swagger
├── app.module.ts           # Root module: ConfigModule (global), MongooseModule, feature modules
├── auth/
│   ├── auth.controller.ts  # register / login / logout / me; sets the httpOnly cookie
│   ├── auth.service.ts     # bcrypt hashing + JWT signing
│   ├── jwt.strategy.ts     # Reads JWT from cookie first, then Authorization header
│   ├── jwt-auth.guard.ts
│   └── dto/
├── users/                  # User schema + service (exported to AuthModule; no HTTP routes)
├── employees/
│   ├── employees.controller.ts  # Guarded with JwtAuthGuard at class level
│   ├── employees.service.ts     # Every query filters by owner = current user id
│   ├── employee.schema.ts       # Compound unique index { owner, email }
│   └── dto/
└── common/
    ├── decorators/current-user.decorator.ts  # @CurrentUser() / @CurrentUser('id')
    ├── filters/http-exception.filter.ts      # Uniform error shape
    └── pipes/parse-object-id.pipe.ts         # 400 on malformed :id
scripts/
├── seed.js                 # Demo data loader
└── patch-cmd-shims.js      # postinstall: fixes Windows .cmd shims for paths containing '&'
```

### Request flow

1. **Auth.** On register/login, `AuthService` signs a JWT with `{ sub: userId, email }`. The controller returns the token in the body and also sets it as an `httpOnly`, `SameSite=Lax` cookie named `access_token`, which lasts 1 day.
2. **Authenticated requests.** `JwtStrategy` takes the token from the `access_token` cookie, or from `Authorization: Bearer …` if there is no cookie. It verifies the token, then loads the user to confirm they still exist. The user is attached as `req.user = { id, name, email }`.
3. **Tenant scoping.** Controllers pass `@CurrentUser('id')` to the service. Every employee query includes `owner: userId`. As a result, an employee that belongs to another account returns **404**, not 403, so the API does not reveal which IDs exist.
4. **Validation.** The global `ValidationPipe` (`whitelist: true, transform: true`) strips unknown fields and converts query strings to numbers. You cannot set `owner` through the API.

### Data model

- **users**: `name`, `email` (unique, lowercased), `password` (bcrypt hash, `select: false`), `createdAt`.
- **employees**: the fields above, plus `owner` (ObjectId → users, indexed), `createdAt`, and `updatedAt`. A compound unique index on `{ owner, email }` lets two accounts store the same employee email.

### Deployment notes

- Set a strong `JWT_SECRET` and `NODE_ENV=production`. In production the cookie is `Secure`, so it needs HTTPS.
- The cookie is `SameSite=Lax`. That works when the frontend and API are on the same site, such as `localhost:3000` → `localhost:5000`, or `app.example.com` → `api.example.com`. If they are on entirely different domains, you would need `SameSite=None; Secure`, or have the frontend proxy API calls.
- `FRONTEND_URL` must exactly match the frontend origin, because CORS runs with `credentials: true`.
