import { createBrowserClient } from "@supabase/ssr";

let cachedClient: ReturnType<typeof createBrowserClient> | null = null;

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && cachedClient) {
      try { cachedClient.auth.startAutoRefresh(); } catch (e) {}
    } else if (document.visibilityState === 'hidden' && cachedClient) {
      try { cachedClient.auth.stopAutoRefresh(); } catch (e) {}
    }
  });
}

export function createClient() {
  if (cachedClient) return cachedClient;

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

  if (!supabaseUrl || !supabaseAnonKey) {
    if (typeof window !== 'undefined') {
      console.error("Missing Supabase environment variables. Check .env.local");
    }
    return createBrowserClient('https://placeholder.supabase.co', 'placeholder-key');
  }

  cachedClient = createBrowserClient(supabaseUrl, supabaseAnonKey);
  return cachedClient;
}
