import { Component, computed, input } from '@angular/core';
import type { Card, CardDomain, CardPill, CardRarity, CardType } from '../../models';

const TYPE_CLASS: Record<CardType, string> = {
  Unit: 'pill--type-unit',
  Spell: 'pill--type-spell',
  Gear: 'pill--type-gear',
  Rune: 'pill--type-rune',
  Battlefield: 'pill--type-battlefield',
  Legend: 'pill--type-legend',
};

const DOMAIN_CLASS: Record<CardDomain, string> = {
  Fury: 'pill--domain-fury',
  Calm: 'pill--domain-calm',
  Mind: 'pill--domain-mind',
  Body: 'pill--domain-body',
  Chaos: 'pill--domain-chaos',
  Order: 'pill--domain-order',
  Colorless: 'pill--domain-colorless',
};

const RARITY_CLASS: Record<CardRarity, string> = {
  Common: 'pill--rarity-common',
  Uncommon: 'pill--rarity-uncommon',
  Rare: 'pill--rarity-rare',
  Epic: 'pill--rarity-epic',
  Showcase: 'pill--rarity-showcase',
};

@Component({
  selector: 'app-card-pills',
  imports: [],
  templateUrl: './card-pills.html',
  styleUrl: './card-pills.scss',
})
export class CardPillsComponent {
  readonly card = input.required<Card>();
  readonly showSet = input(false);

  protected readonly pills = computed<CardPill[]>(() => {
    const card = this.card();
    const pills: CardPill[] = [{ label: card.type, kind: 'type', modifierClass: TYPE_CLASS[card.type] }];

    for (const domain of card.domain ?? []) {
      pills.push({ label: domain, kind: 'domain', modifierClass: DOMAIN_CLASS[domain] });
    }

    pills.push({ label: card.rarity, kind: 'rarity', modifierClass: RARITY_CLASS[card.rarity] });

    if (this.showSet() && card.set) {
      pills.push({ label: card.set, kind: 'set', modifierClass: 'pill--set' });
    }

    return pills;
  });
}
