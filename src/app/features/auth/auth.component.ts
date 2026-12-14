import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { dashboard } from '../../core/access';
import { AuthService } from '../../core/services/auth.service';
import { I18nService } from '../../core/services/i18n.service';
import { errorKey } from '../../core/ui-errors';

type AuthPage = 'login' | 'register' | 'forgot-password' | 'reset-password';

@Component({
  selector: 'app-auth',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './auth.component.html'
})
export class AuthComponent {
  readonly i = inject(I18nService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly page = inject(ActivatedRoute).snapshot.routeConfig?.path as AuthPage;
  readonly loading = signal(true);
  readonly issue = signal('');
  readonly notice = signal('');
  readonly form = new FormGroup({
    email: new FormControl('', {nonNullable: true,
      validators: this.page === 'reset-password' ? [] : [Validators.required, Validators.email]}),
    password: new FormControl('', {nonNullable: true,
      validators: this.page === 'forgot-password' ? [] : [Validators.required, Validators.minLength(this.page === 'login' ? 1 : 8)]}),
    name: new FormControl('', {nonNullable: true, validators: this.page === 'register' ? [Validators.required, Validators.maxLength(100)] : []})
  });

  constructor() {
    void this.auth.ready.then(() => {
      this.loading.set(false);
      if (this.page !== 'reset-password') this.redirect();
    });
  }

  private redirect(): void {
    const profile = this.auth.profile();
    if (this.auth.recovering()) void this.router.navigateByUrl('/reset-password');
    else if (profile) void this.router.navigateByUrl(dashboard(profile.role));
  }

  async submit(): Promise<void> {
    if (this.loading() || this.form.invalid) return;
    const {email, password, name} = this.form.getRawValue();
    this.loading.set(true);
    this.issue.set('');
    this.notice.set('');
    try {
      switch (this.page) {
        case 'login':
          await this.auth.login(email.trim(), password);
          this.redirect();
          break;
        case 'register':
          await this.auth.register(email.trim(), password, name.trim());
          this.notice.set('verifyEmailSent');
          break;
        case 'forgot-password':
          await this.auth.requestReset(email.trim());
          this.notice.set('resetEmailSent');
          break;
        case 'reset-password':
          await this.auth.updatePassword(password);
          this.notice.set('passwordChanged');
          break;
      }
      this.form.controls.password.reset();
    } catch (error) {
      this.issue.set(errorKey(error));
    } finally {
      this.loading.set(false);
    }
  }
}
