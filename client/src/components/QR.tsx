import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function QR({ value, size = 240 }: { value: string | null; size?: number }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    if (!value) return;
    QRCode.toDataURL(value, { margin: 1, width: 512, errorCorrectionLevel: 'M', color: { dark: '#0d0b1e', light: '#ffffff' } })
      .then(setSrc)
      .catch(() => setSrc(null));
  }, [value]);
  return (
    <div className="qr" style={{ maxWidth: size }}>
      {src ? <img src={src} alt={`QR code to join: ${value}`} /> : <span className="muted">…</span>}
    </div>
  );
}
