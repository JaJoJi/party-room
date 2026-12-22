import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { GAME_META, contentRequired, itemProblem, type GameId, type RoomView, type Setup } from '@party/shared';
import { ConnBanner, ErrorBox, ErrorScreen, LangToggle, Loading, Logo, Scoreboard, Sheet, Spinner, usePlayerLookup } from '../components/ui.tsx';
import { t, useLang } from '../lib/i18n.ts';
import { appPath } from '../lib/server.ts';
import { hostNextAction } from '../games/registry.tsx';
import { Stage } from '../games/Stage.tsx';
import { JoinCard } from '../host/JoinCard.tsx';
import { PlayersCard } from '../host/PlayersCard.tsx';
import { GamePicker, SetupPanel } from '../host/SetupPanel.tsx';
import { emit, useRoom } from '../lib/socket.ts';
import { keys, load, remove } from '../lib/storage.ts';

export function HostPage() {
  const code = useParams().code!.toUpperCase();
  const hostToken = load<string | null>(keys.host(code), null);
  const attach = useCallback(() => emit('host:attach', { code, hostToken }), [code, hostToken]);
  const { view, error, ended, conn } = useRoom(hostToken ? code : undefined, attach);

  if (!hostToken)
    return (
      <ErrorScreen
        title={t('You’re not the host on this device')}
        message={t('Only the browser that created the room can control it. You can still open the TV screen.')}
        action={
          <div className="stack">
            <Link className="btn secondary" to={`/screen/${code}`}>
              📺 {t('Open TV screen')}
            </Link>
            <Link className="btn ghost" to="/">
              {t('Home')}
            </Link>
          </div>
        }
      />
    );
  if (ended === 'closed') return <ErrorScreen title={t('Room closed')} message={t('Thanks for hosting! 🎉')} />;
  if (error) return <ErrorScreen title={t('Can’t open this room')} message={error} />;
  if (!view || !view.setups)
    return (
      <>
        <ConnBanner conn={conn} />
        <Loading label={t('Opening your room…')} />
      </>
    );
  return <HostRoom view={view as RoomView & { setups: Record<GameId, Setup> }} code={code} conn={conn} />;
}

