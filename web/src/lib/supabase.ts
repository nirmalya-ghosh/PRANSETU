import { createClient } from '@supabase/supabase-js';

export interface InitialAuthCallback {
  accessToken: string | null;
  refreshToken: string | null;
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  hadHash: boolean;
}

function captureInitialAuthCallback(): InitialAuthCallback {
  if (typeof window === 'undefined') {
    return {
      accessToken: null,
      refreshToken: null,
      code: null,
      tokenHash: null,
      type: null,
      error: null,
      errorCode: null,
      errorDescription: null,
      hadHash: false,
    };
  }
  const search = new URLSearchParams(window.location.search);
  const rawHash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hash = new URLSearchParams(rawHash);
  const pick = (k: string) => hash.get(k) || search.get(k) || null;
  return {
    accessToken: pick('access_token'),
    refreshToken: pick('refresh_token'),
    code: pick('code'),
    tokenHash: pick('token_hash'),
    type: pick('type'),
    error: pick('error'),
    errorCode: pick('error_code'),
    errorDescription: pick('error_description'),
    hadHash: rawHash.length > 0,
  };
}

// Snapshot URL auth callback params BEFORE createClient parses and clears window.location.hash
export const initialAuthCallback: InitialAuthCallback = captureInitialAuthCallback();

const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() ||
  'https://jdgypmmixkzamzcqdewk.supabase.co';

const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpkZ3lwbW1peGt6YW16Y3FkZXdrIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODczMjc5NTQsImV4cCI6MjEwMjkwMzk1NH0.M_BS1bOQZ_PxblmX7zY5RJeyU6FB8kmISymHvfMityI';

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase URL or Anon Key. Please check your .env file.');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey);
