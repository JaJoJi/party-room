import { useState } from 'react';
import type { RoomView } from '@party/shared';
import { Avatar, Empty } from '../components/ui.tsx';
import { emit } from '../lib/socket.ts';
import { t } from '../lib/i18n.ts';
import { AvatarPicker, setMyAvatar } from '../components/AvatarPicker.tsx';

export function PlayersCard({ view, onError }: { view: RoomView; onError: (e: string) => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const ready = view.players.filter((p) => p.ready).length;
  const online = view.players.filter((p) => p.connected).length;
  return (
    <div className="card stack">
      <div className="card-title" style={{ marginBottom: 0 }}>
        <h3>{t('Players')}</h3>
        <span className="row" style={{ gap: 6 }}>
          <span className="badge green">{t('{n} online', { n: online })}</span>
          <span className="badge yellow">{t('{n} ready', { n: ready })}</span>
        </span>
      </div>
      {view.players.length === 0 ? (
        <Empty emoji="📱">{t('Waiting for friends to scan the QR code…')}</Empty>
      ) : (
        <div className="stack tight">
          {view.players.map((p) => (
            <div key={p.id} className={`player-tile ${p.ready ? 'done' : ''}`}>
              {p.id === view.you.playerId ? (
                <AvatarPicker p={p} onChange={setMyAvatar} size="sm" compact />
              ) : (
                <Avatar p={p} size="sm" showStatus />
              )}
              <span className="name grow">
                {p.name}
                {p.id === view.you.playerId && <span className="muted"> {t('(you · host)')}</span>}
              </span>
              {!p.connected && <span className="badge red">{t('offline')}</span>}
              {p.ready && <span title={t('Ready')}>✅</span>}
              {p.score > 0 && <span className="badge">{p.score} pts</span>}
              {view.drinking && p.drinks > 0 && <span className="badge yellow" title={t('Drinks this session')}>🍻 {p.drinks}</span>}
              {p.id === view.you.playerId ? null : confirm === p.id ? (
                <span className="row" style={{ gap: 4 }}>
                  <button
                    className="btn danger sm"
                    onClick={async () => {
                      const r = await emit('host:kick', { playerId: p.id });
                      if (!r.ok) onError(r.error);
                      setConfirm(null);
                    }}
                  >
                    {t('Remove')}
                  </button>
                  <button className="btn ghost sm" onClick={() => setConfirm(null)}>
                    ✕
                  </button>
                </span>
              ) : (
                <button className="btn icon ghost sm" onClick={() => setConfirm(p.id)} aria-label={t('Remove {name}', { name: p.name })} title={t('Remove player')}>
                  🚫
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
