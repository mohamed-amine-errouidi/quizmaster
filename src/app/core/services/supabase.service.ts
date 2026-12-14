import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import type { SupabaseClient } from '@supabase/supabase-js';

@Injectable({providedIn: 'root'})
export class SupabaseService {
  private readonly document = inject(DOCUMENT);
  private connection?: Promise<SupabaseClient | null>;

  client(): Promise<SupabaseClient | null> {
    return this.connection ??= this.connect();
  }

  private async connect(): Promise<SupabaseClient | null> {
    try {
      const response = await fetch(new URL('assets/runtime-config.json', this.document.baseURI), {signal: AbortSignal.timeout(10000)});
      if (!response.ok) return null;
      const {url, key} = await response.json() as {url?: string; key?: string};
      if (!url || !key) return null;
      const {createClient} = await import('@supabase/supabase-js');
      return createClient(url, key, {
        auth: {flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}
      });
    } catch {
      return null;
    }
  }

  async required(): Promise<SupabaseClient> {
    const client = await this.client();
    if (!client) throw new Error('supabaseUnavailable');
    return client;
  }

  async rpc<T>(name: string, args?: Record<string, unknown>): Promise<T> {
    const {data, error} = await (await this.required()).rpc(name, args).abortSignal(AbortSignal.timeout(15000));
    if (error) throw error;
    return data as T;
  }
}
