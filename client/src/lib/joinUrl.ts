import { useEffect, useState } from 'react';
import { SPLIT_DEPLOY, api, appPath } from './server.ts';

let cached: Promise<string> | null = null;

/**
 * The base URL phones should open. If the host is on localhost, swap in the machine's LAN address
 * so the QR code works for everyone on the same Wi-Fi. PUBLIC_URL on the server wins when set.
 */
function resolveBase(): Promise<string> {
  // Hosted web app (e.g. GitHub Pages): phones open the same site.
  if (SPLIT_DEPLOY) return Promise.resolve(window.location.origin + appPath(''));
  cached ??= fetch(api('/api/info'))
    .then((r) => r.json())
    .then((info: { publicUrl: string | null; lan: string[] }) => {
      if (info.publicUrl) return info.publicUrl;
      const { protocol, hostname, port } = window.location;
      const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]';
      const lan = info.lan.find((a) => a.startsWith('192.168.')) ?? info.lan.find((a) => a.startsWith('10.')) ?? info.lan[0];
      if (local && lan) return `${protocol}//${lan}${port ? `:${port}` : ''}`;
      return window.location.origin;
    })
    .catch(() => window.location.origin);
  return cached;
}

export function useJoinUrl(code: string | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!code) return;
    resolveBase().then((base) => setUrl(`${base}/join/${code}`));
  }, [code]);
  return url;
}
