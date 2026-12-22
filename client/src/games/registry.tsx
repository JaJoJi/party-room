import type { ComponentType } from 'react';
import type { GameId, GameView } from '@party/shared';
import type { ConfigProps, PlayerProps, ScreenProps } from './common.tsx';
import { t } from '../lib/i18n.ts';
import { TierListConfig, TierListPlayer, TierListScreen, tierListNext } from './TierList.tsx';
import { MostLikelyConfig, MostLikelyPlayer, MostLikelyScreen, mostLikelyNext } from './MostLikely.tsx';
import { LiarConfig, LiarPlayer, LiarScreen, liarNext } from './Liar.tsx';
import { WhoSaidConfig, WhoSaidPlayer, WhoSaidScreen, whoSaidNext } from './WhoSaid.tsx';
import { WyrConfig, WyrPlayer, WyrScreen, wyrNext } from './Wyr.tsx';
import { DrawConfig, DrawPlayer, DrawScreen, drawNext } from './Draw.tsx';

export interface GameUI {
  Player: ComponentType<PlayerProps<any>>;
  Screen: ComponentType<ScreenProps<any>>;
  Config: ComponentType<ConfigProps>;
  /** Label for the host's "advance" button in a phase, or null when there is nothing to advance. */
  next: (phase: string, last: boolean) => string | null;
}

export const GAME_UI: Record<GameId, GameUI> = {
  tierlist: { Player: TierListPlayer, Screen: TierListScreen, Config: TierListConfig, next: tierListNext },
  mostlikely: { Player: MostLikelyPlayer, Screen: MostLikelyScreen, Config: MostLikelyConfig, next: mostLikelyNext },
  liar: { Player: LiarPlayer, Screen: LiarScreen, Config: LiarConfig, next: liarNext },
  whosaid: { Player: WhoSaidPlayer, Screen: WhoSaidScreen, Config: WhoSaidConfig, next: whoSaidNext },
  wyr: { Player: WyrPlayer, Screen: WyrScreen, Config: WyrConfig, next: wyrNext },
  draw: { Player: DrawPlayer, Screen: DrawScreen, Config: DrawConfig, next: drawNext },
};

/** What the host's main button should do right now. */
export function hostNextAction(view: GameView): { label: string; waiting: boolean } | null {
  if (view.phase === 'final') return null;
  const label = view.phase === 'collect' ? 'Start the game' : GAME_UI[view.id].next(view.phase, view.round + 1 >= view.rounds);
  if (!label) return null;
  const missing = view.expected.filter((id) => !view.submitted.includes(id)).length;
  return missing > 0 ? { label: t('Skip waiting ({n} left)', { n: missing }), waiting: true } : { label: t(label), waiting: false };
}
