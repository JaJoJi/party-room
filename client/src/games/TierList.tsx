import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { DEFAULT_TIERS, LIMITS, type GameView, type TierListData } from '@party/shared';
import { Avatar, Confetti, StatusStrip, Toggle, TopicCard } from '../components/ui.tsx';
import { t as tr } from '../lib/i18n.ts';
import { Err, GamePoints, RoundKicker, Waiting, useSubmit, type ConfigProps, type Lookup, type PlayerProps, type ScreenProps } from './common.tsx';

export const TIER_COLORS = ['#ff5c7a', '#ff9f43', '#ffd166', '#9be15d', '#4dd4ff', '#a78bfa', '#f472b6', '#94a3b8'];
const tierColor = (i: number) => TIER_COLORS[i % TIER_COLORS.length];

type Placement = Record<string, number | undefined>;

function Chip({ id, lookup, selected, onTap }: { id: string; lookup: Lookup; selected: boolean; onTap: () => void }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id });
  const p = lookup(id);
  return (
    <button
      ref={setNodeRef}
      type="button"
      className={`tier-chip ${selected ? 'sel' : ''} ${isDragging ? 'dragging' : ''}`}
      {...listeners}
      {...attributes}
      onClick={(e) => {
        e.stopPropagation();
        onTap();
      }}
      aria-pressed={selected}
      aria-label={`${p.name}${selected ? ` ${tr('(selected, tap a tier)')}` : ''}`}
    >
      <Avatar p={p} size="sm" />
      <span>{p.name}</span>
    </button>
  );
}

function TierRow({ index, label, children, armed, onTap }: { index: number; label: string; children: React.ReactNode; armed: boolean; onTap: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: `tier-${index}` });
  return (
    <div ref={setNodeRef} className={`tier-row ${isOver ? 'over' : ''} ${armed ? 'target' : ''}`} onClick={onTap}>
      <div className={`tier-label ${label.length > 3 ? 'long' : ''}`} style={{ background: tierColor(index) }}>
        {label}
      </div>
      <div className="tier-items">{children}</div>
    </div>
  );
}

function Pool({ children, armed, onTap }: { children: React.ReactNode; armed: boolean; onTap: () => void }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'pool' });
  return (
    <div ref={setNodeRef} className={`pool ${isOver ? 'over' : ''}`} onClick={onTap} style={armed ? { borderColor: 'var(--yellow)' } : undefined}>
      {children}
    </div>
  );
}

