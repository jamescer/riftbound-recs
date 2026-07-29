import { Component, computed, signal } from '@angular/core';
import { NgxChartsModule, type Color, ScaleType } from '@swimlane/ngx-charts';
import { cards } from 'riftbound-tools';
import type { Card, CardDomain, CardType, Deck, DeckCardEntry, DeckFormat } from '../../models';
import { DECK_FORMATS, FORMAT_RULES } from '../../models';
import { ExportComponent, type ExportSection } from '../export/export';
import { RiftboundCardComponent } from '../riftbound-card/riftbound-card';

const ALL_DOMAINS: CardDomain[] = ['Fury', 'Calm', 'Mind', 'Body', 'Chaos', 'Order'];
const MAIN_DECK_TYPES: CardType[] = ['Unit', 'Spell', 'Gear'];

function cardMatchesDomains(card: Card, domains: CardDomain[]): boolean {
  return !card.domain?.length || card.domain.every((domain) => domains.includes(domain));
}

function runeCardIdForDomain(domain: CardDomain): string {
  const rune = cards.find((card) => card.type === 'Rune' && card.rarity === 'Common' && card.domain?.includes(domain));
  return rune?.id ?? '';
}

interface DeckCardRow {
  card: Card;
  quantity: number;
}

@Component({
  selector: 'app-deck-builder',
  imports: [RiftboundCardComponent, ExportComponent, NgxChartsModule],
  templateUrl: './deck-builder.html',
  styleUrl: './deck-builder.scss',
})
export class DeckBuilderComponent {
  protected readonly formats = DECK_FORMATS;
  protected readonly formatRules = FORMAT_RULES;
  protected readonly allDomains = ALL_DOMAINS;
  protected readonly mainDeckTypes: Array<CardType | 'All'> = ['All', ...MAIN_DECK_TYPES];

  protected readonly deckName = signal('');
  protected readonly format = signal<DeckFormat>('Constructed');
  protected readonly legendId = signal<string | null>(null);
  protected readonly championId = signal<string | null>(null);
  protected readonly selectedDomains = signal<CardDomain[]>([]);
  protected readonly battlefieldIds = signal<string[]>([]);
  protected readonly runeCounts = signal<Partial<Record<CardDomain, number>>>({});
  protected readonly mainDeckEntries = signal<DeckCardEntry[]>([]);

  protected readonly cardSearchQuery = signal('');
  protected readonly cardTypeFilter = signal<CardType | 'All'>('All');
  protected readonly onlyLegalCards = signal(true);

  protected readonly builtDeck = signal<Deck | null>(null);
  protected readonly showExport = signal(false);
  protected readonly justBuilt = signal(false);

  protected readonly manaCurveScheme: Color = {
    name: 'mana-curve',
    selectable: false,
    group: ScaleType.Ordinal,
    domain: ['#7e90ff'],
  };

  protected readonly rules = computed(() => this.formatRules[this.format()]);

  protected readonly legendSearchQuery = signal('');

  protected readonly legendOptions = computed(() =>
    cards.filter((card) => card.type === 'Legend').sort((a, b) => a.name.localeCompare(b.name)),
  );

  protected readonly filteredLegendOptions = computed(() => {
    const query = this.legendSearchQuery().trim().toLowerCase();
    const options = this.legendOptions();
    if (!query) {
      return options;
    }
    return options.filter((legend) => legend.name.toLowerCase().includes(query));
  });

  protected readonly selectedLegend = computed(() => cards.find((card) => card.id === this.legendId()) ?? null);

  protected readonly championOptions = computed(() => {
    const championTag = this.selectedLegend()?.tags?.[0];
    if (!championTag) {
      return [];
    }

    return cards
      .filter((card) => card.type === 'Unit' && card.tags?.includes(championTag))
      .sort((a, b) => a.name.localeCompare(b.name));
  });

  protected readonly battlefieldOptions = computed(() =>
    cards.filter((card) => card.type === 'Battlefield').sort((a, b) => a.name.localeCompare(b.name)),
  );

  protected readonly mainDeckPool = computed(() => {
    const query = this.cardSearchQuery().trim().toLowerCase();
    const typeFilter = this.cardTypeFilter();
    const domains = this.selectedDomains();
    const onlyLegal = this.onlyLegalCards();

    return cards.filter((card) => {
      if (!MAIN_DECK_TYPES.includes(card.type)) {
        return false;
      }
      if (typeFilter !== 'All' && card.type !== typeFilter) {
        return false;
      }
      if (onlyLegal && !cardMatchesDomains(card, domains)) {
        return false;
      }
      if (!query) {
        return true;
      }

      return (
        card.name.toLowerCase().includes(query) ||
        card.text.toLowerCase().includes(query) ||
        card.abilities.some((ability) => ability.toLowerCase().includes(query))
      );
    });
  });

  protected readonly mainDeckCards = computed<DeckCardRow[]>(() =>
    this.mainDeckEntries()
      .map((entry) => {
        const card = cards.find((c) => c.id === entry.cardId);
        return card ? { card, quantity: entry.quantity } : null;
      })
      .filter((row): row is DeckCardRow => row !== null)
      .sort((a, b) => a.card.name.localeCompare(b.card.name)),
  );

