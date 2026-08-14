import { Component, computed, ElementRef, HostListener, signal, ViewChild } from '@angular/core';
import { cards } from 'riftbound-tools';
import type { Card, CardDomain, CardRarity, CardSet, CardType } from '../../models';
import { CardDetailModalComponent } from '../../components/card-detail-modal/card-detail-modal';
import { RiftboundCardComponent } from '../../components/riftbound-card/riftbound-card';

type SortOption = 'name-asc' | 'cost-asc' | 'cost-desc' | 'rarity';

const RARITY_ORDER: Record<string, number> = {
  Common: 0,
  Uncommon: 1,
  Rare: 2,
  Epic: 3,
  Showcase: 4,
};

// Build sorted tag list from actual card data (tag → card count)
const TAG_COUNTS = new Map<string, number>();
for (const card of cards) {
  for (const tag of card.tags ?? []) {
    TAG_COUNTS.set(tag, (TAG_COUNTS.get(tag) ?? 0) + 1);
  }
}
const ALL_TAGS: string[] = [...TAG_COUNTS.keys()].sort((a, b) => a.localeCompare(b));

// Names that have a non-Showcase version — used to identify Showcase alt-arts
const NON_SHOWCASE_NAMES = new Set(cards.filter((c) => c.rarity !== 'Showcase').map((c) => c.name));

@Component({
  selector: 'app-library',
  imports: [RiftboundCardComponent, CardDetailModalComponent],
  templateUrl: './library.html',
  styleUrl: './library.scss',
})
export class Library {
  @ViewChild('searchInput') private readonly searchInputRef?: ElementRef<HTMLInputElement>;

  protected readonly allCards = cards;
  protected readonly allTags = ALL_TAGS;

  // Filters
  protected readonly searchQuery = signal('');
  protected readonly selectedSet = signal<CardSet | 'All'>('All');
  protected readonly selectedType = signal<CardType | 'All'>('All');
  protected readonly selectedDomain = signal<CardDomain | 'All'>('All');
  protected readonly selectedTag = signal<string>('All');
  protected readonly selectedRarity = signal<CardRarity | 'All'>('All');
  protected readonly hideAltArts = signal(true);
  protected readonly minCost = signal<number | null>(null);
  protected readonly maxCost = signal<number | null>(null);
  protected readonly sortBy = signal<SortOption>('name-asc');

  // Modal
  protected readonly selectedCard = signal<Card | null>(null);

  // Scroll-to-top visibility
  protected readonly showScrollTop = signal(false);

  // Filter options — sets derived from actual card data so phantom sets never appear
  protected readonly cardSets: Array<CardSet | 'All'> = [
    'All',
    ...[...new Set(cards.map((c) => c.set))].sort() as CardSet[],
  ];
  protected readonly cardTypes: Array<CardType | 'All'> = ['All', 'Unit', 'Spell', 'Gear', 'Rune', 'Battlefield', 'Legend'];
  protected readonly cardRarities: Array<CardRarity | 'All'> = ['All', 'Common', 'Uncommon', 'Rare', 'Epic', 'Showcase'];
  protected readonly cardDomains: Array<CardDomain | 'All'> = ['All', 'Fury', 'Calm', 'Mind', 'Body', 'Chaos', 'Order', 'Colorless'];
  protected readonly sortOptions: Array<{ value: SortOption; label: string }> = [
    { value: 'name-asc', label: 'Name (A–Z)' },
    { value: 'cost-asc', label: 'Cost (low → high)' },
    { value: 'cost-desc', label: 'Cost (high → low)' },
    { value: 'rarity', label: 'Rarity' },
  ];

  // Filtered cards ignoring the domain filter — used to compute per-domain counts
  protected readonly filteredCardsWithoutDomain = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const selectedSet = this.selectedSet();
    const selectedType = this.selectedType();
    const selectedTag = this.selectedTag();
    const selectedRarity = this.selectedRarity();
    const hideAltArts = this.hideAltArts();
    const minCost = this.minCost();
    const maxCost = this.maxCost();

