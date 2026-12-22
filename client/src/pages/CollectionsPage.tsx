import { useRef, useState } from 'react';
import { GAME_IDS, GAME_META, type GameId } from '@party/shared';
import { ContentEditor } from '../components/ContentEditor.tsx';
import { Empty, ErrorBox, LangToggle, Logo, Sheet, Spinner } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import {
  deleteCollection,
  downloadBlob,
  exportCollections,
  importCollections,
  upsertCollection,
  useCollections,
  type Collection,
} from '../lib/collections.ts';
import { localGenerate } from '../lib/generate.ts';
import { keys, load, save as saveLocal } from '../lib/storage.ts';

export function CollectionsPage() {
  const { collections } = useCollections();
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const current = collections.find((c) => c.id === editing);

  async function doExport(list: Collection[], name: string) {
    setBusy('export');
    setError(null);
    try {
      downloadBlob(await exportCollections(list), name);
    } catch {
      setError(t('Export failed'));
    }
    setBusy(null);
  }

  if (current) return <EditCollection key={current.id} c={current} onBack={() => setEditing(null)} onExport={() => doExport([current], `${current.name}.party.json`)} />;

  return (
    <div className="page">
      <div className="topbar">
        <Logo />
        <LangToggle />
      </div>
      <div className="stack tight">
        <h1 style={{ fontSize: 34 }}>📚 {t('Collections')}</h1>
        <p className="muted">{t('Prepare question packs before the party. They’re saved in this browser, and you load them into a room with one tap.')}</p>
      </div>
      <div className="row wrap">
        <button className="btn primary grow" onClick={() => setCreating(true)}>
          + {t('New collection')}
        </button>
        <button className="btn ghost" onClick={() => fileRef.current?.click()} disabled={busy === 'import'}>
          {busy === 'import' ? <Spinner small /> : '⬆'} {t('Import')}
        </button>
        <button className="btn ghost" onClick={() => doExport(collections, 'party-room-collections.json')} disabled={!collections.length || busy === 'export'}>
          ⬇ {t('Export all')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setBusy('import');
            setError(null);
            setMsg(null);
            try {
              const n = await importCollections(f);
              setMsg(t(n === 1 ? 'Imported {n} collection' : 'Imported {n} collections', { n }));
            } catch (err) {
              setError((err as Error).message);
            }
            setBusy(null);
          }}
        />
      </div>
      <ErrorBox>{error}</ErrorBox>
      {msg && <div className="notice">✓ {msg}</div>}

      {collections.length === 0 ? (
        <Empty emoji="🗂️">{t('No collections yet. Make one now, so on party night you just tap Load.')}</Empty>
      ) : (
        GAME_IDS.filter((g) => collections.some((c) => c.game === g)).map((g) => (
          <div key={g} className="stack tight">
            <span className="kicker">
              {GAME_META[g].emoji} {t(GAME_META[g].name)}
            </span>
            {collections
              .filter((c) => c.game === g)
              .map((c) => (
                <button key={c.id} className="card flat row between" style={{ textAlign: 'left', cursor: 'pointer' }} onClick={() => setEditing(c.id)}>
                  <span className="stack tight" style={{ gap: 2 }}>
                    <b>{c.name}</b>
                    <span className="muted small">
                      {c.items.length} {t(`${GAME_META[g].contentNoun}s`)} · {t('edited')} {new Date(c.updatedAt).toLocaleDateString()}
                    </span>
                  </span>
                  <span aria-hidden>›</span>
                </button>
              ))}
          </div>
        ))
      )}

      <NewCollectionSheet
        open={creating}
        onClose={() => setCreating(false)}
        onCreate={(name, game) => {
          try {
            const c = upsertCollection({ name, game, items: [] });
            setCreating(false);
            setEditing(c.id);
          } catch (err) {
            setError((err as Error).message);
          }
        }}
      />
    </div>
  );
}

