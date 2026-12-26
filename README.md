# Commons FieldKit

**Capture. Describe. Contribute. Even offline.**

Commons FieldKit is an independent, offline-first workspace for preparing photographs and their metadata before contributing them to Wikimedia Commons. It helps contributors organize multiple images, write descriptions and categories, review licensing details, and publish files through Wikimedia's authenticated upload API.

FieldKit is designed to complement existing Wikimedia Commons tools and workflows, not replace them.

## What works today

- Import multiple photos into a local workspace.
- Keep original image files and editable metadata in browser IndexedDB.
- Prepare titles, descriptions, language, and Commons categories.
- Review required upload details, including author, date created, source, and license.
- Connect a Wikimedia account using OAuth 2.0 Authorization Code with PKCE.
- Upload one photo or run a sequential batch upload queue.
- See per-photo upload progress and actionable errors.
- Retry photos that need attention without re-uploading confirmed successes.
- Keep successful uploads in a separate Uploaded history with links to their Commons file pages.
- Continue preparing drafts while offline; an internet connection is required to authenticate and upload.

## Technology

- React 19, TypeScript, Vite
- Tailwind CSS
- IndexedDB via `idb`
- Wikimedia OAuth 2.0 (Authorization Code + PKCE)
- Wikimedia Commons MediaWiki Action API
- Vitest

## Run locally

Requirements: Node.js 22 or newer and npm.

```bash
git clone https://github.com/MJ-RWA/commons-fieldkit.git
cd commons-fieldkit
npm install
```

Create a local environment file:

**Windows PowerShell**
```powershell
Copy-Item .env.example .env
```

**macOS / Linux**
```bash
cp .env.example .env
```

Start the development server:

```bash
npm run dev
```

Vite prints the local address, normally `http://localhost:5173`.

## Wikimedia OAuth configuration

FieldKit uses Wikimedia Commons OAuth 2.0 with Authorization Code + PKCE. It is a public browser client; **do not add a client secret** to this frontend or commit access tokens.

Set these variables in `.env`:

```dotenv
VITE_WIKIMEDIA_CLIENT_ID=your_public_wikimedia_client_id
VITE_WIKIMEDIA_REDIRECT_URI=http://localhost:5173/oauth/callback
```

Register the exact redirect URI in the Wikimedia OAuth consumer configuration. The redirect URI in the app and Wikimedia registration must match. Restart the Vite dev server after changing environment variables.

The OAuth session is held in tab-scoped `sessionStorage`, separate from photo drafts in IndexedDB. Disconnecting removes the local session. Users can also revoke the grant through their Wikimedia account settings.

For a production deployment, register and configure the exact production callback URL and set the matching environment variables in the hosting provider. The localhost callback in `.env.example` is for local development only.

## Upload and licensing safeguards

FieldKit asks contributors to review required metadata and explicitly confirm before upload. The contributor is responsible for ensuring that each file is eligible for Wikimedia Commons and that the selected license is appropriate.

- Choose a license only when you have the rights to release the image under that license.
- Do not claim to be the author unless you created the work.
- Provide accurate author, date, and source information.
- Review titles, descriptions, and categories before publishing.
- FieldKit does not bypass Commons upload warnings or AbuseFilter checks.
- If Commons does not confirm a successful upload, check your Commons contributions before retrying to avoid duplicates.

Supported license choices currently include CC BY-SA 4.0, CC BY 4.0, and CC0. The presence of a license option does not establish that a particular image is eligible for that license.

## Offline behavior and data

Photo files and draft metadata are stored locally in the browser's IndexedDB. Drafts are not synced to a FieldKit server. Clearing browser site data or using a different browser/device can make those local drafts unavailable, so keep your original files backed up.

After the first successful online visit, the service worker caches the app shell and its built JavaScript/CSS assets. FieldKit can then reopen and serve the cached app while offline. Draft preparation and editing use IndexedDB and remain local to that browser. The online/offline indicator explains when Wikimedia sign-in and uploads are unavailable. Uploads run in the foreground, one at a time; keep FieldKit open while a batch is running. This version does not provide background upload guarantees or cross-device draft sync. Browser storage can be cleared by the user or the browser, so keep original files backed up.

OAuth session data is stored separately in tab-scoped `sessionStorage`. GPS metadata is not currently extracted or transmitted by FieldKit. Avoid adding sensitive location information to public descriptions unless it is appropriate and intentionally reviewed.

## Deploy on Vercel

Import this repository into Vercel and use the Vite defaults: build command `npm run build` and output directory `dist`. Add `VITE_WIKIMEDIA_CLIENT_ID` and `VITE_WIKIMEDIA_REDIRECT_URI` in the Vercel project environment variables. Register the exact production callback URL `https://your-domain.example/oauth/callback` in the Wikimedia OAuth consumer, then replace the example URL with your actual Vercel domain. Redeploy after changing environment variables. The included `vercel.json` routes application paths such as the OAuth callback to the Vite app.

## Validate changes

```bash
npm test
npm run build
```

The GitHub Actions validation workflow runs the test suite and production build for pushes to the upload workflow branch and pull requests targeting `main`.

## Project status

FieldKit is an independently developed community project in active development. It is **not affiliated with or endorsed by the Wikimedia Foundation**.

The current implementation supports local photo preparation, Wikimedia account connection, individual uploads, sequential batch uploads, and a local history of confirmed uploads. Deployment configuration, usability testing with Wikimedia contributors, and further accessibility and language improvements remain part of the work ahead.

## Contributing and feedback

Bug reports, usability feedback, and suggestions are welcome through the repository's GitHub Issues. Please do not include OAuth tokens, private images, or other sensitive personal information in public issues.
