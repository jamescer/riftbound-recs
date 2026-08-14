import { Component, computed, effect, ElementRef, HostListener, signal, ViewChild } from '@angular/core';
import { NgxChartsModule, type Color, ScaleType } from '@swimlane/ngx-charts';
import { cards } from 'riftbound-tools';
import type { Card, CardDomain, CardType, Deck, DeckCardEntry, DeckFormat } from '../../models';
import { DECK_FORMATS, FORMAT_RULES } from '../../models';
import { CardDetailModalComponent } from '../card-detail-modal/card-detail-modal';
import { ExportComponent, type ExportSection } from '../export/export';
import { RiftboundCardComponent } from '../riftbound-card/riftbound-card';

const ALL_DOMAINS: CardDomain[] = ['Fury', 'Calm', 'Mind', 'Body', 'Chaos', 'Order'];
const MAIN_DECK_TYPES: CardType[] = ['Unit', 'Spell', 'Gear'];

// Names that exist as non-Showcase — used to strip Showcase alt-arts from the pool
const NON_SHOWCASE_NAMES = new Set(cards.filter((c) => c.rarity !== 'Showcase').map((c) => c.name));
const STORAGE_KEY = 'riftbound-deck-state';
const SAVED_DECKS_KEY = 'riftbound-saved-decks';
const MAX_SAVED_DECKS = 10;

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

interface StoredDeckState {
  format?: DeckFormat;
  deckName?: string;
  legendId?: string | null;
  championId?: string | null;
  selectedDomains?: CardDomain[];
  battlefieldIds?: string[];
  runeCounts?: Partial<Record<CardDomain, number>>;
  mainDeckEntries?: DeckCardEntry[];
}

export interface SavedDeckSnapshot {
  id: string;
  name: string;
  format: DeckFormat;
  savedAt: number;
  state: StoredDeckState;
}

@Component({
  selector: 'app-deck-builder',
  imports: [RiftboundCardComponent, ExportComponent, NgxChartsModule, CardDetailModalComponent],
  templateUrl: './deck-builder.html',
  styleUrl: './deck-builder.scss',
})
export class DeckBuilderComponent {
  @ViewChild('poolSearchInput') private readonly poolSearchInputRef?: ElementRef<HTMLInputElement>;

  protected readonly formats = DECK_FORMATS;
  protected readonly formatRules = FORMAT_RULES;
  protected readonly allDomains = ALL_DOMAINS;
  protected readonly mainDeckTypes: Array<CardType | 'All'> = ['All', ...MAIN_DECK_TYPES];

  // --- Active deck state ---
  protected readonly deckName = signal('');
  protected readonly format = signal<DeckFormat>('Constructed');
  protected readonly legendId = signal<string | null>(null);
  protected readonly championId = signal<string | null>(null);
  protected readonly selectedDomains = signal<CardDomain[]>([]);
  protected readonly battlefieldIds = signal<string[]>([]);
  protected readonly runeCounts = signal<Partial<Record<CardDomain, number>>>({});
  protected readonly mainDeckEntries = signal<DeckCardEntry[]>([]);

  // --- UI state ---
  protected readonly cardSearchQuery = signal('');
  protected readonly cardTypeFilter = signal<CardType | 'All'>('All');
  protected readonly poolDomainFilter = signal<CardDomain | 'All'>('All');
  protected readonly onlyLegalCards = signal(true);
  protected readonly legendDomainFilter = signal<CardDomain | 'All'>('All');
  protected readonly legendSearchQuery = signal('');
  protected readonly showSavedDecks = signal(false);
  protected readonly poolView = signal<'grid' | 'list'>('grid');
  protected readonly detailCard = signal<Card | null>(null);
  protected readonly clearConfirming = signal(false);

  // --- Lifecycle / export ---
  protected readonly builtDeck = signal<Deck | null>(null);
  protected readonly showExport = signal(false);
  protected readonly justBuilt = signal(false);

  // --- Saved decks ---
  protected readonly savedDecks = signal<SavedDeckSnapshot[]>([]);
  protected readonly justSaved = signal(false);

