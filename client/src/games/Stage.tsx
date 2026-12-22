import type { CollectData, GameView, RoomView } from '@party/shared';
import { Avatar, Name } from '../components/ui.tsx';
import { CollectForm, CollectScreen } from './Collect.tsx';
import { GAME_UI } from './registry.tsx';
import type { Act, Lookup } from './common.tsx';
import { t, tx } from '../lib/i18n.ts';

/** "🍻 Drink!" callout for the current reveal (drinking mode). */
export function DrinkCallout({ view, lookup, me }: { view: GameView; lookup: Lookup; me?: string }) {
  const d = view.drinks;
  if (!d) return null;
  const entries = Object.entries(d.who);
  const mine = me ? d.who[me] : 0;
  const sips = (n: number) => t(n === 1 ? '{n} sip' : '{n} sips', { n });
  if (mine)
    return (
      <div className="drink-card me" role="alert">
        <div className="drink-emoji">🍻</div>
        <div className="stack tight" style={{ gap: 2 }}>
          <b style={{ fontSize: 24 }}>{t('Drink {sips}!', { sips: sips(mine) })}</b>
          <span>{tx(d.reason)}</span>
        </div>
      </div>
    );
  return (
    <div className="drink-card">
      <div className="drink-emoji">🍻</div>
      <div className="stack tight" style={{ gap: 6, minWidth: 0 }}>
        <b>{t('{reason}: drink!', { reason: tx(d.reason) })}</b>
        <div className="row wrap" style={{ gap: 10 }}>
          {entries.map(([id, n]) => (
            <span key={id} className="row" style={{ gap: 6 }}>
              <Name p={lookup(id)} /> <span className="badge yellow">{sips(n)}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Renders the current game for a player (private view) or a screen (public view), including the shared collect phase. */
export function Stage({ view, room, lookup, me, act }: { view: GameView; room: RoomView; lookup: Lookup; me?: string; act?: Act }) {
  const ui = GAME_UI[view.id];
  if (view.phase === 'collect')
    return me && act ? (
      <CollectForm key={view.step} view={view as GameView<CollectData>} act={act} lookup={lookup} adult={room.adult} lang={room.lang} />
    ) : (
      <CollectScreen view={view} lookup={lookup} />
    );
  return (
    <div className="stack">
      <DrinkCallout view={view} lookup={lookup} me={me} />
      {me && act ? <ui.Player view={view} room={room} me={me} act={act} lookup={lookup} /> : <ui.Screen view={view} room={room} lookup={lookup} />}
    </div>
  );
}

export { Avatar };