function NewCollectionSheet({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (name: string, game: GameId) => void }) {
  const [name, setName] = useState('');
  const [game, setGame] = useState<GameId>('mostlikely');
  return (
    <Sheet open={open} onClose={onClose} title={t('New collection')}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          onCreate(name || `${GAME_META[game].name} pack`, game);
          setName('');
        }}
      >
        <label className="field">
          <span>{t('Name')}</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Birthday chaos')} maxLength={60} autoFocus />
        </label>
        <span className="kicker">{t('For which game?')}</span>
        <div className="stack tight">
          {GAME_IDS.map((g) => (
            <button type="button" key={g} className={`chip ${game === g ? 'on' : ''}`} onClick={() => setGame(g)} style={{ justifyContent: 'flex-start' }}>
              {GAME_META[g].emoji} {t(GAME_META[g].name)}
            </button>
          ))}
        </div>
        <button className="btn primary big block">{t('Create')}</button>
      </form>
    </Sheet>
  );
}

function EditCollection({ c, onBack, onExport }: { c: Collection; onBack: () => void; onExport: () => void }) {
  const [name, setName] = useState(c.name);
  const [adult, setAdult] = useState(load<boolean>(keys.adult, false));
  const [confirmAdult, setConfirmAdult] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = (patch: Partial<Collection>) => {
    try {
      upsertCollection({ ...c, ...patch });
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };
  return (
    <div className="page">
      <div className="topbar">
        <button className="btn ghost sm" onClick={onBack}>
          ‹ {t('Collections')}
        </button>
        <span className="row" style={{ gap: 8 }}>
          <span className="muted small">{t('Saved on this device')}</span>
          <LangToggle />
        </span>
      </div>
      <span className="kicker">
        {GAME_META[c.game].emoji} {t(GAME_META[c.game].name)}
      </span>
      <input
        className="input"
        style={{ fontSize: 24, fontWeight: 900 }}
        value={name}
        maxLength={60}
        aria-label={t('Collection name')}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => save({ name })}
      />
      <ErrorBox>{error}</ErrorBox>
      <label className="toggle card flat" style={{ padding: '12px 16px' }}>
        <span className="stack tight" style={{ gap: 2 }}>
          <b>🔞 {t('Show 18+ categories')}</b>
          <span className="muted small">{t('Spicy and dark prompts for adult groups')}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={adult}
          onChange={(e) => {
            if (e.target.checked) setConfirmAdult(true);
            else {
              setAdult(false);
              saveLocal(keys.adult, false);
            }
          }}
        />
      </label>
      <Sheet open={confirmAdult} onClose={() => setConfirmAdult(false)} title={t('Show 18+ categories?')}>
        <div className="stack">
          <p>{t('Includes sexual innuendo, hookups, kinks and dark, morbid humor. For adult groups only.')}</p>
          <button
            className="btn danger big block"
            onClick={() => {
              setAdult(true);
              saveLocal(keys.adult, true);
              setConfirmAdult(false);
            }}
          >
            {t('I’m 18+, show them')}
          </button>
        </div>
      </Sheet>
      <div className="card">
        <ContentEditor game={c.game} items={c.items} onChange={(items) => save({ items })} generate={localGenerate(c.game, c.items)} adult={adult} />
      </div>
      <div className="row wrap">
        <button className="btn ghost grow" onClick={onExport}>
          ⬇ {t('Export')}
        </button>
        {confirmDelete ? (
          <>
            <button
              className="btn danger grow"
              onClick={() => {
                deleteCollection(c.id);
                onBack();
              }}
            >
              {t('Delete for good')}
            </button>
            <button className="btn ghost" onClick={() => setConfirmDelete(false)}>
              {t('Cancel')}
            </button>
          </>
        ) : (
          <button className="btn danger grow" onClick={() => setConfirmDelete(true)}>
            🗑 {t('Delete')}
          </button>
        )}
      </div>
    </div>
  );
}
