export type DeckFormat = 'Constructed' | 'Draft' | 'Sealed';

export interface FormatRules {
  readonly format: DeckFormat;
  readonly label: string;
  readonly description: string;
  /** Target size of the main deck. */
  readonly mainDeckSize: number;
  /** Whether mainDeckSize is an exact requirement (true) or a minimum (false). */
  readonly mainDeckSizeIsExact: boolean;
  /** Max copies of a single card allowed, or null when unrestricted. */
  readonly maxCopiesPerCard: number | null;
  /** How many domains a deck's Legend/pool may draw from. */
  readonly domainCount: number;
  /** Whether a Legend must be selected before the deck can be legal. */
  readonly legendRequired: boolean;
  readonly battlefieldCount: number;
  readonly runeDeckSize: number;
}

export const FORMAT_RULES: Record<DeckFormat, FormatRules> = {
  Constructed: {
    format: 'Constructed',
    label: 'Constructed',
    description: 'Tournament-standard format built from your own collection.',
    mainDeckSize: 40,
    mainDeckSizeIsExact: true,
    maxCopiesPerCard: 3,
    domainCount: 2,
    legendRequired: true,
    battlefieldCount: 3,
    runeDeckSize: 12,
  },
  Sealed: {
    format: 'Sealed',
    label: 'Sealed',
    description: 'Build from a fixed pool of sealed product using up to three domains.',
    mainDeckSize: 40,
    mainDeckSizeIsExact: false,
    maxCopiesPerCard: null,
    domainCount: 3,
    legendRequired: false,
    battlefieldCount: 3,
    runeDeckSize: 12,
  },
  Draft: {
    format: 'Draft',
    label: 'Draft',
    description: 'Build from cards drafted pack-by-pack using up to three domains.',
    mainDeckSize: 20,
    mainDeckSizeIsExact: false,
    maxCopiesPerCard: null,
    domainCount: 3,
    legendRequired: false,
    battlefieldCount: 3,
    runeDeckSize: 12,
  },
};

export const DECK_FORMATS: DeckFormat[] = ['Constructed', 'Draft', 'Sealed'];
