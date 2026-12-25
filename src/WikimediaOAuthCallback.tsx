import { useEffect, useRef, useState } from 'react';
import { finishWikimediaAuthorization } from './auth';

export default function WikimediaOAuthCallback() {
  const started = useRef(false);
  const [message, setMessage] = useState('Completing Wikimedia connection…');
  const [error, setError] = useState('');

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    finishWikimediaAuthorization(window.location.search)
      .then((username) => {
        window.history.replaceState({}, document.title, '/oauth/callback');
        setMessage(`Connected as ${username}. Returning to Commons FieldKit…`);
        window.setTimeout(() => window.location.replace('/'), 700);
      })
      .catch((cause: unknown) => {
        window.history.replaceState({}, document.title, '/oauth/callback');
        setError(cause instanceof Error ? cause.message : 'Wikimedia connection failed.');
        setMessage('We could not complete the Wikimedia connection.');
      });
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f7f8f5] px-5 text-[#20251f]">
      <section className="w-full max-w-md rounded-3xl border border-[#e7ebe3] bg-white p-8 text-center shadow-sm">
        <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#eaf1e9] text-[#416b50]">W</div>
        <h1 className="mt-5 text-xl font-semibold">Commons FieldKit</h1>
        <p className="mt-2 text-sm text-[#737d72]">{message}</p>
        {error && <div role="alert" className="mt-5 rounded-xl bg-[#fff2ef] p-3 text-left text-xs leading-5 text-[#9b493e]">{error}</div>}
        {error && <a href="/" className="mt-5 inline-flex rounded-full bg-[#244c3a] px-5 py-2.5 text-xs font-semibold text-white">Return to workspace</a>}
      </section>
    </main>
  );
}
