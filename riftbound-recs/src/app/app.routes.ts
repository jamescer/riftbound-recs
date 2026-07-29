import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'library',
    loadComponent: () => import('./pages/library/library').then((m) => m.Library),
  },
  {
    path: 'deck-builder',
    loadComponent: () =>
      import('./components/deck-builder/deck-builder').then((m) => m.DeckBuilderComponent),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
