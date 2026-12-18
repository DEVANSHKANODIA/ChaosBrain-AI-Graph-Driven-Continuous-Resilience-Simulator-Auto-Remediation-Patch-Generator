# ChaosBrain Authentication

## Local setup

1. Copy `.env.example` to `.env` in the repository root.
2. Set `SESSION_SECRET` to a unique long random value.
3. Keep `COOKIE_SECURE=false` and `COOKIE_SAMESITE=lax` for local HTTP development.
4. Start the frontend and backend on their local origins.
5. Configure SMTP variables or leave them empty to disable delivery in local development.

## Google OAuth

1. Open Google Cloud Console and create or select a project.
2. Configure the OAuth consent screen and add authorized domains for production.
3. Create an OAuth 2.0 Client ID with application type **Web application**.
4. Add `http://localhost:8000/api/auth/google/callback` as an authorized redirect URI for local development.
5. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` only in backend environment variables.
6. Set `FRONTEND_URL` to the exact frontend origin.
7. Restart the backend, open `/login`, and choose Continue with Google.

Production:

1. Add the HTTPS frontend and backend origins to the Google OAuth consent configuration.
2. Add the exact production callback URI, for example `https://api.example.com/api/auth/google/callback`.
3. Set `COOKIE_SECURE=true`, `FRONTEND_URL=https://app.example.com`, `BACKEND_URL=https://api.example.com`, and trusted `CORS_ORIGINS`.
4. Use `samesite=none` only for a genuinely cross-site frontend/backend deployment and only with HTTPS.
5. Verify OAuth state and nonce validation, secure cookies, and the redirect in a browser.

Never commit `.env`, Google client secrets, SMTP passwords, or database credentials.
