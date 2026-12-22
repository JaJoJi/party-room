import { useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { GAME_META, type RoomView } from '@party/shared';
import { QR } from '../components/QR.tsx';
import { Avatar, ConnBanner, Empty, ErrorScreen, LangToggle, Loading, Scoreboard, usePlayerLookup } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { Stage } from '../games/Stage.tsx';
import { useJoinUrl } from '../lib/joinUrl.ts';
import { emit, useRoom } from '../lib/socket.ts';

/** Read-only big screen for a TV: public info only, never private roles or answers. */
export function ScreenPage() {
  const code = useParams().code!.toUpperCase();
  const attach = useCallback(() => emit('screen:attach', { code }), [code]);
  const { view, error, ended, conn } = useRoom(code, attach);
  if (ended === 'closed') return <ErrorScreen title={t('Room closed')} message={t('Thanks for playing! 🎉')} />;
  if (error) return <ErrorScreen title={t('Can’t show this room')} message={error} />;
  if (!view)
    return (
      <>
        <ConnBanner conn={conn} />
        <Loading label={t('Connecting the big screen…')} />
      </>
    );
  return (
    <>
      <ConnBanner conn={conn} />
      <ScreenRoom view={view} code={code} />
    </>
  );
}

function ScreenRoom({ view, code }: { view: RoomView; code: string }) {
  const lookup = usePlayerLookup(view, view.game);
  const url = useJoinUrl(code);
  const game = view.game;
  if (game) {
    return (
      <div className="screen" style={{ ['--accent' as string]: GAME_META[game.id].color }}>
        <div className="row between">
          <span className="kicker">
            🎉 Party Room · <span className="code-pill">{code}</span>
          </span>
          <span className="row" style={{ gap: 12 }}>
            {url && <span className="muted small">{t('Join:')} {url.replace(/^https?:\/\//, '')}</span>}
            <LangToggle />
          </span>
        </div>
        <Stage view={game} room={view} lookup={lookup} />
        {view.paused && (
          <div className="overlay">
            <div className="stack" style={{ alignItems: 'center' }}>
              <div style={{ fontSize: 96 }}>⏸️</div>
              <h1>{t('Paused')}</h1>
            </div>
          </div>
        )}
      </div>
    );
  }
  const meta = GAME_META[view.selected];
  const anyScore = view.players.some((p) => p.score > 0);
  return (
    <div className="screen">
      <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 8 }}>
        <LangToggle />
      </div>
      <div className="screen-grid" style={{ alignItems: 'start' }}>
        <div className="stack loose">
          <div>
            <span className="kicker">
              {t('Up next')} {view.adult && <span className="badge red">🔞 {t('18+ mode')}</span>}{' '}
              {view.drinking && <span className="badge yellow">🍻 {t('Drinking mode')}</span>}
            </span>
            <h1 style={{ fontSize: 'clamp(40px, 6vw, 88px)' }}>
              {meta.emoji} {t(meta.name)}
            </h1>
            <p className="muted" style={{ fontSize: 22 }}>
              {t(meta.tagline)}
            </p>
            {view.drinking && <p style={{ fontSize: 22 }}>🍻 {t(meta.drinkRule)}</p>}
          </div>
          <div className="stack">
            <h2>
              {t('Players ({n}) · {r} ready', { n: view.players.length, r: view.players.filter((p) => p.ready).length })}
            </h2>
            {view.players.length === 0 ? (
              <Empty emoji="📱">{t('Scan the QR code to join!')}</Empty>
            ) : (
              <div className="player-list" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))' }}>
                {view.players.map((p) => (
                  <div key={p.id} className={`player-tile ${p.ready ? 'done' : ''}`} style={{ padding: 12 }}>
                    <Avatar p={p} showStatus />
                    <span className="name" style={{ fontSize: 22 }}>
                      {p.name}
                    </span>
                    {p.ready && <span style={{ marginLeft: 'auto' }}>✅</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
          {anyScore && <Scoreboard points={Object.fromEntries(view.players.map((p) => [p.id, p.score]))} lookup={lookup} title={t('🏅 Scoreboard')} />}
        </div>
        <div className="card stack center" style={{ alignItems: 'center' }}>
          <span className="kicker">{t('Scan to join')}</span>
          <QR value={url} size={360} />
          <div className="room-code" style={{ fontSize: 'clamp(48px, 7vw, 96px)' }}>
            {code}
          </div>
          {url && <span className="muted">{url.replace(/^https?:\/\//, '')}</span>}
        </div>
      </div>
    </div>
  );
}
