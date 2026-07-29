import { Component, computed, signal } from '@angular/core';
import { cards } from 'riftbound-tools';
import type { Card, CardDomain, CardSet, CardType } from '../../models';
import { RiftboundCardComponent } from '../../components/riftbound-card/riftbound-card';

@Component({
  selector: 'app-library',
  imports: [RiftboundCardComponent],
  templateUrl: './library.html',
  styleUrl: './library.scss',
})
export class Library {
  protected readonly allCards = cards;
  protected readonly searchQuery = signal('');
  protected readonly selectedSet = signal<CardSet | 'All'>('All');
  protected readonly selectedType = signal<CardType | 'All'>('All');
  protected readonly selectedDomain = signal<CardDomain | 'All'>('All');
  protected readonly maxCost = signal<number | null>(null);

  protected readonly cardSets: Array<CardSet | 'All'> = ['All', 'Origins', 'Spiritforged', 'Unleashed', 'Vendetta', 'Radiance'];
  protected readonly cardTypes: Array<CardType | 'All'> = ['All', 'Unit', 'Spell', 'Gear', 'Rune', 'Battlefield', 'Legend'];
  protected readonly cardDomains: Array<CardDomain | 'All'> = ['All', 'Fury', 'Calm', 'Mind', 'Body', 'Chaos', 'Order', 'Colorless'];

  protected readonly filteredCards = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const selectedSet = this.selectedSet();
    const selectedType = this.selectedType();
    const selectedDomain = this.selectedDomain();
    const maxCost = this.maxCost();

    return this.allCards.filter((card: Card) => {
      const matchesQuery =
        !query ||
        card.name.toLowerCase().includes(query) ||
        card.text.toLowerCase().includes(query) ||
        card.abilities.some((ability) => ability.toLowerCase().includes(query));

      const matchesSet = selectedSet === 'All' || card.set === selectedSet;
      const matchesType = selectedType === 'All' || card.type === selectedType;
      const matchesDomain = selectedDomain === 'All' || card.domain?.includes(selectedDomain);
      const matchesCost = maxCost === null || card.cost <= maxCost;

      return matchesQuery && matchesSet && matchesType && matchesDomain && matchesCost;
    });
  });

  protected updateSearch(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    this.searchQuery.set(value);
  }

  protected updateMaxCost(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    const parsed = value === '' ? null : Number(value);
    this.maxCost.set(Number.isFinite(parsed) ? parsed : null);
  }

  protected resetFilters(): void {
    this.searchQuery.set('');
    this.selectedSet.set('All');
    this.selectedType.set('All');
    this.selectedDomain.set('All');
    this.maxCost.set(null);
  }
}
