import { DOCUMENT } from '@angular/common';
import { Component, effect, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { dashboard } from './core/access';
import { AuthService } from './core/services/auth.service';
import { errorKey } from './core/ui-errors';
import { I18nService } from './core/services/i18n.service';
import { QuizService } from './core/services/quiz.service';
import { LangueSelectorComponent } from './shared/components/langue-selector/langue-selector.component';
@Component({selector: 'app-root', standalone: true, imports: [RouterOutlet, RouterLink, RouterLinkActive, LangueSelectorComponent], templateUrl: './app.component.html', styleUrl: './app.component.scss'})
export class AppComponent {
  readonly i = inject(I18nService); readonly quizzes = inject(QuizService);
  private readonly document = inject(DOCUMENT);
  readonly auth = inject(AuthService);
  readonly dashboard = dashboard;
  readonly authIssue = signal('');
  readonly signingOut = signal(false);
  private readonly router = inject(Router);
  readonly dark = signal(this.savedTheme());
  private savedTheme(): boolean { try { return localStorage.getItem('quizmaster.theme') === 'dark'; } catch { return false; } }
  async logout(): Promise<void> {
    this.signingOut.set(true);
    this.authIssue.set('');
    try {
      await this.auth.logout();
      await this.router.navigateByUrl('/login');
    } catch (error) {
      this.authIssue.set(errorKey(error));
    } finally {
      this.signingOut.set(false);
    }
  }
  constructor() {
    let previousId: string | undefined;
    effect(() => {
      const profile = this.auth.profile();
      const recovery = this.auth.recovering();
      const url = this.router.url;
      const location = url.split(/[?#]/, 1)[0];
      const publicRoute = ['/', '/login', '/register', '/forgot-password', '/reset-password'].includes(location);
      if (recovery && !url.startsWith('/reset-password')) {
        void this.router.navigateByUrl('/reset-password');
      } else if (previousId && !profile && !this.signingOut() && !publicRoute) {
        void this.router.navigateByUrl('/login');
      } else if (profile && ((url.startsWith('/professor') && profile.role !== 'professor')
        || (url.startsWith('/student') && profile.role !== 'student'))) {
        void this.router.navigateByUrl(dashboard(profile.role));
      }
      previousId = profile?.id;
    });
    effect(() => { this.document.documentElement.classList.toggle('dark', this.dark()); try { localStorage.setItem('quizmaster.theme', this.dark() ? 'dark' : 'light'); } catch { /* Preferences are optional. */ } }); }
}