  protected readonly mainDeckCount = computed(() =>
    this.mainDeckEntries().reduce((sum, entry) => sum + entry.quantity, 0),
  );

  protected readonly manaCurve = computed<{ name: string; value: number }[]>(() => {
    const buckets = new Map<string, number>();
    for (let cost = 0; cost <= 6; cost++) {
      buckets.set(String(cost), 0);
    }
    buckets.set('7+', 0);

    for (const row of this.mainDeckCards()) {
      const key = row.card.cost >= 7 ? '7+' : String(Math.max(0, row.card.cost));
      buckets.set(key, (buckets.get(key) ?? 0) + row.quantity);
    }

    return Array.from(buckets, ([name, value]) => ({ name, value }));
  });

  protected readonly exportSections = computed<ExportSection[]>(() => {
    const sections: ExportSection[] = [];

    const legend = this.selectedLegend();
    if (legend) {
      sections.push({ label: 'Legend', entries: [{ name: legend.name, quantity: 1 }] });
    }

    const champion = this.getCardById(this.championId() ?? '');
    if (champion) {
      sections.push({ label: 'Champion', entries: [{ name: champion.name, quantity: 1 }] });
    }

    const battlefields = this.battlefieldIds()
      .map((id) => this.getCardById(id))
      .filter((card): card is Card => !!card);
    if (battlefields.length) {
      sections.push({
        label: 'Battlefields',
        entries: battlefields.map((card) => ({ name: card.name, quantity: 1 })),
      });
    }

    const runeEntries = Object.entries(this.runeCounts())
      .filter((entry): entry is [CardDomain, number] => (entry[1] ?? 0) > 0)
      .map(([domain, quantity]) => {
        const runeCard = this.getCardById(runeCardIdForDomain(domain));
        return { name: runeCard?.name ?? `${domain} Rune`, quantity };
      });
    if (runeEntries.length) {
      sections.push({ label: 'Runes', entries: runeEntries });
    }

    const mainEntries = this.mainDeckCards().map((row) => ({ name: row.card.name, quantity: row.quantity }));
    if (mainEntries.length) {
      sections.push({ label: 'Main Deck', entries: mainEntries });
    }

    return sections;
  });

  protected readonly runeTotal = computed(() =>
    Object.values(this.runeCounts()).reduce((sum: number, count) => sum + (count ?? 0), 0),
  );

  protected readonly validationIssues = computed<string[]>(() => {
    const issues: string[] = [];
    const rules = this.rules();
    const domains = this.selectedDomains();

    if (rules.legendRequired && !this.legendId()) {
      issues.push('Select a Legend to define this deck\'s domain identity.');
    }

    if (domains.length === 0) {
      issues.push('Select at least one domain.');
    } else if (domains.length > rules.domainCount) {
      issues.push(`${rules.label} decks may use at most ${rules.domainCount} domain(s).`);
    }

    const mainCount = this.mainDeckCount();
    if (rules.mainDeckSizeIsExact && mainCount !== rules.mainDeckSize) {
      issues.push(`Main deck must have exactly ${rules.mainDeckSize} cards (currently ${mainCount}).`);
    } else if (!rules.mainDeckSizeIsExact && mainCount < rules.mainDeckSize) {
      issues.push(`Main deck needs at least ${rules.mainDeckSize} cards (currently ${mainCount}).`);
    }

    if (this.battlefieldIds().length !== rules.battlefieldCount) {
      issues.push(`Select exactly ${rules.battlefieldCount} Battlefields (currently ${this.battlefieldIds().length}).`);
    }

    if (this.runeTotal() !== rules.runeDeckSize) {
      issues.push(`Rune deck must total exactly ${rules.runeDeckSize} runes (currently ${this.runeTotal()}).`);
    }

    return issues;
  });

  protected readonly isDeckLegal = computed(() => this.validationIssues().length === 0);

  protected setFormat(format: DeckFormat): void {
    this.format.set(format);
    this.legendId.set(null);
    this.championId.set(null);
    this.selectedDomains.set([]);
    this.battlefieldIds.set([]);
    this.runeCounts.set({});
    this.mainDeckEntries.set([]);
    this.builtDeck.set(null);
  }

