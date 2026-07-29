export type CardPillKind = 'type' | 'domain' | 'rarity' | 'set';

export interface CardPill {
  label: string;
  kind: CardPillKind;
  modifierClass: string;
}
