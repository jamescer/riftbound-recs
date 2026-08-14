import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Home',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'library',
    title: 'Card Library',
    loadComponent: () => import('./pages/library/library').then((m) => m.Library),
  },
  {
    path: 'deck-builder',
    title: 'Deck Builder',
    loadComponent: () =>
      import('./components/deck-builder/deck-builder').then((m) => m.DeckBuilderComponent),
  },
  {
    path: '**',
    title: 'Page Not Found',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFoundComponent),
  },
];
