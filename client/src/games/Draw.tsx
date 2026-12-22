import { useEffect, useRef, useState } from 'react';
import { LIMITS, type DrawData, type DrawEntry } from '@party/shared';
import { Avatar, Countdown, StatusStrip } from '../components/ui.tsx';
import { t as tr } from '../lib/i18n.ts';
import { Err, LookUp, Waiting, useSubmit, type ConfigProps, type Lookup, type PlayerProps, type ScreenProps } from './common.tsx';

const SIZE = 480;
const COLORS = ['#111111', '#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899', '#8b5a2b', '#ffffff'];
const WIDTHS = [4, 10, 22];

interface Stroke {
  color: string;
  width: number;
  pts: [number, number][];
}

function paint(ctx: CanvasRenderingContext2D, strokes: Stroke[]) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.beginPath();
    s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]);
    ctx.stroke();
  }
}

/** Finger-friendly drawing pad. `exportRef` gives the parent a JPEG data URL of the current drawing. */
function DrawingPad({ exportRef, onChange }: { exportRef: React.MutableRefObject<(() => string) | null>; onChange: (hasInk: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const [color, setColor] = useState(COLORS[0]);
  const [width, setWidth] = useState(WIDTHS[1]);
  const [, force] = useState(0);

  const redraw = () => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx) paint(ctx, current.current ? [...strokes.current, current.current] : strokes.current);
  };
  useEffect(() => {
    redraw();
    exportRef.current = () => canvas.current!.toDataURL('image/jpeg', 0.7);
    return () => {
      exportRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pos = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE];
  };
  const commit = () => {
    if (current.current) strokes.current.push(current.current);
    current.current = null;
    onChange(strokes.current.length > 0);
    force((n) => n + 1);
  };

  return (
    <div className="stack tight">
      <div className="canvas-wrap">
        <canvas
          ref={canvas}
          width={SIZE}
          height={SIZE}
          aria-label={tr('Drawing canvas')}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            current.current = { color, width, pts: [pos(e)] };
            redraw();
          }}
          onPointerMove={(e) => {
            if (!current.current) return;
            current.current.pts.push(pos(e));
            redraw();
          }}
          onPointerUp={commit}
          onPointerCancel={commit}
        />
      </div>
      <div className="swatches">
        {COLORS.map((c) => (
          <button key={c} type="button" className={`swatch ${c === color ? 'on' : ''}`} style={{ background: c }} onClick={() => setColor(c)} aria-label={`${tr('Color')} ${c}`} />
        ))}
      </div>
      <div className="row wrap" style={{ justifyContent: 'center' }}>
        {WIDTHS.map((w) => (
          <button key={w} type="button" className={`chip ${w === width ? 'on' : ''}`} onClick={() => setWidth(w)} aria-label={`${tr('Brush')} ${w}`}>
            <span style={{ width: w, height: w, borderRadius: '50%', background: 'currentColor', display: 'inline-block', maxWidth: 22, maxHeight: 22 }} />
          </button>
        ))}
        <button
          type="button"
          className="chip"
          disabled={!strokes.current.length}
          onClick={() => {
            strokes.current.pop();
            redraw();
            onChange(strokes.current.length > 0);
            force((n) => n + 1);
          }}
        >
          ↩️ {tr('Undo')}
        </button>
        <button
          type="button"
          className="chip"
          disabled={!strokes.current.length}
          onClick={() => {
            strokes.current = [];
            redraw();
            onChange(false);
            force((n) => n + 1);
          }}
        >
          🗑 {tr('Clear')}
        </button>
      </div>
    </div>
  );
}

function Drawing({ src, className }: { src: string; className?: string }) {
  if (!src) return <div className={`drawing blank ${className ?? ''}`}>{tr('(no drawing)')}</div>;
  return <img className={`drawing ${className ?? ''}`} src={src} alt={tr('A player’s drawing')} />;
}

/** Submits automatically just before the timer runs out. */
function useAutoSubmit(deadline: number | null | undefined, done: boolean, submit: () => void) {
  const fn = useRef(submit);
  fn.current = submit;
  useEffect(() => {
    if (!deadline || done) return;
    const t = setTimeout(() => fn.current(), Math.max(0, deadline - Date.now() - 800));
    return () => clearTimeout(t);
  }, [deadline, done]);
}

function DrawTask({ view, act, lookup }: Pick<PlayerProps<DrawData>, 'view' | 'act' | 'lookup'>) {
  const task = view.data.task!;
  const { send, busy, error } = useSubmit(act);
  const exportRef = useRef<(() => string) | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [guess, setGuess] = useState('');

  const submit = (auto = false) => {
    if (task.kind === 'draw') {
      const url = exportRef.current?.();
      if (!url || (!hasInk && !auto)) return;
      if (url.length > LIMITS.drawingBytes) return;
      send({ type: 'submit', value: url });
    } else if (guess.trim()) send({ type: 'submit', value: guess });
  };
  useAutoSubmit(view.deadline, task.done, () => submit(true));

  if (task.done) return <Waiting view={view} lookup={lookup}>{tr('Sent! Waiting for the others')}</Waiting>;
  return (
    <div className="stack">
      <div className="row between">
        <span className="kicker">🎨 {tr('Step {i}/{n}', { i: view.round + 1, n: view.data.steps })}</span>
        <Countdown deadline={view.deadline} />
      </div>
      {task.kind === 'draw' ? (
        <>
          <div className="topic" style={{ ['--accent' as string]: 'var(--orange)', padding: '14px 16px' }}>
            <div className="kicker">{tr('Draw this')}</div>
            <div className="q" style={{ fontSize: 24 }}>
              {task.prompt}
            </div>
          </div>
          <DrawingPad exportRef={exportRef} onChange={setHasInk} />
          <button className="btn primary big block" disabled={!hasInk || busy} onClick={() => submit()}>
            {tr('Send drawing')}
          </button>
        </>
      ) : (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <span className="kicker">{tr('What is this?')}</span>
          <Drawing src={task.drawing ?? ''} />
          <input className="input" value={guess} maxLength={LIMITS.guess} onChange={(e) => setGuess(e.target.value)} placeholder={tr('Your best guess')} autoComplete="off" />
          <button className="btn primary big block" disabled={!guess.trim() || busy}>
            {tr('Send guess')}
          </button>
        </form>
      )}
      <Err error={error} />
    </div>
  );
}

