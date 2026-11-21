import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * ============================================================================
 * Supabase 接続設定（無料枠ハイブリッド・オンライン基盤）
 * ----------------------------------------------------------------------------
 * 下記の SUPABASE_URL / SUPABASE_ANON_KEY にプロジェクトの値を貼り付けるか、
 * 環境変数 VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY を設定すると、
 * 本格的なクラウドプロフィール・フレンド・Realtime Presence・自動マッチングが
 * 自動で有効になります。
 *
 * 未設定またはオフライン時は、自動的にローカルゲストモード＆AIボット戦
 * （およびPeerJSコード対戦）へ安全にフォールバックします。
 * ============================================================================
 */
export const SUPABASE_URL: string =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://qqskreitufdtrjoxllpk.supabase.co';

export const SUPABASE_ANON_KEY: string =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'sb_publishable_6X9LlT8J6qnWxDgGiu72SA_Rq5wMDvd';

export function isSupabaseConfigured(): boolean {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return false;
  if (
    SUPABASE_URL.includes('ここに') ||
    SUPABASE_ANON_KEY.includes('ここに') ||
    SUPABASE_URL === 'YOUR_SUPABASE_URL' ||
    SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY'
  ) {
    return false;
  }
  try {
    const parsed = new URL(SUPABASE_URL);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

let cachedClient: SupabaseClient | null = null;
let supabaseUnavailable = false;

export function markSupabaseUnavailable(): void {
  supabaseUnavailable = true;
}

export function isSupabaseActive(): boolean {
  return isSupabaseConfigured() && !supabaseUnavailable;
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
