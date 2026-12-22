import { useEffect, useState } from 'react';
import { PhotoField } from '../components/AvatarPicker.tsx';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { LIMITS } from '@party/shared';
import { ErrorBox, LangToggle, Logo, Spinner } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { api } from '../lib/server.ts';
import { emit } from '../lib/socket.ts';
import { keys, load, save, type PlayerSession } from '../lib/storage.ts';

export function JoinPage() {
  const params = useParams();
  const nav = useNavigate();
  const [code, setCode] = useState((params.code ?? '').toUpperCase().slice(0, 4));
  const [name, setName] = useState(load<string>(keys.lastName, ''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomOk, setRoomOk] = useState<boolean | null>(null);
  const [avatar, setAvatar] = useState<string | null>(null);
  const existing = params.code ? load<PlayerSession | null>(keys.player(params.code), null) : null;

  // Check the code early so people don't type a name for a room that doesn't exist.
  useEffect(() => {
    if (code.length !== 4) return setRoomOk(null);
    let alive = true;
    fetch(api(`/api/rooms/${code}`))
      .then((r) => alive && setRoomOk(r.ok))
      .catch(() => alive && setRoomOk(null));
    return () => {
      alive = false;
    };
  }, [code]);

  if (existing) return <Navigate to={`/play/${params.code!.toUpperCase()}`} replace />;

  async function join(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (code.length !== 4) return setError(t('Enter the 4-letter room code'));
    if (!n) return setError(t('Pick a nickname'));
    setBusy(true);
    setError(null);
    const r = await emit<{ playerId: string; token: string; name: string }>('player:join', { code, name: n, avatar });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    save(keys.player(code), { token: r.token, playerId: r.playerId, name: r.name } satisfies PlayerSession);
    save(keys.lastName, n);
    save(keys.lastRoom, { code, role: 'player' });
    nav(`/play/${code}`, { replace: true });
  }

  return (
    <div className="page">
      <div className="topbar">
        <Logo />
        <LangToggle />
      </div>
      <form className="card stack loose" onSubmit={join} style={{ marginTop: 12 }}>
        <div className="center stack tight">
          <div style={{ fontSize: 48 }}>👋</div>
          <h2>{t('Join the party')}</h2>
        </div>
        <label className="field">
          <span>{t('Room code')}</span>
          <input
            className="input code"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase())}
            placeholder="CODE"
            autoComplete="off"
            autoCapitalize="characters"
          />
          {roomOk === false && <span className="small" style={{ color: '#ffb4b4' }}>{t('No room with that code. Check the screen again.')}</span>}
          {roomOk === true && <span className="small" style={{ color: '#b6f5c9' }}>{t('✓ Room found')}</span>}
        </label>
        <label className="field">
          <span>{t('Your nickname')}</span>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.name}
            placeholder={t('e.g. Sam')}
            autoComplete="nickname"
            autoFocus={!!params.code}
            enterKeyHint="go"
          />
        </label>
        <PhotoField value={avatar} onChange={setAvatar} />
        <ErrorBox>{error}</ErrorBox>
        <button className="btn primary big block" disabled={busy || roomOk === false}>
          {busy ? <Spinner small /> : t('Let’s go 🎉')}
        </button>
      </form>
    </div>
  );
}
