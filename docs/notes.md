# Local API keys

API keys must never be written into tracked files. Set them in `web/.env.local` (gitignored) or in the Vercel project environment:

- `GEMINI_API_KEY`
- `FIREBASE_API_KEY` — used by `web/scripts/generate-environment.mjs` to generate the gitignored `web/src/environments/environment.generated.ts` during `npm run build` / `npm start`.

Previously hardcoded keys were removed from this file and from the Firebase hardening plan. Rotate the old Google/Firebase keys in the provider consoles before relying on them again.