function Chain({ r, lookup }: { r: NonNullable<DrawData['reveal']>; lookup: Lookup }) {
  return (
    <div className="stack">
      <span className="kicker">
        {tr('Chain {i}/{n} · started by {name}', { i: r.chain + 1, n: r.chains, name: lookup(r.owner).name })}
      </span>
      <div className="topic" style={{ ['--accent' as string]: 'var(--orange)' }}>
        <div className="kicker">{tr('The prompt')}</div>
        <div className="q">{r.prompt}</div>
      </div>
      <div className="insights" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
        {r.entries.map((e: DrawEntry, i) => (
          <div key={i} className="card flat stack tight" style={{ animation: 'pop .4s ease' }}>
            <span className="row" style={{ gap: 6 }}>
              <Avatar p={lookup(e.by)} size="sm" />
              <b>
                {tr(e.kind === 'drawing' ? '{name} drew' : '{name} guessed', { name: lookup(e.by).name })}
              </b>
            </span>
            {e.kind === 'drawing' ? <Drawing src={e.value} /> : <h3>“{e.value || tr('(no guess)')}”</h3>}
          </div>
        ))}
      </div>
      <p className="muted small center">
        {tr('{i}/{n} revealed', { i: r.entries.length, n: r.total })}
      </p>
    </div>
  );
}

export function DrawPlayer({ view, act, lookup }: PlayerProps<DrawData>) {
  const d = view.data;
  if (view.phase === 'play') return d.task ? <DrawTask key={view.step} view={view} act={act} lookup={lookup} /> : <LookUp text={tr('You’re watching this game')} />;
  if (view.phase === 'reveal' && d.reveal)
    return (
      <div className="stack">
        <Chain r={d.reveal} lookup={lookup} />
      </div>
    );
  return <LookUp text={tr('🎨 Gallery on the big screen')} />;
}

export function DrawScreen({ view, lookup }: ScreenProps<DrawData>) {
  const d = view.data;
  if (view.phase === 'play')
    return (
      <div className="stack loose center" style={{ alignItems: 'center' }}>
        <div style={{ fontSize: 80 }}>🎨</div>
        <h1>{view.round % 2 === 0 ? tr('Draw!') : tr('Guess the drawing!')}</h1>
        <div className="row" style={{ justifyContent: 'center' }}>
          <span className="kicker">
            {tr('Step {i}/{n}', { i: view.round + 1, n: d.steps })}
          </span>
          <Countdown deadline={view.deadline} />
        </div>
        <div style={{ width: '100%', maxWidth: 800, textAlign: 'left' }}>
          <StatusStrip view={view} lookup={lookup} />
        </div>
      </div>
    );
  if (view.phase === 'reveal' && d.reveal) return <Chain r={d.reveal} lookup={lookup} />;
  return (
    <div className="stack loose">
      <h2 className="center">{tr('🖼️ The gallery')}</h2>
      <div className="insights">
        {(d.gallery ?? []).map((g, i) => (
          <div key={i} className="card flat stack tight">
            <span className="kicker">{tr('{name}’s chain', { name: lookup(g.owner).name })}</span>
            <b>{tr('Started as: “{prompt}”', { prompt: g.prompt })}</b>
            {g.firstDrawing && <Drawing src={g.firstDrawing} />}
            {g.last && (
              <span>
                {tr('Ended as:')} {g.last.kind === 'guess' ? <b>“{g.last.value || tr('(no guess)')}”</b> : tr('a drawing')}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function DrawConfig({ config, set }: ConfigProps) {
  return (
    <div className="stack">
      <label className="field">
        <span>{tr('Seconds per step (0 = no timer)')}</span>
        <input className="input" type="number" inputMode="numeric" min={0} max={300} value={config.stepSeconds ?? 90} onChange={(e) => set({ stepSeconds: Number(e.target.value) })} />
      </label>
      <label className="field">
        <span>{tr('Max steps per chain (0 = everyone touches every chain)')}</span>
        <input className="input" type="number" inputMode="numeric" min={0} max={20} value={config.rounds ?? 0} onChange={(e) => set({ rounds: Number(e.target.value) })} />
      </label>
      <p className="muted small">{tr('Each player starts a chain. Players without a custom prompt get a random one.')}</p>
    </div>
  );
}

export const drawNext = (phase: string, last: boolean) => (phase === 'play' ? 'Next step' : phase === 'reveal' ? (last ? 'Next' : 'Show next') : null);
