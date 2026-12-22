import { createClient } from '@supabase/supabase-js';

// The URL and publishable key are public client configuration, not secrets.
// Environment variables can override these defaults on Cloudflare Pages or Vercel.
const url =
  import.meta.env.VITE_SUPABASE_URL ||
  'https://spudchtvutvydxddlqda.supabase.co';
const key =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_Q9ASeY3855WNFpK6iaiBtQ_z5u7Yu4l';

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export type Profile = {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  university_domain: string;
  university_name: string;
  is_active: boolean;
};
export type ChatMessage = {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
};