  protected updateLegendSearch(event: Event): void {
    this.legendSearchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  protected changeLegend(): void {
    this.selectLegend('');
  }

  protected selectLegend(legendId: string): void {
    this.championId.set(null);

    if (!legendId) {
      this.legendId.set(null);
      return;
    }

    this.legendId.set(legendId);

    const legend = cards.find((card) => card.id === legendId);
    if (legend?.domain?.length) {
      if (this.format() === 'Constructed') {
        this.selectedDomains.set([...legend.domain]);
      } else {
        const merged = [...new Set([...this.selectedDomains(), ...legend.domain])];
        this.selectedDomains.set(merged.slice(0, this.rules().domainCount));
      }
      this.pruneIllegalSelections();
    }
  }

  protected toggleDomain(domain: CardDomain): void {
    if (this.format() === 'Constructed') {
      return;
    }

    const current = this.selectedDomains();
    if (current.includes(domain)) {
      this.selectedDomains.set(current.filter((d) => d !== domain));
    } else {
      if (current.length >= this.rules().domainCount) {
        return;
      }
      this.selectedDomains.set([...current, domain]);
    }

    this.pruneIllegalSelections();
  }

  protected selectChampion(championId: string): void {
    this.championId.set(championId || null);
  }

  protected toggleBattlefield(battlefieldId: string): void {
    const current = this.battlefieldIds();
    if (current.includes(battlefieldId)) {
      this.battlefieldIds.set(current.filter((id) => id !== battlefieldId));
    } else {
      if (current.length >= this.rules().battlefieldCount) {
        return;
      }
      this.battlefieldIds.set([...current, battlefieldId]);
    }
  }

  protected runeCount(domain: CardDomain): number {
    return this.runeCounts()[domain] ?? 0;
  }

  protected updateRuneCount(domain: CardDomain, event: Event): void {
    const raw = Number((event.target as HTMLInputElement | null)?.value ?? 0);
    const clamped = Math.max(0, Math.min(this.rules().runeDeckSize, Number.isFinite(raw) ? raw : 0));
    this.runeCounts.set({ ...this.runeCounts(), [domain]: clamped });
  }

  protected autoBalanceRunes(): void {
    const domains = this.selectedDomains();
    if (domains.length === 0) {
      return;
    }

    const target = this.rules().runeDeckSize;
    const base = Math.floor(target / domains.length);
    const remainder = target % domains.length;

    const next: Partial<Record<CardDomain, number>> = {};
    domains.forEach((domain, index) => {
      next[domain] = base + (index < remainder ? 1 : 0);
    });
    this.runeCounts.set(next);
  }

  protected cardQuantity(cardId: string): number {
    return this.mainDeckEntries().find((entry) => entry.cardId === cardId)?.quantity ?? 0;
  }

  protected canAddCard(cardId: string): boolean {
    const maxCopies = this.rules().maxCopiesPerCard;
    return maxCopies === null || this.cardQuantity(cardId) < maxCopies;
  }

  protected addCard(card: Card): void {
    if (!this.canAddCard(card.id)) {
      return;
    }

    const entries = this.mainDeckEntries();
    const existing = entries.find((entry) => entry.cardId === card.id);

    if (existing) {
      this.mainDeckEntries.set(
        entries.map((entry) => (entry.cardId === card.id ? { ...entry, quantity: entry.quantity + 1 } : entry)),
      );
    } else {
      this.mainDeckEntries.set([...entries, { cardId: card.id, quantity: 1 }]);
    }
  }

  protected removeCard(cardId: string): void {
    const entries = this.mainDeckEntries();
    const existing = entries.find((entry) => entry.cardId === cardId);
    if (!existing) {
      return;
    }

    if (existing.quantity <= 1) {
      this.mainDeckEntries.set(entries.filter((entry) => entry.cardId !== cardId));
    } else {
      this.mainDeckEntries.set(
        entries.map((entry) => (entry.cardId === cardId ? { ...entry, quantity: entry.quantity - 1 } : entry)),
      );
    }
  }

  protected updateDeckName(event: Event): void {
    this.deckName.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  protected updateSearch(event: Event): void {
    this.cardSearchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  protected toggleOnlyLegal(): void {
    this.onlyLegalCards.set(!this.onlyLegalCards());
  }

  protected buildDeck(): void {
    const runes: DeckCardEntry[] = Object.entries(this.runeCounts())
      .filter((entry): entry is [CardDomain, number] => (entry[1] ?? 0) > 0)
      .map(([domain, quantity]) => ({ cardId: runeCardIdForDomain(domain), quantity }));

    const deck: Deck = {
      id: crypto.randomUUID(),
      name: this.deckName().trim() || 'Untitled Deck',
      format: this.format(),
      domains: this.selectedDomains(),
      legendId: this.legendId() ?? undefined,
      championId: this.championId() ?? undefined,
      battlefieldIds: this.battlefieldIds(),
      runes,
      cards: this.mainDeckEntries(),
    };

    this.builtDeck.set(deck);
    this.justBuilt.set(true);
    setTimeout(() => this.justBuilt.set(false), 1800);
  }

  protected openExport(): void {
    this.showExport.set(true);
  }

  protected closeExport(): void {
    this.showExport.set(false);
  }

  protected getCardById(cardId: string): Card | undefined {
    return cards.find((card) => card.id === cardId);
  }

  protected sumQuantities(entries: DeckCardEntry[]): number {
    return entries.reduce((sum, entry) => sum + entry.quantity, 0);
  }

  private pruneIllegalSelections(): void {
    const domains = this.selectedDomains();

    this.mainDeckEntries.set(
      this.mainDeckEntries().filter((entry) => {
        const card = cards.find((c) => c.id === entry.cardId);
        return card ? cardMatchesDomains(card, domains) : false;
      }),
    );

    this.runeCounts.set(
      Object.fromEntries(
        Object.entries(this.runeCounts()).filter(([domain]) => domains.includes(domain as CardDomain)),
      ),
    );
  }
}
