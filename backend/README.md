# Pulsework AI backend

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set your MongoDB URI, a long random `JWT_SECRET`, `ADMIN_EMAIL` for the first Admin account, Cloudinary credentials, and Gemini API key.
3. Start the API with `npm run dev` (or `npm start`).

## Authentication and integrations

- Signup and login work with email and password; no SMTP or email service is required. When no active Admin exists, only the email configured in `ADMIN_EMAIL` can self-register as the initial Admin. After that, Admins create User accounts from the workspace so each account belongs to the correct team. Admin-created role changes are restricted to authenticated Admins. Passwords are hashed with bcrypt, and successful sign-in returns a signed, expiring JWT.
- Admins can update a team's name, email, role, active status, or reset its password. Users can read their own profile and receive profile updates live; inactive accounts and sessions invalidated by a password reset are rejected.
- Three failed login attempts for the same email and client address trigger a persistent 10-minute lockout. Authentication success, failure, and lockout events are logged without logging passwords or email addresses.
- Admins can assign one task to multiple active Users in their team. Each assignee sees the task in their saved task list and receives assignment, status, and deletion updates over authenticated Socket.IO.
- Profile photos and task attachments use Cloudinary when configured and fall back to private, authenticated local storage otherwise. Local files are saved under the ignored `backend/uploads/` directory; task files are removed when their task is deleted and replaced profile photos are cleaned up. JPG, PNG, WEBP, and PDF files up to 5 MB are accepted. Configure Cloudinary for durable cloud storage in production.
- Admins can request a Gemini-generated task title and description through the authenticated `/api/ai/task-draft` endpoint. When Gemini is not configured, the endpoint clearly identifies and returns a simple local draft instead. Review generated content before creating a task.
- Every signed-in Admin and User can open the dashboard assistant. It uses Gemini when configured, otherwise it provides clearly labeled local guidance based on only that user's authorized tasks.
- Admin announcements are saved in MongoDB, loaded for users when they return, and broadcast live to authenticated Socket.IO connections.
- Cloudinary and Gemini secrets are read only by the backend. Do not add them to frontend environment variables.

## Tests

Run the backend unit tests with `npm test`.
