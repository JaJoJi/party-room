import { useState } from 'react';
import { PhotoField } from '../components/AvatarPicker.tsx';
import { Link, useNavigate } from 'react-router-dom';
import { GAME_IDS, GAME_META, LIMITS } from '@party/shared';
import { ErrorBox, LangToggle, Logo, Spinner } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { SPLIT_DEPLOY } from '../lib/server.ts';

/** Static hosting (GitHub Pages) without a game server address configured. */
const NO_SERVER = !SPLIT_DEPLOY && window.location.hostname.endsWith('github.io');
import { emit } from '../lib/socket.ts';
import { keys, load, save, type PlayerSession } from '../lib/storage.ts';

export function HomePage() {
  const nav = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [hostName, setHostName] = useState(load<string>(keys.lastName, ''));
  const [avatar, setAvatar] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const last = load<{ code: string; role: 'host' | 'player' } | null>(keys.lastRoom, null);
  const lastValid =
    last && (last.role === 'host' ? load<string | null>(keys.host(last.code), null) : load<PlayerSession | null>(keys.player(last.code), null));

  async function create() {
    if (!hostName.trim()) return setError(t('Enter your nickname. The host plays too!'));
    setBusy(true);
    setError(null);
    const r = await emit<{ code: string; hostToken: string; token: string; playerId: string; name: string }>('room:create', { name: hostName.trim(), avatar });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    save(keys.host(r.code), r.hostToken);
    save(keys.player(r.code), { token: r.token, playerId: r.playerId, name: r.name } satisfies PlayerSession);
    save(keys.lastName, r.name);
    save(keys.lastRoom, { code: r.code, role: 'host' });
    nav(`/host/${r.code}`);
  }

  return (
    <div className="page">
      <div className="topbar">
        <Logo />
        <div className="row" style={{ gap: 8 }}>
          <LangToggle />
          <Link to="/collections" className="btn ghost sm">
            📚 {t('Collections')}
          </Link>
        </div>
      </div>

      {NO_SERVER && (
        <div className="notice">{t('⚠️ This site has no game server connected yet. The owner needs to set SERVER_URL (see the README).')}</div>
      )}
      <div className="hero stack">
        <div className="emoji-row" aria-hidden>
          🏆🕵️👉🎨
        </div>
        <h1>
          {t('Party games for')} <span>{t('the people in the room')}</span>
        </h1>
        <p className="muted">{t('Everyone plays on their own phone. Put the scores on the TV. No accounts, no app.')}</p>
      </div>

      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          const c = code.trim().toUpperCase();
          if (c.length === 4) nav(`/join/${c}`);
          else setError(t('Room codes have 4 letters'));
        }}
      >
        <h3>{t('Join a room')}</h3>
        <input
          className="input code"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^a-z]/gi, '').slice(0, 4).toUpperCase())}
          placeholder="CODE"
          aria-label={t('Room code')}
          autoCapitalize="characters"
          autoComplete="off"
          inputMode="text"
        />
        <button className="btn primary big block" disabled={code.length !== 4}>
          {t('Join')}
        </button>
        <p className="muted small center">{t('Or scan the QR code on the host’s screen')}</p>
      </form>

      <form
        className="card stack"
        onSubmit={(e) => {
          e.preventDefault();
          create();
        }}
      >
        <h3>{t('Hosting tonight?')}</h3>
        <p className="muted">{t('Create a room on a laptop, TV browser or your phone. You play too, and friends scan the QR code to join.')}</p>
        <label className="field">
          <span>{t('Your nickname')}</span>
          <input className="input" value={hostName} onChange={(e) => setHostName(e.target.value)} maxLength={LIMITS.name} placeholder={t('e.g. Alex')} autoComplete="nickname" />
        </label>
        <PhotoField value={avatar} onChange={setAvatar} />
        <button className="btn secondary big block" disabled={busy || !hostName.trim()}>
          {busy ? <Spinner small /> : '✨'} {t('Create a room')}
        </button>
      </form>

      <ErrorBox>{error}</ErrorBox>

      {last && lastValid && (
        <Link className="btn ghost block" to={last.role === 'host' ? `/host/${last.code}` : `/play/${last.code}`}>
          ↩️ {t(last.role === 'host' ? 'Back to room {code} (host)' : 'Back to room {code} (player)', { code: last.code })}
        </Link>
      )}

      <div className="stack">
        <h3>{t('The games')}</h3>
        <div className="game-grid">
          {GAME_IDS.map((id) => {
            const m = GAME_META[id];
            return (
              <div key={id} className="game-card" style={{ ['--accent' as string]: m.color, cursor: 'default' }}>
                <span className="e">{m.emoji}</span>
                <span className="t">{t(m.name)}</span>
                <span className="d">{t(m.tagline)}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
