import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { GAME_META, type RoomView } from '@party/shared';
import { Avatar, ConnBanner, ErrorBox, ErrorScreen, LangToggle, Loading, Scoreboard, usePlayerLookup } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { Stage } from '../games/Stage.tsx';
import { AvatarPicker, setMyAvatar } from '../components/AvatarPicker.tsx';
import { emit, useRoom } from '../lib/socket.ts';
import { keys, load, remove, type PlayerSession } from '../lib/storage.ts';

export function PlayPage() {
  const code = useParams().code!.toUpperCase();
  const nav = useNavigate();
  const session = load<PlayerSession | null>(keys.player(code), null);
  const attach = useCallback(() => emit('player:join', { code, token: session?.token }), [code, session?.token]);
  const { view, error, ended, conn } = useRoom(session ? code : undefined, attach);

  // A stale token (room restarted, or we were removed) means we have to join again.
  useEffect(() => {
    if (error === 'Enter a nickname') {
      remove(keys.player(code));
      nav(`/join/${code}`, { replace: true });
    }
  }, [error, code, nav]);

  useEffect(() => {
    if (ended) remove(keys.player(code));
    if (ended === 'left') nav('/', { replace: true });
  }, [ended, code, nav]);

  if (!session) return <Navigate to={`/join/${code}`} replace />;
  if (ended === 'kicked') return <ErrorScreen title={t('You were removed from the room')} message={t('Ask the host if that was a mistake.')} />;
  if (ended === 'closed') return <ErrorScreen title={t('The host closed the room')} message={t('Thanks for playing! 🎉')} />;
  if (error && error !== 'Enter a nickname')
    return (
      <ErrorScreen
        title={t('Can’t join this room')}
        message={error}
        action={
          <div className="stack" style={{ width: '100%' }}>
            <Link to="/" className="btn primary" onClick={() => remove(keys.player(code))}>
              {t('Back home')}
            </Link>
          </div>
        }
      />
    );
  if (!view)
    return (
      <>
        <ConnBanner conn={conn} />
        <Loading label={conn === 'offline' ? t('Trying to reach the server…') : t('Joining room…')} />
      </>
    );
  return <PlayerRoom view={view} code={code} conn={conn} />;
}

function PlayerRoom({ view, code, conn }: { view: RoomView; code: string; conn: ReturnType<typeof useRoom>['conn'] }) {
  const me = view.you.playerId!;
  const lookup = usePlayerLookup(view, view.game);
  const self = view.players.find((p) => p.id === me);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const game = view.game;
  const act = useCallback((action: Record<string, unknown>) => emit('player:act', { step: game?.step, action }), [game?.step]);

  return (
    <div className="page">
      <ConnBanner conn={conn} />
      <div className="topbar">
        <div className="row" style={{ minWidth: 0 }}>
          <Avatar p={self} />
          <div className="stack tight" style={{ gap: 0, minWidth: 0 }}>
            <b style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{self?.name}</b>
            <span className="muted small">
              {t('Room')} <span className="code-pill">{code}</span> · {t('{n} pts', { n: self?.score ?? 0 })}
            </span>
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
        <LangToggle />
        {confirmLeave ? (
          <div className="row">
            <button
              className="btn danger sm"
              onClick={async () => {
                const r = await emit('player:leave');
                if (!r.ok) setError(r.error);
              }}
            >
              {t('Leave')}
            </button>
            <button className="btn ghost sm" onClick={() => setConfirmLeave(false)}>
              {t('Stay')}
            </button>
          </div>
        ) : (
          <button className="btn ghost sm" onClick={() => setConfirmLeave(true)} aria-label={t('Leave room')}>
            🚪
          </button>
        )}
        </div>
      </div>
      <ErrorBox>{error}</ErrorBox>

      {view.paused && (
        <div className="overlay">
          <div className="stack" style={{ alignItems: 'center' }}>
            <div style={{ fontSize: 64 }}>⏸️</div>
            <h2>{t('Paused')}</h2>
            <p className="muted">{t('The host paused the game')}</p>
          </div>
        </div>
      )}

      {!game ? (
        <PlayerLobby view={view} me={me} lookup={lookup} />
      ) : self?.playing ? (
        <Stage view={game} room={view} me={me} act={act} lookup={lookup} />
      ) : (
        <div className="stack">
          <div className="notice">{t('👀 This game started before you joined. You’re watching, and you’ll be in the next one!')}</div>
          <Stage view={game} room={view} lookup={lookup} />
        </div>
      )}
    </div>
  );
}

function PlayerLobby({ view, me, lookup }: { view: RoomView; me: string; lookup: ReturnType<typeof usePlayerLookup> }) {
  const self = view.players.find((p) => p.id === me);
  const meta = GAME_META[view.selected];
  const [busy, setBusy] = useState(false);
  const totals = Object.fromEntries(view.players.map((p) => [p.id, p.score]));
  const anyScore = view.players.some((p) => p.score > 0);
  return (
    <div className="stack loose">
      {view.adult && <div className="notice center">{t('🔞 18+ mode is on: expect spicy and dark questions')}</div>}
      {view.drinking && <div className="notice center">{t('🍻 Drinking mode is on. Water counts, and nobody has to drink!')}</div>}
      <div className="center stack" style={{ alignItems: 'center' }}>
        {self && <AvatarPicker p={self} onChange={setMyAvatar} size="xl" />}
        {self && !self.avatar && <span className="muted small">{t('Tap to add a profile photo')}</span>}
        <h2>{t('You’re in! 🎉')}</h2>
        <p className="muted">{t('Waiting for the host to start the next game')}</p>
      </div>
      <div className="card glow stack" style={{ ['--accent' as string]: meta.color }}>
        <span className="kicker">{t('Up next')}</span>
        <h2>
          {meta.emoji} {t(meta.name)}
        </h2>
        <ul className="muted" style={{ margin: 0, paddingLeft: 20 }}>
          {meta.howTo.map((h) => (
            <li key={h}>{t(h)}</li>
          ))}
        </ul>
        {view.drinking && <div className="badge yellow" style={{ whiteSpace: 'normal' }}>🍻 {t(meta.drinkRule)}</div>}
      </div>
      <button
        className={`btn big block ${self?.ready ? 'secondary' : 'primary'}`}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await emit('player:ready', { ready: !self?.ready });
          setBusy(false);
        }}
        aria-pressed={!!self?.ready}
      >
        {self?.ready ? t('✅ Ready! (tap to undo)') : t('🙋 I’m ready')}
      </button>
      <div className="stack tight">
        <h3>
          {t('Players ({n}) · {r} ready', { n: view.players.length, r: view.players.filter((p) => p.ready).length })}
        </h3>
        <div className="player-list">
          {view.players.map((p) => (
            <div key={p.id} className={`player-tile ${p.ready ? 'done' : ''}`}>
              <Avatar p={p} size="sm" showStatus />
              <span className="name">
                {p.name}
                {p.id === me ? ` ${t('(you)')}` : ''}
              </span>
              {view.drinking && p.drinks > 0 && <span className="badge yellow" style={{ marginLeft: 'auto' }}>🍻 {p.drinks}</span>}
              {p.ready && <span style={{ marginLeft: view.drinking && p.drinks > 0 ? 0 : 'auto' }}>✅</span>}
            </div>
          ))}
        </div>
      </div>
      {anyScore && <Scoreboard points={totals} lookup={lookup} title={t('🏅 Room scoreboard')} />}
    </div>
  );
}
