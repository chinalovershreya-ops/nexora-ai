# NEXORA.AI

NEXORA.AI is an AI chat assistant with OpenAI responses, Supabase email/password accounts, and private cloud-saved chat history.

**CEO & Founder: Ms. Shreya Kumar**

## Setup

This project uses Vercel serverless functions, Supabase Auth/Postgres, and the OpenAI API. No API secrets belong in browser code or GitHub.

1. Create a Supabase project. In its SQL Editor, run [`supabase/schema.sql`](supabase/schema.sql).
2. In Supabase Authentication settings, enable email/password sign-in and set the site's deployed URL as an allowed redirect URL. Decide whether to require email confirmation.
3. Create an OpenAI API key and configure billing/usage limits for the account.
4. Import this repository into Vercel and add these environment variables to the project:
   - `SUPABASE_URL`: the Supabase project's API URL.
   - `SUPABASE_ANON_KEY`: the Supabase publishable/anon key. This is safe to expose to the browser; database access is restricted by row-level security.
   - `OPENAI_API_KEY`: the secret OpenAI API key. Keep this server-side only.
5. Deploy from Vercel. The app reads the public Supabase configuration through `/api/config`; `/api/chat` verifies the signed-in Supabase session before calling OpenAI.

For local development, install the Vercel CLI and run `vercel dev` after adding the variables to a local `.env` file. `.env` is ignored by Git. Do not commit keys. The example variable names are in [`.env.example`](.env.example).

## Public demo

GitHub Pages can publish the static interface for trying its local demo mode. The demo uses clearly labeled sample responses and saves demo chats only in the current browser. GitHub Pages does not run the protected `/api/chat` function, so real AI and accounts require the Vercel setup above.

## Development

- `npm test` runs the API handler tests with Node's built-in test runner.
- The database applies row-level security so authenticated users can only read and change their own chat threads. An atomic database function limits each account to 40 AI requests per UTC day.
- Email/password auth is handled by Supabase. Chat responses use `gpt-4o-mini` on the server, so the OpenAI key is never sent to the browser.
