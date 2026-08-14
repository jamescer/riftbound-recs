import { Component, computed, HostListener, input, output, signal } from '@angular/core';
import type { Card } from '../../models';
import { CardPillsComponent } from '../card-pills/card-pills';

@Component({
  selector: 'app-card-detail-modal',
  imports: [CardPillsComponent],
  templateUrl: './card-detail-modal.html',
  styleUrl: './card-detail-modal.scss',
})
export class CardDetailModalComponent {
  readonly card = input.required<Card>();
  readonly closed = output<void>();

  // Optional deck-builder controls — only shown when showDeckControls is true
  readonly showDeckControls = input(false);
  readonly quantity = input(0);
  readonly canAdd = input(true);
  readonly addClicked = output<void>();
  readonly removeClicked = output<void>();

  protected readonly fallbackImage = 'https://placehold.co/320x420/0f172a/ffffff?text=Riftbound+Card';
  protected readonly imageFailed = signal(false);
  protected readonly imageLoaded = signal(false);

  protected readonly imageSrc = computed(() =>
    this.imageFailed() || !this.card().imageUrl ? this.fallbackImage : this.card().imageUrl!,
  );

  protected readonly hasAbilities = computed(() => (this.card().abilities?.length ?? 0) > 0);

  protected close(): void {
    this.closed.emit();
  }

  protected onImageError(): void {
    this.imageFailed.set(true);
    this.imageLoaded.set(true);
  }

  protected onImageLoad(): void {
    this.imageLoaded.set(true);
  }

  @HostListener('document:keydown.escape')
  protected onEscape(): void {
    this.close();
  }
}
