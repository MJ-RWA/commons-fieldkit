# Commons FieldKit

**Capture. Describe. Contribute. Even offline.**

Commons FieldKit is an independent, offline-first workspace for preparing photographs and their metadata before contributing them to Wikimedia Commons.

## Current foundation

- React + TypeScript + Vite
- Tailwind CSS v4
- Multi-image import and local previews
- IndexedDB draft persistence
- Editable descriptions, language and categories
- Responsive photo workspace
- Wikimedia OAuth 2.0 Authorization Code flow with PKCE (public client)
- Wikimedia account profile display and session-scoped connection state

## Getting started

```bash
npm install
Copy-Item .env.example .env
npm run dev
```

Run a production build with `npm run build`.

## Wikimedia OAuth setup

The app uses Wikimedia Commons OAuth 2.0 with Authorization Code + PKCE. The client application key is public; never add a client secret to this frontend.

1. Copy `.env.example` to `.env`.
2. Keep the registered client key in `VITE_WIKIMEDIA_CLIENT_ID`.
3. Set `VITE_WIKIMEDIA_REDIRECT_URI` to the exact callback URL registered with Wikimedia (local development defaults to `http://localhost:5173/oauth/callback`).
4. Restart the Vite dev server after changing environment variables.

OAuth tokens are kept in tab-scoped `sessionStorage`, separate from photo drafts in IndexedDB. Disconnecting clears the local session. Users can also revoke the grant from their Wikimedia account settings.

## Current limitations

The OAuth connection identifies the Wikimedia account and prepares authenticated API access. Actual Commons uploads are not implemented yet. Files and metadata remain in the browser's local IndexedDB. Uploading will be a separate, explicit workflow with user review and Wikimedia's licensing and metadata requirements. The registered localhost callback is for development; a production deployment needs its own exact callback URL approved in the Wikimedia consumer settings.

## Privacy

GPS metadata is not currently extracted or transmitted. Do not add location data to a public description unless it is appropriate and intentionally reviewed by the contributor.

## Project status

Early development. Independent community project; not affiliated with the Wikimedia Foundation.
