import { createClient } from '@supabase/supabase-js';
const url=import.meta.env.VITE_SUPABASE_URL as string|undefined;
const key=import.meta.env.VITE_SUPABASE_ANON_KEY as string|undefined;
export const supabase=url&&key&&!key.includes('YOUR_SUPABASE')?createClient(url,key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}}):null;
export type Profile={user_id:string;display_name:string|null;avatar_url:string|null;university_domain:string;university_name:string;is_active:boolean};
export type ChatMessage={id:string;conversation_id:string;sender_id:string;recipient_id:string;body:string;created_at:string};
