import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { cards } from 'riftbound-tools';
import { RiftboundCardComponent } from '../../components/riftbound-card/riftbound-card';

@Component({
  selector: 'app-home',
  imports: [RouterLink, RiftboundCardComponent],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  protected readonly cardCount = cards.length;
  protected readonly setCount = new Set(cards.map((card) => card.set)).size;
  protected readonly featuredCards = cards.slice(0, 4);
}
