import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * ============================================================================
 * Supabase 接続設定（無料枠ハイブリッド・オンライン基盤）
 * ----------------------------------------------------------------------------
 * 環境変数 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY が未設定の静的ホスティング
 * 環境（Cloudflare Pages 等）でも確実にオンライン接続できるよう、本番プロジェクトの
 * URL と Publishable (Anon) Key をコード内のフォールバック値として直接保持します。
 * ============================================================================
 */
export const FALLBACK_SUPABASE_URL = 'https://qqskreitufdtrjoxllpk.supabase.co';
export const FALLBACK_SUPABASE_ANON_KEY = 'sb_publishable_6X9LlT8J6qnWxDgGiu72SA_Rq5wMDvd';

function resolveEnvValue(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (
    !trimmed ||
    trimmed.includes('ここに') ||
    trimmed === 'YOUR_SUPABASE_URL' ||
    trimmed === 'YOUR_SUPABASE_ANON_KEY'
  ) {
    return '';
  }
  return trimmed;
}

const envMeta =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env as Record<string, unknown>)
    : {};

export const SUPABASE_URL: string =
  resolveEnvValue(envMeta.VITE_SUPABASE_URL) || FALLBACK_SUPABASE_URL;

export const SUPABASE_ANON_KEY: string =
  resolveEnvValue(envMeta.VITE_SUPABASE_ANON_KEY) || FALLBACK_SUPABASE_ANON_KEY;

export function isSupabaseConfigured(): boolean {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return false;
  try {
    const parsed = new URL(SUPABASE_URL);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

let cachedClient: SupabaseClient | null = null;
let supabaseUnavailable = false;
let dbTablesUnavailable = false;

export function markSupabaseUnavailable(): void {
  supabaseUnavailable = true;
}

export function markSupabaseDbTablesUnavailable(): void {
  dbTablesUnavailable = true;
}

export function isSupabaseDbTablesAvailable(): boolean {
  return isSupabaseActive() && !dbTablesUnavailable;
}

export function isSupabaseActive(): boolean {
  if (!isSupabaseConfigured() || supabaseUnavailable) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  return true;
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseActive()) return null;
  if (!cachedClient) {
    try {
      cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
        },
        realtime: {
          params: {
            eventsPerSecond: 10,
          },
        },
      });
    } catch {
      supabaseUnavailable = true;
      return null;
    }
  }
  return cachedClient;
}
