import { type ApplicationConfig, inject, provideAppInitializer, provideZonelessChangeDetection } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, withComponentInputBinding, withInMemoryScrolling } from '@angular/router';
import { routes } from './app.routes';
import { QuizService } from './core/services/quiz.service';
import { I18nService } from './core/services/i18n.service';
export const appConfig: ApplicationConfig = { providers: [
  provideZonelessChangeDetection(), provideHttpClient(),
  provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({scrollPositionRestoration: 'top', anchorScrolling: 'enabled'})),
  provideAppInitializer(() => Promise.all([inject(I18nService).init(), inject(QuizService).init()]))
] };