function RankBoard({ d, lookup, send, busy, submitted }: { d: TierListData; lookup: Lookup; send: (a: Record<string, unknown>) => Promise<boolean>; busy: boolean; submitted: boolean }) {
  const [placement, setPlacement] = useState<Placement>(() => ({ ...(d.myPlacement ?? {}) }));
  const [sel, setSel] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 8 } }),
  );

  const place = (id: string, tier: number | undefined) => {
    setPlacement((p) => ({ ...p, [id]: tier }));
    setDirty(true);
    setSel(null);
  };
  const unplaced = d.targets.filter((id) => placement[id] === undefined);
  const complete = unplaced.length === 0;

  const onDragEnd = (e: DragEndEvent) => {
    setDragging(null);
    const over = e.over?.id;
    if (!over) return;
    const id = String(e.active.id);
    if (over === 'pool') place(id, undefined);
    else place(id, Number(String(over).slice(5)));
  };

  const chip = (id: string) => <Chip key={id} id={id} lookup={lookup} selected={sel === id} onTap={() => setSel((s) => (s === id ? null : id))} />;

  return (
    <DndContext sensors={sensors} onDragStart={(e) => setDragging(String(e.active.id))} onDragEnd={onDragEnd} onDragCancel={() => setDragging(null)}>
      <div className="stack">
        <p className="muted small center">{sel ? tr('Now tap a tier for {name}', { name: lookup(sel).name }) : tr('Drag friends into tiers, or tap a friend, then tap a tier')}</p>
        <div className="tier-board">
          {d.tiers.map((label, i) => (
            <TierRow key={i} index={i} label={label} armed={!!sel} onTap={() => sel && place(sel, i)}>
              {d.targets.filter((id) => placement[id] === i).map(chip)}
            </TierRow>
          ))}
        </div>
        <Pool armed={!!sel && placement[sel] !== undefined} onTap={() => sel && placement[sel] !== undefined && place(sel, undefined)}>
          {unplaced.length ? unplaced.map(chip) : <span className="muted small">{tr('Everyone is placed 🎉')}</span>}
        </Pool>
        <button
          className="btn primary big block"
          disabled={!complete || busy || (submitted && !dirty)}
          onClick={async () => {
            if (await send({ type: 'rank', placement })) setDirty(false);
          }}
        >
          {!complete
            ? tr('Place {n} more', { n: unplaced.length })
            : submitted
              ? dirty
                ? tr('Update my ranking')
                : tr('Locked in ✅')
              : tr('Lock in ranking')}
        </button>
      </div>
      <DragOverlay>
        {dragging ? (
          <span className="tier-chip overlay">
            <Avatar p={lookup(dragging)} size="sm" />
            <span>{lookup(dragging).name}</span>
          </span>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}

function Kicker({ view, lookup }: { view: GameView<TierListData>; lookup: Lookup }) {
  const by = view.data.topicBy;
  return (
    <>
      <RoundKicker view={view} />
      {by && <span style={{ textTransform: 'none', letterSpacing: 0 }}> · {tr('topic by {name}', { name: lookup(by).name })}</span>}
    </>
  );
}

export function TierListPlayer({ view, me, act, lookup }: PlayerProps<TierListData>) {
  const d = view.data;
  const { send, busy, error } = useSubmit(act);
  if (view.phase === 'final') return <TierFinal view={view} lookup={lookup} />;
  if (view.phase === 'reveal' && d.result) {
    const mine = d.result.rankers.find((r) => r.id === me);
    return (
      <div className="stack">
        <TopicCard topic={d.topic} kicker={<Kicker view={view} lookup={lookup} />} />
        <h3>{tr('The group says')}</h3>
        <GroupBoard d={d} lookup={lookup} />
        <Insights d={d} />
        {mine && (
          <>
            <h3>{tr('Your ranking')}</h3>
            <MiniBoard tiers={d.tiers} placement={mine.placement} lookup={lookup} />
          </>
        )}
      </div>
    );
  }
  return (
    <div className="stack">
      <TopicCard topic={d.topic} kicker={<Kicker view={view} lookup={lookup} />} />
      <RankBoard key={view.step} d={d} lookup={lookup} send={send} busy={busy} submitted={!!d.myPlacement} />
      <Err error={error} />
      {d.myPlacement && <Waiting view={view} lookup={lookup} />}
    </div>
  );
}

function GroupBoard({ d, lookup }: { d: TierListData; lookup: Lookup }) {
  const group = d.result?.group ?? [];
  return (
    <div className="tier-board">
      {d.tiers.map((label, i) => (
        <div key={i} className="tier-row" style={{ animation: `rise .4s ease ${i * 90}ms both` }}>
          <div className={`tier-label ${label.length > 3 ? 'long' : ''}`} style={{ background: tierColor(i) }}>
            {label}
          </div>
          <div className="tier-items">
            {group
              .filter((g) => g.tier === i)
              .map((g) => (
                <span key={g.id} className="tier-chip" style={{ cursor: 'default' }} title={tr('Average {n}', { n: g.avg.toFixed(2) })}>
                  <Avatar p={lookup(g.id)} size="sm" />
                  <span>{lookup(g.id).name}</span>
                </span>
              ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function MiniBoard({ tiers, placement, lookup }: { tiers: string[]; placement: Record<string, number>; lookup: Lookup }) {
  return (
    <div className="stack tight" style={{ gap: 4 }}>
      {tiers.map((label, i) => {
        const ids = Object.keys(placement).filter((id) => placement[id] === i);
        return (
          <div key={i} className="row" style={{ gap: 6, alignItems: 'stretch' }}>
            <span className="tier-label" style={{ background: tierColor(i), width: 34, fontSize: 14, borderRadius: 8, minHeight: 34 }}>
              {label.slice(0, 3)}
            </span>
            <span className="row wrap" style={{ gap: 4 }}>
              {ids.map((id) => (
                <span key={id} title={lookup(id).name}>
                  <Avatar p={lookup(id)} size="sm" />
                </span>
              ))}
            </span>
          </div>
        );
      })}
    </div>
  );
}

function Insights({ d }: { d: TierListData }) {
  const ins = d.result?.insights ?? [];
  if (!ins.length) return null;
  return (
    <div className="insights">
      {ins.map((x, i) => (
        <div key={i} className="insight" style={{ animationDelay: `${300 + i * 150}ms` }}>
          <div className="ti">
            {x.emoji} {tr(x.title)}
          </div>
          <div className="muted">{x.k ? tr(x.k, x.v) : x.text}</div>
        </div>
      ))}
    </div>
  );
}

export function TierListScreen({ view, lookup }: ScreenProps<TierListData>) {
  const d = view.data;
  if (view.phase === 'final') return <TierFinal view={view} lookup={lookup} />;
  if (view.phase === 'reveal' && d.result)
    return (
      <div className="stack loose">
        <TopicCard topic={d.topic} kicker={<Kicker view={view} lookup={lookup} />} />
        <div className="screen-grid">
          <div className="stack">
            <h2>{tr('🏆 Group tier list')}</h2>
            <GroupBoard d={d} lookup={lookup} />
          </div>
          <div className="stack">
            <Insights d={d} />
          </div>
        </div>
        {d.result.rankers.length > 0 && (
          <div className="stack">
            <h3>{tr('Everyone’s rankings')}</h3>
            <div className="insights">
              {d.result.rankers.map((r, i) => (
                <div key={i} className="card flat stack tight">
                  <b>{r.label.replace(/^Ranker (\d+)$/, (_, n) => tr('Ranker {n}', { n }))}</b>
                  <MiniBoard tiers={d.tiers} placement={r.placement} lookup={lookup} />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  return (
    <div className="stack loose">
      <TopicCard topic={d.topic} kicker={<Kicker view={view} lookup={lookup} />} />
      <p className="center muted">{tr('📱 Rank everyone on your phone')}</p>
      <div className="row wrap" style={{ justifyContent: 'center', gap: 8 }}>
        {d.tiers.map((t, i) => (
          <span key={i} className="tier-label" style={{ background: tierColor(i), width: 60, height: 60, borderRadius: 14 }}>
            {t}
          </span>
        ))}
      </div>
      <StatusStrip view={view} lookup={lookup} />
    </div>
  );
}

function TierFinal({ view, lookup }: { view: PlayerProps<TierListData>['view']; lookup: Lookup }) {
  const s = view.data.summary ?? [];
  const names = (ids: string[]) => ids.map((id) => lookup(id).name).join(' & ') || '—';
  return (
    <div className="stack loose">
      <Confetti emojis={['🏆', '🥇', '✨', '📊']} />
      <h2 className="center">{tr('🏁 Tier list recap')}</h2>
      <div className="stack tight">
        {s.map((r, i) => (
          <div key={i} className="card flat stack tight">
            <b>{r.topic}</b>
            <span>
              🥇 {tr('Top:')} <b>{names(r.top)}</b>
            </span>
            {r.bottom.length > 0 && (
              <span className="muted">
                🫠 {tr('Bottom:')} <b>{names(r.bottom)}</b>
              </span>
            )}
          </div>
        ))}
      </div>
      <GamePoints view={view} lookup={lookup} title={tr('🧠 Reads the room (matched the group)')} />
    </div>
  );
}

export function TierListConfig({ config, set }: ConfigProps) {
  const tiers = config.tiers ?? DEFAULT_TIERS;
  return (
    <div className="stack">
      <div className="stack tight">
        <b>{tr('Tier labels')}</b>
        <span className="muted small">{tr('Best first. 2 to 8 tiers.')}</span>
        <div className="stack tight">
          {tiers.map((t, i) => (
            <div key={i} className="row">
              <span className="tier-label" style={{ background: tierColor(i), width: 44, height: 44, borderRadius: 10, fontSize: 16 }}>
                {i + 1}
              </span>
              <input
                className="input"
                value={t}
                maxLength={LIMITS.tierLabel}
                aria-label={tr('Tier {n} label', { n: i + 1 })}
                onChange={(e) => set({ tiers: tiers.map((x, j) => (j === i ? e.target.value : x)) })}
              />
              <button className="btn icon ghost" disabled={tiers.length <= 2} onClick={() => set({ tiers: tiers.filter((_, j) => j !== i) })} aria-label={tr('Remove tier {n}', { n: i + 1 })}>
                ✕
              </button>
            </div>
          ))}
        </div>
        <div className="row wrap">
          <button className="btn ghost sm" disabled={tiers.length >= 8} onClick={() => set({ tiers: [...tiers, `T${tiers.length + 1}`] })}>
            + {tr('Add tier')}
          </button>
          <button className="btn ghost sm" onClick={() => set({ tiers: DEFAULT_TIERS })}>
            {tr('Reset to S–F')}
          </button>
          <button className="btn ghost sm" onClick={() => set({ tiers: ['GOAT', 'Great', 'Fine', 'Meh', 'Yikes'] })}>
            GOAT → Yikes
          </button>
          <button className="btn ghost sm" onClick={() => set({ tiers: ['เทพ', 'ดี', 'พอได้', 'เฉย ๆ', 'แย่'] })}>
            เทพ → แย่
          </button>
        </div>
      </div>
      <div>
        <Toggle label={tr('Rank yourself too')} checked={!!config.includeSelf} onChange={(includeSelf) => set({ includeSelf })} />
        <Toggle
          label={tr('Hide who ranked what')}
          hint={tr('Individual rankings show as Ranker 1, 2…')}
          checked={!!config.anonymous}
          onChange={(anonymous) => set({ anonymous })}
        />
        <Toggle label={tr('Shuffle topics')} checked={!!config.shuffle} onChange={(shuffle) => set({ shuffle })} />
      </div>
    </div>
  );
}

export const tierListNext = (phase: string, last: boolean) =>
  phase === 'rank' ? 'Reveal results' : phase === 'reveal' ? (last ? 'Final recap' : 'Next topic') : null;

