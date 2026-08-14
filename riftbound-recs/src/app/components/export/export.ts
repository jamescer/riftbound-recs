import { Component, computed, HostListener, input, output, signal } from '@angular/core';

export interface ExportEntry {
  name: string;
  quantity: number;
}

export interface ExportSection {
  label: string;
  entries: ExportEntry[];
}

type ExportTarget = 'plain' | 'moxfield' | 'tcgplayer';

interface ExportTargetOption {
  id: ExportTarget;
  label: string;
  hint: string;
}

const TARGETS: ExportTargetOption[] = [
  { id: 'plain', label: 'Plain text', hint: 'Grouped by section with headers.' },
  { id: 'moxfield', label: 'Moxfield', hint: 'Qty + name per line, sections as comments.' },
  { id: 'tcgplayer', label: 'TCGPlayer', hint: 'Flat "qty name" list for Mass Entry.' },
];

@Component({
  selector: 'app-export',
  templateUrl: './export.html',
  styleUrl: './export.scss',
})
export class ExportComponent {
  readonly deckName = input('Untitled Deck');
  readonly sections = input<ExportSection[]>([]);
  readonly closed = output<void>();

  protected readonly targets = TARGETS;
  protected readonly activeTarget = signal<ExportTarget>('plain');
  protected readonly copied = signal(false);

  protected readonly cardCount = computed(() =>
    this.sections().reduce(
      (sum, section) => sum + section.entries.reduce((s, e) => s + e.quantity, 0),
      0,
    ),
  );

  protected readonly exportText = computed(() => {
    switch (this.activeTarget()) {
      case 'moxfield':
        return this.formatCommented();
      case 'tcgplayer':
        return this.formatFlat();
      default:
        return this.formatPlain();
    }
  });

  protected selectTarget(target: ExportTarget): void {
    this.activeTarget.set(target);
    this.copied.set(false);
  }

  protected close(): void {
    this.closed.emit();
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close();
  }

  protected async copyToClipboard(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.exportText());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 1600);
    } catch {
      this.copied.set(false);
    }
  }

  protected download(): void {
    const slug = (this.deckName().trim() || 'riftbound-deck').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const blob = new Blob([this.exportText()], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${slug}-${this.activeTarget()}.txt`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private formatPlain(): string {
    const lines: string[] = [`// ${this.deckName() || 'Untitled Deck'}`, ''];
    for (const section of this.sections()) {
      if (!section.entries.length) {
        continue;
      }
      lines.push(`// ${section.label}`);
      for (const entry of section.entries) {
        lines.push(`${entry.quantity} ${entry.name}`);
      }
      lines.push('');
    }
    return lines.join('\n').trim();
  }

  private formatCommented(): string {
    const lines: string[] = [];
    for (const section of this.sections()) {
      if (!section.entries.length) {
        continue;
      }
      lines.push(`// ${section.label}`);
      for (const entry of section.entries) {
        lines.push(`${entry.quantity} ${entry.name}`);
      }
    }
    return lines.join('\n').trim();
  }

  private formatFlat(): string {
    const lines: string[] = [];
    for (const section of this.sections()) {
      for (const entry of section.entries) {
        lines.push(`${entry.quantity} ${entry.name}`);
      }
    }
    return lines.join('\n').trim();
  }
}
