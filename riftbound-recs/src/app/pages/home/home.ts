import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cards } from 'riftbound-tools';
import type { Card, CardDomain } from '../../models';
import { CardDetailModalComponent } from '../../components/card-detail-modal/card-detail-modal';
import { RiftboundCardComponent } from '../../components/riftbound-card/riftbound-card';

// Pick one representative card per domain for a balanced featured grid
const FEATURED_DOMAINS: CardDomain[] = ['Fury', 'Calm', 'Mind', 'Body', 'Chaos', 'Order'];

function pickOnePerDomain(): Card[] {
  return FEATURED_DOMAINS.map((domain) => {
    const pool = cards.filter(
      (c) => !!c.imageUrl && c.domain?.includes(domain) && c.rarity !== 'Showcase',
    );
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  }).filter((c): c is Card => c !== null);
}

@Component({
  selector: 'app-home',
  imports: [RouterLink, RiftboundCardComponent, CardDetailModalComponent],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly cardCount = cards.length;
  protected readonly setCount = new Set(cards.map((card) => card.set)).size;
  protected readonly domainCount = new Set(cards.flatMap((card) => card.domain ?? [])).size;
  protected readonly featuredCards = pickOnePerDomain();
  protected readonly selectedCard = signal<Card | null>(null);
}
