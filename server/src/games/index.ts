import type { GameId } from '@party/shared';
import type { GameModule } from './types.ts';
import { tierList } from './tierlist.ts';
import { mostLikely } from './mostlikely.ts';
import { liar } from './liar.ts';
import { whoSaid } from './whosaid.ts';
import { wyr } from './wyr.ts';
import { draw } from './draw.ts';

export const GAMES: Record<GameId, GameModule<any>> = {
  tierlist: tierList,
  mostlikely: mostLikely,
  liar,
  whosaid: whoSaid,
  wyr,
  draw,
};