    return this.allCards.filter((card: Card) => {
      // Hide Showcase alt-arts when the toggle is on (they're duplicates with different art)
      if (hideAltArts && card.rarity === 'Showcase' && NON_SHOWCASE_NAMES.has(card.name)) return false;
      const matchesQuery =
        !query ||
        card.name.toLowerCase().includes(query) ||
        card.text.toLowerCase().includes(query) ||
        card.abilities.some((ability) => ability.toLowerCase().includes(query));
      const matchesSet = selectedSet === 'All' || card.set === selectedSet;
      const matchesType = selectedType === 'All' || card.type === selectedType;
      const matchesTag = selectedTag === 'All' || (card.tags ?? []).includes(selectedTag);
      const matchesRarity = selectedRarity === 'All' || card.rarity === selectedRarity;
      const matchesMinCost = minCost === null || card.cost >= minCost;
      const matchesMaxCost = maxCost === null || card.cost <= maxCost;
      return matchesQuery && matchesSet && matchesType && matchesTag && matchesRarity && matchesMinCost && matchesMaxCost;
    });
  });

  // Per-domain card counts (from non-domain-filtered results, so chips stay informative)
  protected readonly domainCounts = computed(() => {
    const counts: Partial<Record<string, number>> = { All: this.filteredCardsWithoutDomain().length };
    for (const card of this.filteredCardsWithoutDomain()) {
      if (!card.domain?.length) {
        counts['Colorless'] = (counts['Colorless'] ?? 0) + 1;
      } else {
        for (const d of card.domain) {
          counts[d] = (counts[d] ?? 0) + 1;
        }
      }
    }
    return counts;
  });

  protected readonly filteredCards = computed(() => {
    const selectedDomain = this.selectedDomain();
    const sortBy = this.sortBy();

    const filtered = this.filteredCardsWithoutDomain().filter((card: Card) => {
      return selectedDomain === 'All' || card.domain?.includes(selectedDomain as CardDomain);
    });

    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'cost-asc':
          return a.cost - b.cost || a.name.localeCompare(b.name);
        case 'cost-desc':
          return b.cost - a.cost || a.name.localeCompare(b.name);
        case 'rarity':
          return (RARITY_ORDER[a.rarity] ?? 0) - (RARITY_ORDER[b.rarity] ?? 0) || a.name.localeCompare(b.name);
        default:
          return a.name.localeCompare(b.name);
      }
    });
  });

  // Count of Showcase alt-arts hidden by the current filter context
  protected readonly altArtsHiddenCount = computed(() => {
    if (!this.hideAltArts()) return 0;
    const query = this.searchQuery().trim().toLowerCase();
    const selectedSet = this.selectedSet();
    const selectedType = this.selectedType();
    const selectedDomain = this.selectedDomain();
    const selectedTag = this.selectedTag();
    const selectedRarity = this.selectedRarity();
    const minCost = this.minCost();
    const maxCost = this.maxCost();

    return this.allCards.filter((card: Card) => {
      // Only Showcase cards that are alt-arts of existing cards
      if (card.rarity !== 'Showcase' || !NON_SHOWCASE_NAMES.has(card.name)) return false;
      // If a non-Showcase rarity filter is active, alt-arts would be excluded anyway
      if (selectedRarity !== 'All' && selectedRarity !== 'Showcase') return false;
      const matchesQuery =
        !query ||
        card.name.toLowerCase().includes(query) ||
        card.text.toLowerCase().includes(query) ||
        card.abilities.some((a) => a.toLowerCase().includes(query));
      const matchesSet = selectedSet === 'All' || card.set === selectedSet;
      const matchesType = selectedType === 'All' || card.type === selectedType;
      const matchesDomain = selectedDomain === 'All' || card.domain?.includes(selectedDomain as CardDomain);
      const matchesTag = selectedTag === 'All' || (card.tags ?? []).includes(selectedTag);
      const matchesMinCost = minCost === null || card.cost >= minCost;
      const matchesMaxCost = maxCost === null || card.cost <= maxCost;
      return matchesQuery && matchesSet && matchesType && matchesDomain && matchesTag && matchesMinCost && matchesMaxCost;
    }).length;
  });

  protected readonly hasActiveFilters = computed(() =>
    this.searchQuery() !== '' ||
    this.selectedSet() !== 'All' ||
    this.selectedType() !== 'All' ||
    this.selectedDomain() !== 'All' ||
    this.selectedTag() !== 'All' ||
    this.selectedRarity() !== 'All' ||
    !this.hideAltArts() ||
    this.minCost() !== null ||
    this.maxCost() !== null,
  );

  protected selectCard(card: Card): void {
    this.selectedCard.set(card);
  }

  protected closeDetail(): void {
    this.selectedCard.set(null);
  }

  protected openRandomCard(): void {
    const pool = this.filteredCards();
    if (!pool.length) return;
    this.selectedCard.set(pool[Math.floor(Math.random() * pool.length)]);
  }

  protected updateSearch(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  protected updateMinCost(event: Event): void {
    const value = (event.target as HTMLInputElement | null)?.value ?? '';
    const parsed = value === '' ? null : Number(value);
    this.minCost.set(Number.isFinite(parsed) ? parsed : null);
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
    this.selectedTag.set('All');
    this.selectedRarity.set('All');
    this.hideAltArts.set(true);
    this.minCost.set(null);
    this.maxCost.set(null);
    this.sortBy.set('name-asc');
  }

  protected scrollToTop(): void {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  @HostListener('window:scroll')
  protected onWindowScroll(): void {
    this.showScrollTop.set(window.scrollY > 400);
  }

  /** Press `/` anywhere on the page (outside an input) to focus the search box. */
  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== '/') return;
    const target = event.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
    if (this.selectedCard()) return;
    event.preventDefault();
    this.searchInputRef?.nativeElement.focus();
    this.searchInputRef?.nativeElement.select();
  }
}
