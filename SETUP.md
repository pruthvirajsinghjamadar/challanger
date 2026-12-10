# Creator Wars — Vercel + Google Sheets

This is a small two-creator starter deployment. The website is static HTML; Vercel hosts it and the `/api` serverless function connects to a private Google Sheet. It does NOT use browser localStorage as the database.

## 1) Create the Google Sheets database

1. Create a Google Sheet named `Creator Wars Database`.
2. Create five tabs with these exact names: `Users`, `Submissions`, `Statistics`, `Corrections`, `Audit_Log`.
3. Copy the exact header rows and sample user rows from `database/README.txt`.
4. Keep the sheet private. Do not publish it to the web.

## 2) Create a Google service account

1. Open https://console.cloud.google.com/ and create/select a Google Cloud project.
2. Enable **Google Sheets API**.
3. Go to IAM & Admin → Service Accounts → Create service account.
4. Create a JSON key and download it.
5. Open the JSON key file and copy the `client_email`.
6. Share your Google Sheet with that `client_email` as **Editor**. Do not share it publicly.
7. Convert the whole JSON key file to Base64:
   - macOS/Linux: `base64 -i service-account.json | tr -d '\\n'`
   - Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("service-account.json"))`
8. Keep this Base64 value private. Never commit it to GitHub.

## 3) Configure environment variables

Copy `.env.example` values into Vercel → Project → Settings → Environment Variables.

Required:
- `GOOGLE_SHEETS_ID`: the long ID between `/d/` and `/edit` in the Google Sheet URL.
- `GOOGLE_SERVICE_ACCOUNT_JSON_BASE64`: Base64 output from step 7.
- `CW_PRUTHVI_PASSWORD`: strong unique password for username `pruthvi`.
- `CW_SHRAVANI_PASSWORD`: strong unique password for username `shravani`.
- `JWT_SECRET`: random secret of at least 32 characters.
- `CHALLENGE_START_DATE`: challenge start date in YYYY-MM-DD.
- `CHALLENGE_DAYS`: normally 30.
- `CHALLENGE_TIMEZONE`: `Asia/Kolkata`.

Set variables for Production, Preview and Development as needed. Redeploy after changing environment variables.

## 4) Deploy to Vercel

1. Upload the contents of this folder to a new GitHub repository (the `index.html`, `api`, `database`, `package.json`, `vercel.json` and `SETUP.md` must be at repository root).
2. In Vercel, Add New → Project → import that repository.
3. Framework preset: Other. Build command: leave empty. Output directory: `.`.
4. Add the environment variables above.
5. Deploy.

## 5) Test

1. Open the deployed URL in a private/incognito window.
2. Sign in as `pruthvi` using the password you configured.
3. Submit a test YouTube URL and a statistics row.
4. Sign out, sign in as `shravani`, and verify both creators appear in the dashboard/leaderboard.
5. Confirm new rows appear in the Google Sheet.

## Important limitations and security notes

- This starter is designed for two named accounts, not public self-registration.
- The API authenticates using two server-side passwords and signed 14-day sessions. Passwords and service-account credentials stay in Vercel environment variables.
- The spreadsheet must remain private. Do not expose the service account JSON or private key in frontend code or GitHub.
- The current starter implements login, shared dashboard/leaderboard, daily video submissions, daily statistics, and profile editing.
- Correction approval, image uploads, YouTube API automation, and full feature parity with the original demo UI are not implemented in this starter yet.
- Google Sheets is convenient for low-volume use but is not a transactional database. Concurrent writes, quotas, and spreadsheet edits can cause issues. For growth, migrate to Supabase/PostgreSQL.
- Add rate limiting and stricter operational monitoring before opening this beyond the two intended users.
