import { useRef, useState } from 'react';
import { uploadAvatarFile } from '../lib/image.ts';
import { Avatar, Spinner } from './ui.tsx';
import { t, tx } from '../lib/i18n.ts';

/** Tap your avatar to take or pick a profile photo for this session. */
export function AvatarPicker({
  p,
  onChange,
  size = 'lg',
  compact,
}: {
  p: { emoji: string; color: string; connected: boolean; avatar?: string };
  onChange: (url: string | null) => Promise<string | null | void> | void;
  size?: 'sm' | 'lg' | 'xl';
  /** Hide the "Remove photo" button (small spots like list rows). */
  compact?: boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="stack tight" style={{ alignItems: 'center' }}>
      <button type="button" className="avatar-pick" onClick={() => ref.current?.click()} aria-label={p.avatar ? t('Change profile photo') : t('Add profile photo')}>
        <Avatar p={{ ...p, connected: true }} size={size} />
        <span className="cam">{busy ? <Spinner small /> : '📷'}</span>
      </button>
      {p.avatar && !compact && (
        <button type="button" className="btn ghost sm" onClick={() => onChange(null)}>
          {t('Remove photo')}
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          setError(null);
          const r = await uploadAvatarFile(f);
          if (!r.ok) setError(r.error);
          else {
            const err = await onChange(r.url);
            if (err) setError(err);
          }
          setBusy(false);
        }}
      />
      {error && <span className="small" style={{ color: '#ffb4b4' }}>{tx(error)}</span>}
    </div>
  );
}

/** Saves a profile photo for the current room session. Returns an error message, if any. */
export async function setMyAvatar(url: string | null): Promise<string | null> {
  const { emit } = await import('../lib/socket.ts');
  const r = await emit('player:avatar', { url });
  return r.ok ? null : r.error;
}

/** Optional photo before joining (join/create forms). */
export function PhotoField({ value, onChange }: { value: string | null; onChange: (url: string | null) => void }) {
  return (
    <div className="row" style={{ gap: 14 }}>
      <AvatarPicker p={{ emoji: '🙂', color: '#7c5cff', connected: true, avatar: value ?? undefined }} onChange={onChange} size="lg" compact />
      <div className="stack tight" style={{ gap: 2 }}>
        <b>
          {t('Profile photo')} {value ? '✅' : <span className="muted">{t('(optional)')}</span>}
        </b>
        <span className="muted small">{value ? t('Tap to change it.') : t('Tap to add a selfie. Only used in this room.')}</span>
        {value && (
          <button type="button" className="btn ghost sm" style={{ alignSelf: 'start' }} onClick={() => onChange(null)}>
            {t('Remove')}
          </button>
        )}
      </div>
    </div>
  );
}
