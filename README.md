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
npm run dev
```

Run a production build with `npm run build`.

## Current limitations

This is the first MVP foundation. Wikimedia OAuth and actual Commons uploads are not implemented yet. Files and metadata currently remain in the browser's local IndexedDB. Uploading will be a separate, explicit workflow with user review and Wikimedia's licensing and metadata requirements.

## Privacy

GPS metadata is not currently extracted or transmitted. Do not add location data to a public description unless it is appropriate and intentionally reviewed by the contributor.

## Project status

Early development. Independent community project; not affiliated with the Wikimedia Foundation.
