import { DOCUMENT } from '@angular/common';
import { inject, Injectable, signal } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import type { Role } from '../access';
import { SupabaseService } from './supabase.service';

export interface Profile { id: string; display_name: string; role: Role; }

@Injectable({providedIn: 'root'})
export class AuthService {
  private readonly document = inject(DOCUMENT);
  private readonly supabase = inject(SupabaseService);
  private readonly currentProfile = signal<Profile | null>(null);
  readonly profile = this.currentProfile.asReadonly();
  readonly recovering = signal(false);
  readonly ready = this.initialize();
  private revision = 0;
  private pending?: {id: string; request: Promise<void>};

  private async initialize(): Promise<void> {
    const client = await this.supabase.client();
    if (!client) return;
    await new Promise<void>(resolve => {
      client.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') this.rememberRecovery(session?.user.id);
        if (event === 'SIGNED_OUT') this.rememberRecovery();
        // Supabase invokes this callback while holding its auth lock.
        setTimeout(() => {
          void this.refresh(session).finally(() => {
            if (event === 'INITIAL_SESSION') resolve();
          });
        });
      });
    });
  }

  private rememberRecovery(userId?: string): void {
    this.recovering.set(!!userId);
    try {
      if (userId) sessionStorage.setItem('quizmaster.recovery', userId);
      else sessionStorage.removeItem('quizmaster.recovery');
    } catch { /* The current page still retains the recovery state. */ }
  }

  private refresh(session: Session | null): Promise<void> {
    if (!session) {
      this.pending = undefined;
      ++this.revision;
      this.currentProfile.set(null);
      return Promise.resolve();
    }
    const id = session.user.id;
    if (this.pending?.id === id) return this.pending.request;
    if (this.currentProfile()?.id !== id) this.currentProfile.set(null);
    const revision = ++this.revision;
    const request = this.loadProfile(id, revision).finally(() => {
      if (revision === this.revision) this.pending = undefined;
    });
    this.pending = {id, request};
    return request;
  }

  private async loadProfile(id: string, revision: number): Promise<void> {
    try {
      if (sessionStorage.getItem('quizmaster.recovery') === id) this.recovering.set(true);
    } catch { /* Browser storage may be unavailable. */ }
    try {
      const client = await this.supabase.required();
      const {data: {user}, error: authError} = await client.auth.getUser();
      if (revision !== this.revision) return;
      if (authError || !user?.email_confirmed_at || user.id !== id) {
        this.currentProfile.set(null);
        return;
      }
      const {data, error} = await client.from('profiles').select('id,display_name,role').eq('id', id)
        .abortSignal(AbortSignal.timeout(10000)).single();
      if (revision !== this.revision) return;
      this.currentProfile.set(!error && (data?.role === 'student' || data?.role === 'professor') ? data as Profile : null);
    } catch {
      if (revision === this.revision) this.currentProfile.set(null);
    }
  }

  private redirect(path: string): string {
    return new URL(path, this.document.baseURI).href;
  }

  async login(email: string, password: string): Promise<void> {
    const {data, error} = await (await this.supabase.required()).auth.signInWithPassword({email, password});
    if (error) throw error;
    // Wait for a verified database profile before routing, independently of the auth event.
    await this.refresh(data.session);
    if (!this.profile()) throw new Error('profileUnavailable');
  }

  async register(email: string, password: string, displayName: string): Promise<void> {
    const client = await this.supabase.required();
    const {data, error} = await client.auth.signUp({email, password,
      options: {emailRedirectTo: this.redirect('/login'), data: {display_name: displayName}}});
    if (data.session) {
      await client.auth.signOut();
      throw new Error('signupConfigError');
    }
    if (error) throw error;
  }

  async requestReset(email: string): Promise<void> {
    const {error} = await (await this.supabase.required()).auth.resetPasswordForEmail(email, {
      redirectTo: this.redirect('/reset-password')
    });
    if (error) throw error;
  }

  async updatePassword(password: string): Promise<void> {
    if (!this.recovering()) throw new Error('recoveryMissing');
    const {error} = await (await this.supabase.required()).auth.updateUser({password});
    if (error) throw error;
    await this.logout();
  }

  async logout(): Promise<void> {
    const {error} = await (await this.supabase.required()).auth.signOut({scope: 'local'});
    if (error) throw error;
    this.rememberRecovery();
    await this.refresh(null);
  }
}
