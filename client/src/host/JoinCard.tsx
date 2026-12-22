import { useState } from 'react';
import { QR } from '../components/QR.tsx';
import { useJoinUrl } from '../lib/joinUrl.ts';
import { t } from '../lib/i18n.ts';

export function JoinCard({ code, compact }: { code: string; compact?: boolean }) {
  const url = useJoinUrl(code);
  const [copied, setCopied] = useState(false);
  return (
    <div className="card stack center" style={{ alignItems: 'center' }}>
      <span className="kicker">{t('Scan to join')}</span>
      <QR value={url} size={compact ? 150 : 240} />
      <div className="room-code" aria-label={`${t('Room code')} ${code.split('').join(' ')}`}>
        {code}
      </div>
      {url && (
        <div className="stack tight" style={{ width: '100%' }}>
          <span className="muted small" style={{ wordBreak: 'break-all' }}>
            {url.replace(/^https?:\/\//, '')}
          </span>
          {!compact && (
            <button
              className="btn ghost sm"
              onClick={async () => {
                try {
                  if (navigator.share) await navigator.share({ title: t('Join my Party Room'), url });
                  else {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }
                } catch {
                  /* user cancelled share */
                }
              }}
            >
              {copied ? t('✓ Copied') : t('🔗 Share link')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
