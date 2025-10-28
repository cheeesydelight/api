# RolePlay API CTF

RolePlay API is a compact web-based capture-the-flag challenge. Players interact with a minimalist API console to create accounts, log in, and experiment with role-based access.

## Quick start

```bash
npm install
npm start
```

The server listens on [http://localhost:3000](http://localhost:3000) and serves both the API and the single-page interface.

## Available endpoints (public)

- `POST /api/v1/users` — Create a new account with `{"username","password"}`.
- `POST /api/v1/login` — Exchange credentials for a session token.
- `GET /api/v1/me` — Inspect the authenticated account details.
- `POST /api/v1/flag` — Restricted endpoint that requires elevated privileges.

All data is stored in-memory; restarting the server resets the environment.
