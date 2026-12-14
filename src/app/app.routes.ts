import type { Routes } from '@angular/router';
export const routes: Routes = [
  {path: '', pathMatch: 'full', loadComponent: () => import('./features/accueil/accueil.component').then((m) => m.AccueilComponent)},
  {path: 'catalogue', loadComponent: () => import('./features/catalogue/catalogue.component').then((m) => m.CatalogueComponent)},
  {path: 'creer', loadComponent: () => import('./features/creer-quiz/creer-quiz.component').then((m) => m.CreerQuizComponent)},
  {path: 'quiz/:id', loadComponent: () => import('./features/passage-quiz/passage-quiz.component').then((m) => m.PassageQuizComponent)},
  {path: 'resultats/:id', loadComponent: () => import('./features/resultats/resultats.component').then((m) => m.ResultatsComponent)},
  {path: 'historique', loadComponent: () => import('./features/historique/historique.component').then((m) => m.HistoriqueComponent)},
  {path: '**', redirectTo: ''}
];