function HostRoom({ view, code, conn }: { view: RoomView & { setups: Record<GameId, Setup> }; code: string; conn: ReturnType<typeof useRoom>['conn'] }) {
  const nav = useNavigate();
  const lookup = usePlayerLookup(view, view.game);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [showScreen, setShowScreen] = useState(false);
  const me = view.you.playerId;
  const act = useCallback((action: Record<string, unknown>) => emit('player:act', { step: view.game?.step, action }), [view.game?.step]);
  // Random prompts and player-written questions follow the host's language.
  const lang = useLang();
  useEffect(() => {
    if (view.lang !== lang) void emit('host:lang', { lang });
  }, [lang, view.lang]);

  // Local drafts of each game's setup; saved to the server (debounced) so a refresh doesn't lose them.
  const [drafts, setDrafts] = useState<Record<GameId, Setup>>(view.setups);
  const [saveState, setSaveState] = useState('');
  const pending = useRef<{ game: GameId; setup: Setup } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const p = pending.current;
    if (!p) return true;
    pending.current = null;
    setSaveState(t('Saving…'));
    const r = await emit('host:setup', { game: p.game, config: p.setup.config, content: p.setup.content });
    setSaveState(r.ok ? t('✓ Saved') : t('⚠ Not saved'));
    if (!r.ok) setError(r.error);
    return r.ok;
  }, []);

  const updateSetup = (game: GameId, setup: Setup) => {
    setDrafts((d) => ({ ...d, [game]: setup }));
    pending.current = { game, setup };
    setSaveState(t('Editing…'));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 500);
  };
  useEffect(() => () => void flush(), [flush]);

  const run = async (label: string, event: string, payload: unknown = {}) => {
    setBusy(label);
    setError(null);
    const r = await emit(event, payload);
    setBusy(null);
    if (!r.ok) setError(r.error);
    return r.ok;
  };

  const selected = view.selected;
  const draft = drafts[selected];
  const meta = GAME_META[selected];
  const online = view.players.filter((p) => p.connected).length;
  const validContent = draft.content.filter((c) => !itemProblem(selected, c)).length;
  const startProblem =
    online < meta.minPlayers
      ? t('Need {min}+ players online ({n} now)', { min: meta.minPlayers, n: online })
      : contentRequired(selected, draft.config) && validContent === 0
        ? t('Add a {noun}', { noun: t(meta.contentNoun) })
        : validContent < draft.content.length
          ? t('Fix the incomplete {noun}', { noun: t(meta.contentNoun) })
          : null;

  const game = view.game;
  const gameOver = game?.phase === 'final';

  return (
    <div className="page wide">
      <ConnBanner conn={conn} />
      <div className="topbar">
        <Logo />
        <div className="row wrap" style={{ justifyContent: 'flex-end' }}>
          <LangToggle />
          <span className="code-pill" aria-label={t('Room code')}>
            {code}
          </span>
          <a className="btn ghost sm" href={appPath(`/screen/${code}`)} target="_blank" rel="noreferrer">
            📺 {t('TV screen')}
          </a>
          <button className="btn ghost sm" onClick={() => setCloseOpen(true)}>
            {t('Close room')}
          </button>
        </div>
      </div>
      <ErrorBox>{error}</ErrorBox>

      {!game ? (
        <div className="host-layout">
          <div className="side stack">
            <JoinCard code={code} />
            <PlayersCard view={view} onError={setError} />
            {view.players.some((p) => p.score > 0) && (
              <div className="card">
                <Scoreboard points={Object.fromEntries(view.players.map((p) => [p.id, p.score]))} lookup={lookup} title={t('🏅 Room scoreboard')} />
              </div>
            )}
          </div>
          <div className="stack loose">
            <div className="stack">
              <h2>{t('Pick a game')}</h2>
              <GamePicker selected={selected} onSelect={(g) => run('select', 'host:select', { game: g })} />
            </div>
            <div className="mode-cards">
              <AdultCard on={view.adult} run={run} />
              <DrinkingCard on={view.drinking} rule={meta.drinkRule} run={run} />
            </div>
            <SetupPanel key={selected} game={selected} setup={draft} onChange={(s) => updateSetup(selected, s)} saveState={saveState} adult={view.adult} />
          </div>
        </div>
      ) : (
        <div className="host-layout">
          <div className="side stack">
            <HostControls view={view} busy={busy} run={run} />
            <JoinCard code={code} compact />
          </div>
          <div className="card" style={{ ['--accent' as string]: GAME_META[game.id].color }}>
            {view.paused && <div className="notice center" style={{ marginBottom: 14 }}>{t('⏸️ Paused: players can’t submit right now')}</div>}
            {(() => {
              const playing = !!me && view.players.some((p) => p.id === me && p.playing);
              const screenGame = view.screenGame ?? game;
              return (
                <div className="stack">
                  {playing && (
                    <div className="tabs" role="tablist" aria-label={t('View')}>
                      <button role="tab" aria-selected={!showScreen} className={!showScreen ? 'on' : ''} onClick={() => setShowScreen(false)}>
                        🎮 {t('My turn')}
                      </button>
                      <button role="tab" aria-selected={showScreen} className={showScreen ? 'on' : ''} onClick={() => setShowScreen(true)}>
                        📺 {t('Big screen')}
                      </button>
                    </div>
                  )}
                  {playing && !showScreen ? (
                    <Stage view={game} room={view} me={me!} act={act} lookup={lookup} />
                  ) : (
                    <Stage view={screenGame} room={view} lookup={lookup} />
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {!game && (
        <div className="sticky-bottom wide">
          <div className="inner">
            <button
              className="btn primary big grow"
              disabled={!!startProblem || busy === 'start'}
              onClick={async () => {
                if (!(await flush())) return;
                await run('start', 'host:start');
              }}
            >
              {busy === 'start' ? <Spinner small /> : `▶ ${t('Start {game}', { game: t(meta.name) })}`}
            </button>
          </div>
          {startProblem && (
            <p className="center small muted" style={{ marginTop: 6 }}>
              {startProblem}
            </p>
          )}
        </div>
      )}

      {game && (
        <div className="sticky-bottom wide host-mobile-bar">
          <div className="inner">
            {gameOver ? (
              <>
                <button className="btn primary grow" disabled={!!busy} onClick={() => run('restart', 'host:restart')}>
                  🔁 {t('Play again')}
                </button>
                <button className="btn secondary grow" disabled={!!busy} onClick={() => run('end', 'host:end')}>
                  🏠 {t('Back to lobby')}
                </button>
              </>
            ) : (
              <MainAdvance view={view} busy={busy} run={run} />
            )}
          </div>
        </div>
      )}

      <Sheet open={closeOpen} onClose={() => setCloseOpen(false)} title={t('Close this room?')}>
        <div className="stack">
          <p className="muted">{t('Everyone gets disconnected and the room code stops working. Scores are lost.')}</p>
          <button
            className="btn danger big block"
            onClick={async () => {
              if (await run('close', 'host:close')) {
                remove(keys.host(code));
                nav('/');
              }
            }}
          >
            {t('Close room')}
          </button>
          <button className="btn ghost block" onClick={() => setCloseOpen(false)}>
            {t('Keep playing')}
          </button>
        </div>
      </Sheet>
    </div>
  );
}

type Run = (label: string, event: string, payload?: unknown) => Promise<boolean>;

/** Room-wide 18+ switch: unlocks the spicy and dark random categories for the host and players' idea buttons. */
function AdultCard({ on, run }: { on: boolean; run: Run }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={`card flat ${on ? 'glow' : ''}`} style={{ ['--accent' as string]: 'var(--red)' }}>
      <label className="toggle" style={{ padding: 0, border: 0 }}>
        <span className="stack tight" style={{ gap: 2 }}>
          <b>
            🔞 {t('18+ mode')} {on && <span className="badge red">{t('ON')}</span>}
          </b>
          <span className="muted small">{t('Unlocks 🔥 Spicy 18+ and ☠️ Dark 18+ random prompts in every game. Everyone sees that it’s on.')}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label={t('18+ mode')}
          checked={on}
          onChange={(e) => (e.target.checked ? setConfirm(true) : run('adult', 'host:adult', { on: false }))}
        />
      </label>
      <Sheet open={confirm} onClose={() => setConfirm(false)} title={t('Turn on 18+ mode?')}>
        <div className="stack">
          <p>{t('Random prompts can include sexual innuendo, hookups, kinks and dark, morbid humor.')}</p>
          <p className="muted">{t('Only turn this on if everyone in the room is an adult and up for it. You can turn it off anytime.')}</p>
          <button
            className="btn danger big block"
            onClick={async () => {
              await run('adult', 'host:adult', { on: true });
              setConfirm(false);
            }}
          >
            {t('Everyone here is 18+, turn it on')}
          </button>
          <button className="btn ghost block" onClick={() => setConfirm(false)}>
            {t('Keep it family-friendly')}
          </button>
        </div>
      </Sheet>
    </div>
  );
}

/** Room-wide drinking rules: every reveal says who drinks. */
function DrinkingCard({ on, rule, run }: { on: boolean; rule: string; run: Run }) {
  return (
    <div className={`card flat ${on ? 'glow' : ''}`} style={{ ['--accent' as string]: 'var(--yellow)' }}>
      <label className="toggle" style={{ padding: 0, border: 0 }}>
        <span className="stack tight" style={{ gap: 2 }}>
          <b>
            🍻 {t('Drinking mode')} {on && <span className="badge yellow">{t('ON')}</span>}
          </b>
          <span className="muted small">
            {t('Each reveal tells people to drink.')} {on ? t('This game: {rule}', { rule: t(rule) }) : t('Water or soda counts too.')}
          </span>
        </span>
        <input type="checkbox" role="switch" aria-label={t('Drinking mode')} checked={on} onChange={(e) => run('drinking', 'host:drinking', { on: e.target.checked })} />
      </label>
    </div>
  );
}

function MainAdvance({ view, busy, run }: { view: RoomView; busy: string | null; run: Run }) {
  const game = view.game!;
  const next = hostNextAction(game);
  return (
    <>
      <button
        className={`btn ${view.paused ? 'secondary' : 'ghost'}`}
        disabled={!!busy}
        onClick={() => run('pause', 'host:pause', { paused: !view.paused })}
        aria-label={view.paused ? t('Resume') : t('Pause')}
      >
        {view.paused ? '▶' : '⏸'}
      </button>
      {next && (
        <button
          className={`btn grow ${next.waiting ? 'ghost' : 'primary'} big`}
          disabled={!!busy || view.paused}
          onClick={() => run('advance', 'host:advance', { step: game.step })}
        >
          {busy === 'advance' ? <Spinner small /> : t(next.label)}
        </button>
      )}
    </>
  );
}

function HostControls({ view, busy, run }: { view: RoomView; busy: string | null; run: Run }) {
  const game = view.game!;
  const meta = GAME_META[game.id];
  const [confirm, setConfirm] = useState<'restart' | 'end' | null>(null);
  return (
    <div className="card stack">
      <div className="card-title" style={{ marginBottom: 0 }}>
        <h3>
          {meta.emoji} {t(meta.name)}
        </h3>
        {game.phase !== 'final' && game.rounds > 1 && (
          <span className="badge">
            {game.round + 1}/{game.rounds}
          </span>
        )}
      </div>
      <p className="muted small">{t('The main button is at the bottom of the screen. Players see their own prompts and votes on their phones.')}</p>
      {confirm ? (
        <div className="stack tight">
          <b>{confirm === 'restart' ? t('Restart this game from the beginning?') : t('End this game and go back to the lobby?')}</b>
          <div className="row">
            <button
              className="btn danger grow"
              disabled={!!busy}
              onClick={async () => {
                await run(confirm, confirm === 'restart' ? 'host:restart' : 'host:end');
                setConfirm(null);
              }}
            >
              {t('Yes')}
            </button>
            <button className="btn ghost grow" onClick={() => setConfirm(null)}>
              {t('Cancel')}
            </button>
          </div>
        </div>
      ) : (
        <div className="row wrap">
          <button className="btn ghost sm grow" onClick={() => setConfirm('restart')} disabled={!!busy}>
            🔁 {t('Restart')}
          </button>
          <button className="btn ghost sm grow" onClick={() => setConfirm('end')} disabled={!!busy}>
            ⏹ {t('End game')}
          </button>
        </div>
      )}
    </div>
  );
}
