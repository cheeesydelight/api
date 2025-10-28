# RolePlay API CTF

**RolePlay API** is a compact web-based capture-the-flag challenge. Players interact with a minimalist API console to create accounts, log in, and experiment with role-based access.

## Quick Start

```bash
npm install
npm start
```

The server listens on [http://localhost:3000](http://localhost:3000) and serves both the API and the single-page interface.

## Development

For auto-reloading during development:

```bash
npm run dev
```

## Environment Variables

- `PORT` — Server port (default: `3000`)

## Available Endpoints (Public)

- **POST** `/api/v1/users` — Create a new account with `{"username","password"}`.
- **POST** `/api/v1/login` — Exchange credentials for a session token.
- **GET** `/api/v1/me` — Inspect the authenticated account details (requires `Authorization: Bearer <token>`).
- **POST** `/api/v1/flag` — Restricted endpoint that requires elevated privileges.

All data is stored in-memory; restarting the server resets the environment.

## Token Format

The API issues simulated JWT-style tokens that look realistic but use a simplified validation scheme. Tokens are base64url-encoded JSON payloads with a simulated signature appended.

**Example token structure:**
```
<base64url(payload)>.simulated-signature
```

Where the payload contains:
```json
{
  "id": "user-uuid",
  "role": "user",
  "exp": 1234567890
}
```

## Deployment

This app can be deployed to platforms like Render, Heroku, or Vercel. Ensure environment variables are set appropriately for production.

**Example deployment steps for Render:**

1. Connect your repository
2. Set build command: `npm install`
3. Set start command: `npm start`
4. Configure environment variables if needed
5. Deploy

## Notes

- Rate limiting is in place to prevent abuse
- Responses include realistic timestamps and UUIDs
- All data is ephemeral and resets on server restart
