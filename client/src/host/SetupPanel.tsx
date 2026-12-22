import { useState } from 'react';
import { GAME_IDS, GAME_META, newId, type GameConfig, type GameId, type Setup } from '@party/shared';
import { ContentEditor } from '../components/ContentEditor.tsx';
import { ErrorBox, Sheet, Toggle } from '../components/ui.tsx';
import { GAME_UI } from '../games/registry.tsx';
import { upsertCollection, useCollections } from '../lib/collections.ts';
import { roomGenerate } from '../lib/generate.ts';
import { t } from '../lib/i18n.ts';

const plural = (noun: string) => t(`${noun}s`);

export function GamePicker({ selected, onSelect }: { selected: GameId; onSelect: (g: GameId) => void }) {
  return (
    <div className="game-grid" role="radiogroup" aria-label={t('Choose a game')}>
      {GAME_IDS.map((id) => {
        const m = GAME_META[id];
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={selected === id}
            className={`game-card ${selected === id ? 'on' : ''}`}
            style={{ ['--accent' as string]: m.color }}
            onClick={() => onSelect(id)}
          >
            <span className="e">{m.emoji}</span>
            <span className="t">{t(m.name)}</span>
            <span className="d">{t(m.tagline)}</span>
          </button>
        );
      })}
    </div>
  );
}

function CollectionsSheet({ game, open, onClose, setup, onChange }: { game: GameId; open: boolean; onClose: () => void; setup: Setup; onChange: (s: Setup) => void }) {
  const { collections } = useCollections(game);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const noun = GAME_META[game].contentNoun;
  return (
    <Sheet open={open} onClose={onClose} title={`📚 ${t('Collections')}`}>
      <div className="stack loose">
        <form
          className="stack tight"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            if (!setup.content.length) return setError(t('Add some {nouns} first', { nouns: plural(noun) }));
            try {
              const packName = name || t('{game} pack', { game: t(GAME_META[game].name) });
              upsertCollection({ name: packName, game, items: setup.content });
              setMsg(t('Saved “{name}” on this device', { name: packName }));
              setName('');
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <b>{t('Save current {nouns} ({n})', { nouns: plural(noun), n: setup.content.length })}</b>
          <div className="row">
            <input className="input" placeholder={t('Collection name')} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
            <button className="btn secondary">{t('Save')}</button>
          </div>
          {msg && <span className="small" style={{ color: '#b6f5c9' }}>✓ {msg}</span>}
          <ErrorBox>{error}</ErrorBox>
        </form>
        <div className="stack tight">
          <b>{t('Load a saved collection')}</b>
          {collections.length === 0 ? (
            <p className="muted small">{t('No {game} collections on this device yet. Make them ahead of time on the Collections page.', { game: t(GAME_META[game].name) })}</p>
          ) : (
            collections.map((c) => (
              <div key={c.id} className="item-card" style={{ gap: 8 }}>
                <div className="row between">
                  <b>{c.name}</b>
                  <span className="muted small">
                    {c.items.length} {plural(noun)}
                  </span>
                </div>
                <div className="row">
                  <button
                    className="btn sm secondary grow"
                    onClick={() => {
                      onChange({ ...setup, content: c.items.map((i) => ({ ...i, id: newId() })) });
                      onClose();
                    }}
                  >
                    {t('Replace')}
                  </button>
                  <button
                    className="btn sm ghost grow"
                    onClick={() => {
                      onChange({ ...setup, content: [...setup.content, ...c.items.map((i) => ({ ...i, id: newId() }))].slice(0, 40) });
                      onClose();
                    }}
                  >
                    {t('Add to list')}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </Sheet>
  );
}

export function SetupPanel({ game, setup, onChange, saveState, adult }: { game: GameId; setup: Setup; onChange: (s: Setup) => void; saveState: string; adult: boolean }) {
  const meta = GAME_META[game];
  const [sheet, setSheet] = useState(false);
  const { Config } = GAME_UI[game];
  const setConfig = (patch: Partial<GameConfig>) => onChange({ ...setup, config: { ...setup.config, ...patch } });
  return (
    <div className="stack loose">
      <div className="card stack" style={{ ['--accent' as string]: meta.color }}>
        <div className="card-title" style={{ marginBottom: 0 }}>
          <h3>
            {meta.emoji} {t('{game}: settings', { game: t(meta.name) })}
          </h3>
        </div>
        <ul className="muted small" style={{ margin: 0, paddingLeft: 20 }}>
          {meta.howTo.map((h) => (
            <li key={h}>{t(h)}</li>
          ))}
        </ul>
        <Toggle
          label={t('Everyone adds a {noun}', { noun: t(meta.contentNoun) })}
          hint={t('After you press Start, each player writes one {noun} on their phone. Any {nouns} you add below are mixed in.', {
            noun: t(meta.contentNoun),
            nouns: plural(meta.contentNoun),
          })}
          checked={!!setup.config.playerTopics}
          onChange={(playerTopics) => setConfig({ playerTopics })}
        />
        <Config config={setup.config} set={setConfig} />
      </div>
      <div className="card stack" style={{ ['--accent' as string]: meta.color }}>
        <div className="card-title" style={{ marginBottom: 0 }}>
          <h3>
            {t(`${meta.contentNoun[0].toUpperCase() + meta.contentNoun.slice(1)}s`)}
          </h3>
          <div className="row">
            <span className="muted small" aria-live="polite">
              {saveState}
            </span>
            <button className="btn ghost sm" onClick={() => setSheet(true)}>
              📚 {t('Collections')}
            </button>
          </div>
        </div>
        <ContentEditor
          game={game}
          items={setup.content}
          config={setup.config}
          onChange={(content) => onChange({ ...setup, content })}
          generate={roomGenerate(game)}
          adult={adult}
        />
      </div>
      <CollectionsSheet game={game} open={sheet} onClose={() => setSheet(false)} setup={setup} onChange={onChange} />
    </div>
  );
}
