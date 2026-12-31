import { useEffect, useState } from 'react';
import { Check, ExternalLink, LogOut } from 'lucide-react';
import {
  beginWikimediaAuthorization,
  disconnectWikimedia,
  getWikimediaSession,
  type WikimediaSession,
} from './auth';

export default function WikimediaAccount() {
  const [session, setSession] = useState<WikimediaSession | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSession(getWikimediaSession());
  }, []);

  async function connect() {
    setBusy(true);
    setError('');
    try {
      await beginWikimediaAuthorization();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start Wikimedia authorization.');
      setBusy(false);
    }
  }

  function disconnect() {
    disconnectWikimedia();
    setSession(null);
    setError('');
  }

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {session ? (
        <>
          <span className="inline-flex max-w-[112px] sm:max-w-[150px] items-center gap-1.5 truncate rounded-full border border-[#dce8dc] bg-[#f1f7ef] px-3 py-2 text-[11px] font-semibold text-[#416b50]" title={`Connected as ${session.username}`}>
            <Check size={13} /> <span className="truncate">{session.username}</span>
          </span>
          <button type="button" onClick={disconnect} className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#e8ebe4] px-2.5 py-2 text-[11px] font-semibold text-[#687367] transition hover:bg-[#f7f8f5] sm:px-3" title="Disconnect Wikimedia account" aria-label="Disconnect Wikimedia account">
            <LogOut size={13} /><span className="hidden sm:inline">Disconnect</span>
          </button>
        </>
      ) : (
        <button type="button" onClick={connect} disabled={busy} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#d8e3d7] bg-white px-3 py-2.5 text-[11px] font-semibold text-[#315b40] transition hover:border-[#9eb69f] hover:bg-[#f5f9f3] disabled:cursor-wait disabled:opacity-60">
          <ExternalLink size={13} /> {busy ? 'Connecting…' : <><span className="hidden sm:inline">Connect Wikimedia</span><span className="sm:hidden">Connect</span></>}
        </button>
      )}
      {error && <span role="alert" className="max-w-[220px] text-[10px] leading-4 text-[#a34e42]">{error}</span>}
    </div>
  );
}