  protected readonly manaCurveScheme: Color = {
    name: 'mana-curve',
    selectable: false,
    group: ScaleType.Ordinal,
    domain: ['#7e90ff'],
  };

  // --- Computed ---
  protected readonly rules = computed(() => this.formatRules[this.format()]);

  protected readonly legendOptions = computed(() =>
    cards.filter((card) => card.type === 'Legend').sort((a, b) => a.name.localeCompare(b.name)),
  );

  protected readonly filteredLegendOptions = computed(() => {
    const query = this.legendSearchQuery().trim().toLowerCase();
    const domainFilter = this.legendDomainFilter();
    let options = this.legendOptions();
    if (domainFilter !== 'All') {
      options = options.filter((legend) => legend.domain?.includes(domainFilter));
    }
    if (query) {
      options = options.filter((legend) => legend.name.toLowerCase().includes(query));
    }
    return options;
  });

  protected readonly selectedLegend = computed(() => cards.find((card) => card.id === this.legendId()) ?? null);

  protected readonly championOptions = computed(() => {
    const championTag = this.selectedLegend()?.tags?.[0];
    if (!championTag) return [];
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
    const domainFilter = this.poolDomainFilter();
    const domains = this.selectedDomains();
    const onlyLegal = this.onlyLegalCards();

    return cards
      .filter((card) => {
        if (!MAIN_DECK_TYPES.includes(card.type)) return false;
        // Strip Showcase alt-arts — they're duplicates, irrelevant to deck construction
        if (card.rarity === 'Showcase' && NON_SHOWCASE_NAMES.has(card.name)) return false;
        if (typeFilter !== 'All' && card.type !== typeFilter) return false;
        if (domainFilter !== 'All' && !card.domain?.includes(domainFilter)) return false;
        if (onlyLegal && !cardMatchesDomains(card, domains)) return false;
        if (!query) return true;
        return (
          card.name.toLowerCase().includes(query) ||
          card.text.toLowerCase().includes(query) ||
          card.abilities.some((ability) => ability.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  });

  protected readonly mainDeckCards = computed<DeckCardRow[]>(() =>
    this.mainDeckEntries()
      .map((entry) => {
        const card = cards.find((c) => c.id === entry.cardId);
        return card ? { card, quantity: entry.quantity } : null;
      })
      .filter((row): row is DeckCardRow => row !== null)
      .sort((a, b) => a.card.cost - b.card.cost || a.card.name.localeCompare(b.card.name)),
  );

  protected readonly mainDeckCount = computed(() =>
    this.mainDeckEntries().reduce((sum, entry) => sum + entry.quantity, 0),
  );

  protected readonly typeBreakdown = computed(() => {
    const counts = { Unit: 0, Spell: 0, Gear: 0 };
    for (const row of this.mainDeckCards()) {
      if (row.card.type in counts) {
        counts[row.card.type as keyof typeof counts] += row.quantity;
      }
    }
    return counts;
  });

  protected readonly mainDeckCardsByType = computed(() => {
    const grouped: Record<'Unit' | 'Spell' | 'Gear', DeckCardRow[]> = { Unit: [], Spell: [], Gear: [] };
    for (const row of this.mainDeckCards()) {
      if (row.card.type in grouped) {
        grouped[row.card.type as keyof typeof grouped].push(row);
      }
    }
    return grouped;
  });

  protected readonly deckTypeGroups = ['Unit', 'Spell', 'Gear'] as const;

  protected readonly avgManaCost = computed(() => {
    const rows = this.mainDeckCards();
    const totalQty = rows.reduce((s, r) => s + r.quantity, 0);
    if (totalQty === 0) return null;
    const totalCost = rows.reduce((s, r) => s + r.card.cost * r.quantity, 0);
    return Math.round((totalCost / totalQty) * 10) / 10;
  });

  // Progress percentages (0–100)
  protected readonly mainDeckPct = computed(() =>
    Math.min(100, (this.mainDeckCount() / this.rules().mainDeckSize) * 100),
  );
  protected readonly runePct = computed(() =>
    Math.min(100, (this.runeTotal() / this.rules().runeDeckSize) * 100),
  );
  protected readonly battlefieldPct = computed(() =>
    Math.min(100, (this.battlefieldIds().length / this.rules().battlefieldCount) * 100),
  );

  protected readonly manaCurve = computed<{ name: string; value: number }[]>(() => {
    const buckets = new Map<string, number>();
    for (let cost = 0; cost <= 6; cost++) buckets.set(String(cost), 0);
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
    if (legend) sections.push({ label: 'Legend', entries: [{ name: legend.name, quantity: 1 }] });
    const champion = this.getCardById(this.championId() ?? '');
    if (champion) sections.push({ label: 'Champion', entries: [{ name: champion.name, quantity: 1 }] });
    const battlefields = this.battlefieldIds()
      .map((id) => this.getCardById(id))
      .filter((card): card is Card => !!card);
    if (battlefields.length) {
      sections.push({ label: 'Battlefields', entries: battlefields.map((c) => ({ name: c.name, quantity: 1 })) });
    }
    const runeEntries = Object.entries(this.runeCounts())
      .filter((e): e is [CardDomain, number] => (e[1] ?? 0) > 0)
      .map(([domain, quantity]) => {
        const runeCard = this.getCardById(runeCardIdForDomain(domain));
        return { name: runeCard?.name ?? `${domain} Rune`, quantity };
      });
    if (runeEntries.length) sections.push({ label: 'Runes', entries: runeEntries });
    const mainEntries = this.mainDeckCards().map((r) => ({ name: r.card.name, quantity: r.quantity }));
    if (mainEntries.length) sections.push({ label: 'Main Deck', entries: mainEntries });
    return sections;
  });

  protected readonly runeTotal = computed(() =>
    Object.values(this.runeCounts()).reduce((sum: number, count) => sum + (count ?? 0), 0),
  );

  protected readonly validationIssues = computed<string[]>(() => {
    const issues: string[] = [];
    const rules = this.rules();
    const domains = this.selectedDomains();
    if (rules.legendRequired && !this.legendId()) issues.push('Select a Legend to define this deck\'s domain identity.');
    if (domains.length === 0) issues.push('Select at least one domain.');
    else if (domains.length > rules.domainCount) issues.push(`${rules.label} decks may use at most ${rules.domainCount} domain(s).`);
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

  constructor() {
    this.loadSavedDecks();
    this.loadFromStorage();
    effect(() => this.saveToStorage());
  }

  // --- Persistence ---

  private saveToStorage(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        format: this.format(),
        deckName: this.deckName(),
        legendId: this.legendId(),
        championId: this.championId(),
        selectedDomains: this.selectedDomains(),
        battlefieldIds: this.battlefieldIds(),
        runeCounts: this.runeCounts(),
        mainDeckEntries: this.mainDeckEntries(),
      } satisfies StoredDeckState));
    } catch { /* SSR / storage unavailable */ }
  }

  private loadFromStorage(): void {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const state: StoredDeckState = JSON.parse(raw);
      if (state.format && DECK_FORMATS.includes(state.format)) this.format.set(state.format);
      if (state.deckName) this.deckName.set(state.deckName);
      if (state.legendId !== undefined) this.legendId.set(state.legendId ?? null);
      if (state.championId !== undefined) this.championId.set(state.championId ?? null);
      if (Array.isArray(state.selectedDomains)) this.selectedDomains.set(state.selectedDomains);
      if (Array.isArray(state.battlefieldIds)) this.battlefieldIds.set(state.battlefieldIds);
      if (state.runeCounts) this.runeCounts.set(state.runeCounts);
      if (Array.isArray(state.mainDeckEntries)) this.mainDeckEntries.set(state.mainDeckEntries);
    } catch { /* Corrupt — start fresh */ }
  }

  private loadSavedDecks(): void {
    try {
      const raw = localStorage.getItem(SAVED_DECKS_KEY);
      if (raw) this.savedDecks.set(JSON.parse(raw));
    } catch { /* ignore */ }
  }

  private persistSavedDecks(decks: SavedDeckSnapshot[]): void {
    try { localStorage.setItem(SAVED_DECKS_KEY, JSON.stringify(decks)); } catch { /* ignore */ }
  }

  // --- Saved deck actions ---

  protected saveDeck(): void {
    const snapshot: SavedDeckSnapshot = {
      id: crypto.randomUUID(),
      name: this.deckName().trim() || 'Untitled Deck',
      format: this.format(),
      savedAt: Date.now(),
      state: {
        format: this.format(), deckName: this.deckName(),
        legendId: this.legendId(), championId: this.championId(),
        selectedDomains: this.selectedDomains(), battlefieldIds: this.battlefieldIds(),
        runeCounts: this.runeCounts(), mainDeckEntries: this.mainDeckEntries(),
      },
    };
    const updated = [snapshot, ...this.savedDecks()].slice(0, MAX_SAVED_DECKS);
    this.savedDecks.set(updated);
    this.persistSavedDecks(updated);
    this.justSaved.set(true);
    setTimeout(() => this.justSaved.set(false), 1600);
  }

  protected loadDeck(snapshot: SavedDeckSnapshot): void {
    const s = snapshot.state;
    if (s.format && DECK_FORMATS.includes(s.format)) this.format.set(s.format);
    this.deckName.set(s.deckName ?? '');
    this.legendId.set(s.legendId ?? null);
    this.championId.set(s.championId ?? null);
    this.selectedDomains.set(s.selectedDomains ?? []);
    this.battlefieldIds.set(s.battlefieldIds ?? []);
    this.runeCounts.set(s.runeCounts ?? {});
    this.mainDeckEntries.set(s.mainDeckEntries ?? []);
    this.showSavedDecks.set(false);
  }

  protected deleteSavedDeck(id: string): void {
    const updated = this.savedDecks().filter((d) => d.id !== id);
    this.savedDecks.set(updated);
    this.persistSavedDecks(updated);
  }

  protected formatSavedDate(ts: number): string {
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  protected toggleSavedDecks(): void { this.showSavedDecks.set(!this.showSavedDecks()); }
  protected togglePoolView(): void { this.poolView.set(this.poolView() === 'grid' ? 'list' : 'grid'); }

  // --- Format / legend / deck actions ---

  protected setFormat(format: DeckFormat): void {
    this.format.set(format);
    this.legendId.set(null); this.championId.set(null);
    this.selectedDomains.set([]); this.battlefieldIds.set([]);
    this.runeCounts.set({}); this.mainDeckEntries.set([]);
    this.builtDeck.set(null);
  }

  private clearTimeout?: ReturnType<typeof setTimeout>;

  protected requestClear(): void {
    if (this.clearConfirming()) {
      // Second click — actually clear
      clearTimeout(this.clearTimeout);
      this.clearConfirming.set(false);
      this.clearDeck();
    } else {
      this.clearConfirming.set(true);
      this.clearTimeout = setTimeout(() => this.clearConfirming.set(false), 2500);
    }
  }

  protected clearDeck(): void {
    this.legendId.set(null); this.championId.set(null);
    this.selectedDomains.set([]); this.battlefieldIds.set([]);
    this.runeCounts.set({}); this.mainDeckEntries.set([]);
    this.deckName.set(''); this.builtDeck.set(null);
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* noop */ }
  }

  protected updateLegendSearch(event: Event): void {
    this.legendSearchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  protected changeLegend(): void { this.selectLegend(''); }

  protected selectLegend(legendId: string): void {
    this.championId.set(null);
    if (!legendId) { this.legendId.set(null); return; }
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
    if (this.format() === 'Constructed') return;
    const current = this.selectedDomains();
    if (current.includes(domain)) {
      this.selectedDomains.set(current.filter((d) => d !== domain));
    } else {
      if (current.length >= this.rules().domainCount) return;
      this.selectedDomains.set([...current, domain]);
    }
    this.pruneIllegalSelections();
  }

  protected selectChampion(championId: string): void { this.championId.set(championId || null); }

  protected toggleBattlefield(battlefieldId: string): void {
    const current = this.battlefieldIds();
    if (current.includes(battlefieldId)) {
      this.battlefieldIds.set(current.filter((id) => id !== battlefieldId));
    } else {
      if (current.length >= this.rules().battlefieldCount) return;
      this.battlefieldIds.set([...current, battlefieldId]);
    }
  }

  protected runeCount(domain: CardDomain): number { return this.runeCounts()[domain] ?? 0; }

  protected updateRuneCount(domain: CardDomain, event: Event): void {
    const raw = Number((event.target as HTMLInputElement | null)?.value ?? 0);
    const clamped = Math.max(0, Math.min(this.rules().runeDeckSize, Number.isFinite(raw) ? raw : 0));
    this.runeCounts.set({ ...this.runeCounts(), [domain]: clamped });
  }

  protected autoBalanceRunes(): void {
    const domains = this.selectedDomains();
    if (!domains.length) return;
    const target = this.rules().runeDeckSize;
    const base = Math.floor(target / domains.length);
    const remainder = target % domains.length;
    const next: Partial<Record<CardDomain, number>> = {};
    domains.forEach((domain, i) => { next[domain] = base + (i < remainder ? 1 : 0); });
    this.runeCounts.set(next);
  }

  protected cardQuantity(cardId: string): number {
    return this.mainDeckEntries().find((e) => e.cardId === cardId)?.quantity ?? 0;
  }

  protected canAddCard(cardId: string): boolean {
    const maxCopies = this.rules().maxCopiesPerCard;
    return maxCopies === null || this.cardQuantity(cardId) < maxCopies;
  }

  protected addCard(card: Card): void {
    if (!this.canAddCard(card.id)) return;
    const entries = this.mainDeckEntries();
    const existing = entries.find((e) => e.cardId === card.id);
    if (existing) {
      this.mainDeckEntries.set(entries.map((e) => e.cardId === card.id ? { ...e, quantity: e.quantity + 1 } : e));
    } else {
      this.mainDeckEntries.set([...entries, { cardId: card.id, quantity: 1 }]);
    }
  }

  protected removeCard(cardId: string): void {
    const entries = this.mainDeckEntries();
    const existing = entries.find((e) => e.cardId === cardId);
    if (!existing) return;
    if (existing.quantity <= 1) {
      this.mainDeckEntries.set(entries.filter((e) => e.cardId !== cardId));
    } else {
      this.mainDeckEntries.set(entries.map((e) => e.cardId === cardId ? { ...e, quantity: e.quantity - 1 } : e));
    }
  }

  protected updateDeckName(event: Event): void {
    this.deckName.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  protected updateSearch(event: Event): void {
    this.cardSearchQuery.set((event.target as HTMLInputElement | null)?.value ?? '');
  }

  protected toggleOnlyLegal(): void { this.onlyLegalCards.set(!this.onlyLegalCards()); }

  protected buildDeck(): void {
    const runes: DeckCardEntry[] = Object.entries(this.runeCounts())
      .filter((e): e is [CardDomain, number] => (e[1] ?? 0) > 0)
      .map(([domain, quantity]) => ({ cardId: runeCardIdForDomain(domain), quantity }));
    this.builtDeck.set({
      id: crypto.randomUUID(),
      name: this.deckName().trim() || 'Untitled Deck',
      format: this.format(),
      domains: this.selectedDomains(),
      legendId: this.legendId() ?? undefined,
      championId: this.championId() ?? undefined,
      battlefieldIds: this.battlefieldIds(),
      runes,
      cards: this.mainDeckEntries(),
    });
    this.justBuilt.set(true);
    setTimeout(() => this.justBuilt.set(false), 1800);
  }

  protected openExport(): void { this.showExport.set(true); }
  protected closeExport(): void { this.showExport.set(false); }

  /** Press `/` anywhere on the page (outside an input) to focus the pool search box. */
  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key !== '/') return;
    const target = event.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;
    if (this.detailCard() || this.showExport()) return;
    const inputEl = this.poolSearchInputRef?.nativeElement;
    if (!inputEl) return;
    event.preventDefault();
    inputEl.focus();
    inputEl.select();
  }

  protected getCardById(cardId: string): Card | undefined {
    return cards.find((card) => card.id === cardId);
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
      Object.fromEntries(Object.entries(this.runeCounts()).filter(([domain]) => domains.includes(domain as CardDomain))),
    );
  }
}
