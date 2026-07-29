import type { Card, CardDomain } from './card.model';
import type { DeckFormat } from './format.model';

export interface DeckCardEntry {
  cardId: string;
  quantity: number;
}

export interface Deck {
  id: string;
  name: string;
  format: DeckFormat;
  domains: CardDomain[];
  legendId?: string;
  championId?: string;
  battlefieldIds: string[];
  runes: DeckCardEntry[];
  cards: DeckCardEntry[];
}

export interface DeckCard {
  card: Card;
  quantity: number;
}
