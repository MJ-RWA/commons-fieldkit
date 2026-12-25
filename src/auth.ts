const WIKIMEDIA_REST = 'https://commons.wikimedia.org/w/rest.php';
const CLIENT_ID = import.meta.env.VITE_WIKIMEDIA_CLIENT_ID;
const REDIRECT_URI = import.meta.env.VITE_WIKIMEDIA_REDIRECT_URI || 'http://localhost:5173/oauth/callback';

const PENDING_STATE_KEY = 'fieldkit.oauth.state';
const PENDING_VERIFIER_KEY = 'fieldkit.oauth.verifier';
const SESSION_KEY = 'fieldkit.wikimedia.session';

export interface WikimediaSession {
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  username: string;
}

interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in?: number;
  token_type?: string;
}

interface ProfileResponse {
  username?: string;
}

function requireConfiguration() {
  if (!CLIENT_ID) {
    throw new Error('Wikimedia OAuth is not configured. Copy .env.example to .env and restart the dev server.');
  }
}

function randomUrlSafe(length = 64) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function createChallenge(verifier: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function beginWikimediaAuthorization() {
  requireConfiguration();
  const state = randomUrlSafe(32);
  const verifier = randomUrlSafe(64);
  const challenge = await createChallenge(verifier);

  sessionStorage.setItem(PENDING_STATE_KEY, state);
  sessionStorage.setItem(PENDING_VERIFIER_KEY, verifier);

  const url = new URL(`${WIKIMEDIA_REST}/oauth2/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();

  window.location.assign(url.toString());
}

async function requestToken(params: URLSearchParams): Promise<TokenResponse> {
  const response = await fetch(`${WIKIMEDIA_REST}/oauth2/access_token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Wikimedia token exchange failed (${response.status}). ${detail.slice(0, 240)}`);
  }

  return response.json() as Promise<TokenResponse>;
}

async function fetchUsername(accessToken: string) {
  const response = await fetch(`${WIKIMEDIA_REST}/oauth2/resource/profile`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error('Wikimedia authorization succeeded, but the account profile could not be loaded.');
  }

  const profile = await response.json() as ProfileResponse;
  if (!profile.username) throw new Error('Wikimedia did not return an account username.');
  return profile.username;
}

function saveSession(session: WikimediaSession) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function getWikimediaSession(): WikimediaSession | null {
  const raw = sessionStorage.getItem(SESSION_KEY);
  if (!raw) return null;

  try {
    const session = JSON.parse(raw) as WikimediaSession;
    if (!session.accessToken || !session.username || !Number.isFinite(session.expiresAt)) {
      sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return session;
  } catch {
    sessionStorage.removeItem(SESSION_KEY);
    return null;
  }
}

export async function finishWikimediaAuthorization(search: string) {
  requireConfiguration();
  const params = new URLSearchParams(search);
  const oauthError = params.get('error');
  if (oauthError) {
    sessionStorage.removeItem(PENDING_STATE_KEY);
    sessionStorage.removeItem(PENDING_VERIFIER_KEY);
    throw new Error(params.get('error_description') || 'Wikimedia authorization was cancelled or denied.');
  }

  const code = params.get('code');
  const returnedState = params.get('state');
  const expectedState = sessionStorage.getItem(PENDING_STATE_KEY);
  const verifier = sessionStorage.getItem(PENDING_VERIFIER_KEY);

  if (!code || !returnedState || !expectedState || returnedState !== expectedState || !verifier) {
    throw new Error('The Wikimedia authorization response could not be verified. Please try connecting again.');
  }

  sessionStorage.removeItem(PENDING_STATE_KEY);
  sessionStorage.removeItem(PENDING_VERIFIER_KEY);

  const token = await requestToken(new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    code_verifier: verifier,
    code_challenge_method: 'S256',
  }));

  if (!token.access_token) throw new Error('Wikimedia did not return an access token.');
  const username = await fetchUsername(token.access_token);
  const session: WikimediaSession = {
    accessToken: token.access_token,
    refreshToken: token.refresh_token,
    expiresAt: Date.now() + (token.expires_in ?? 3600) * 1000,
    username,
  };
  saveSession(session);
  return username;
}

export async function getValidWikimediaAccessToken() {
  const session = getWikimediaSession();
  if (!session) throw new Error('Connect your Wikimedia account before continuing.');

  if (session.expiresAt > Date.now() + 60_000) return session.accessToken;
  if (!session.refreshToken) {
    disconnectWikimedia();
    throw new Error('Your Wikimedia session has expired. Please connect again.');
  }

  const token = await requestToken(new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: session.refreshToken,
    client_id: CLIENT_ID,
  }));

  if (!token.access_token) throw new Error('Wikimedia could not refresh your session.');
  const updated: WikimediaSession = {
    accessToken: token.access_token,
    refreshToken: token.refresh_token ?? session.refreshToken,
    expiresAt: Date.now() + (token.expires_in ?? 3600) * 1000,
    username: session.username,
  };
  saveSession(updated);
  return updated.accessToken;
}

export function disconnectWikimedia() {
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(PENDING_STATE_KEY);
  sessionStorage.removeItem(PENDING_VERIFIER_KEY);
}
