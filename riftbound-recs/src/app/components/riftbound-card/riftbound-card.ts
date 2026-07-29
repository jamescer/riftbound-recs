import { Component, computed, input, signal } from '@angular/core';
import type { Card } from '../../models';
import { CardPillsComponent } from '../card-pills/card-pills';

@Component({
  selector: 'app-riftbound-card',
  imports: [CardPillsComponent],
  templateUrl: './riftbound-card.html',
  styleUrl: './riftbound-card.scss',
})
export class RiftboundCardComponent {
  readonly card = input.required<Card>();
  readonly hideText = input(false);
  readonly compact = input(false);
  readonly selected = input(false);

  protected readonly fallbackImage = 'https://placehold.co/320x420/0f172a/ffffff?text=Riftbound+Card';
  protected readonly imageFailed = signal(false);
  protected readonly imageLoaded = signal(false);

  protected readonly imageSrc = computed(() =>
    this.imageFailed() || !this.card().imageUrl ? this.fallbackImage : this.card().imageUrl!,
  );

  protected readonly keywords = computed<string[]>(() => this.card().keywords ?? []);

  protected onImageError(): void {
    this.imageFailed.set(true);
    this.imageLoaded.set(true);
  }

  protected onImageLoad(): void {
    this.imageLoaded.set(true);
  }
}
