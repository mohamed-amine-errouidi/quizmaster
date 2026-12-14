import type { Routes } from '@angular/router';
import { authGuard, roleGuard } from './core/guards/auth.guard';

const auth = () => import('./features/auth/auth.component').then(m => m.AuthComponent);
const professor = () => import('./features/professor/professor.component').then(m => m.ProfessorComponent);
const editor = () => import('./features/creer-quiz/creer-quiz.component').then(m => m.CreerQuizComponent);
const report = () => import('./features/professor/report.component').then(m => m.ProfessorReportComponent);
const student = () => import('./features/student/student.component').then(m => m.StudentComponent);
const studentResults = () => import('./features/student/student-results.component').then(m => m.StudentResultsComponent);

export const routes: Routes = [
  {path: '', pathMatch: 'full', loadComponent: () => import('./features/accueil/accueil.component').then(m => m.AccueilComponent)},
  {path: 'login', loadComponent: auth},
  {path: 'register', loadComponent: auth},
  {path: 'forgot-password', loadComponent: auth},
  {path: 'reset-password', loadComponent: auth},
  {
    path: 'professor', canActivate: [authGuard], canActivateChild: [roleGuard('professor')],
    children: [
      {path: '', pathMatch: 'full', redirectTo: 'dashboard'},
      {path: 'dashboard', loadComponent: professor},
      {path: 'quizzes', loadComponent: professor},
      {path: 'quizzes/create', loadComponent: editor},
      {path: 'quizzes/:id/edit', loadComponent: editor},
      {path: 'exams', loadComponent: () => import('./features/professor/exams.component').then(m => m.ProfessorExamsComponent)},
      {path: 'students', loadComponent: report},
      {path: 'results', loadComponent: report},
    ]
  },
  {
    path: 'student', canActivate: [authGuard], canActivateChild: [roleGuard('student')],
    children: [
      {path: '', pathMatch: 'full', redirectTo: 'dashboard'},
      {path: 'dashboard', loadComponent: student},
      {path: 'quizzes', loadComponent: student},
      {path: 'exams', loadComponent: student},
      {path: 'exam/:id', loadChildren: () => import('./features/student/exam.routes').then(m => m.examRoutes)},
      {path: 'results', loadComponent: studentResults},
      {path: 'history', loadComponent: studentResults},
    ]
  },
  {path: 'creer', redirectTo: 'professor/quizzes/create'},
  {path: 'catalogue', canActivate: [authGuard], loadComponent: () => import('./features/catalogue/catalogue.component').then(m => m.CatalogueComponent)},
  {path: 'quiz/:id', canActivate: [authGuard], loadComponent: () => import('./features/passage-quiz/passage-quiz.component').then(m => m.PassageQuizComponent)},
  {path: 'resultats/:id', canActivate: [authGuard], loadComponent: () => import('./features/resultats/resultats.component').then(m => m.ResultatsComponent)},
  {path: 'historique', canActivate: [authGuard], loadComponent: () => import('./features/historique/historique.component').then(m => m.HistoriqueComponent)},
  {path: '**', redirectTo: ''}
];
