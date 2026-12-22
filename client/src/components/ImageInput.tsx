import { useRef, useState } from 'react';
import { uploadImageFile } from '../lib/image.ts';
import { Spinner } from './ui.tsx';
import { t, tx } from '../lib/i18n.ts';
import { asset } from '../lib/server.ts';

interface Pending {
  key: string;
  preview: string;
}

/**
 * Picks images from the device (camera or gallery), shows a preview straight away,
 * compresses + uploads them, and reports server URLs back. Tap an image to replace it.
 */
export function ImageInput({
  value,
  onChange,
  max = 4,
  label = 'Add image',
}: {
  value: string[];
  onChange: (urls: string[]) => void;
  max?: number;
  label?: string;
}) {
  const [pending, setPending] = useState<Pending[]>([]);
  const [error, setError] = useState<string | null>(null);
  const replaceIndex = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const latest = useRef(value);
  latest.current = value;

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const replacing = replaceIndex.current;
    replaceIndex.current = null;
    const room = replacing !== null ? 1 : max - latest.current.length;
    const list = Array.from(files).slice(0, Math.max(0, room));
    if (!list.length) return setError(t(max === 1 ? 'You can add up to {n} image' : 'You can add up to {n} images', { n: max }));
    await Promise.all(
      list.map(async (file) => {
        const key = Math.random().toString(36);
        const preview = URL.createObjectURL(file);
        setPending((p) => [...p, { key, preview }]);
        const res = await uploadImageFile(file);
        setPending((p) => p.filter((x) => x.key !== key));
        URL.revokeObjectURL(preview);
        if (!res.ok) return setError(res.error);
        const cur = latest.current;
        if (replacing !== null && replacing < cur.length) onChange(cur.map((u, i) => (i === replacing ? res.url : u)));
        else if (cur.length < max) onChange([...cur, res.url]);
      }),
    );
  }

  return (
    <div className="stack tight">
      <div className="thumbs">
        {value.map((url, i) => (
          <div className="thumb" key={url + i}>
            <img
              src={asset(url)}
              alt=""
              onClick={() => {
                replaceIndex.current = i;
                fileRef.current?.click();
              }}
              style={{ cursor: 'pointer' }}
              title={t('Tap to replace')}
            />
            <button type="button" className="x" aria-label={t('Remove image')} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        ))}
        {pending.map((p) => (
          <div className="thumb" key={p.key}>
            <img src={p.preview} alt="" />
            <div className="busy">
              <Spinner small />
            </div>
          </div>
        ))}
        {value.length + pending.length < max && (
          <button
            type="button"
            className="thumb add"
            onClick={() => {
              replaceIndex.current = null;
              fileRef.current?.click();
            }}
          >
            🖼️
            <br />
            {t(label)}
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple={max > 1}
        hidden
        onChange={(e) => {
          handle(e.target.files);
          e.target.value = '';
        }}
      />
      {error && <div className="error-box small">{tx(error)}</div>}
    </div>
  );
}
