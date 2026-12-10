// Supabase project details (Supabase → Project Settings → API Keys).
// The publishable key is public by design; Row Level Security in schema.sql protects the data.
export const CONFIG = {
  SUPABASE_URL: 'https://hhskltmnvcfbjfhkvrap.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_cScxAYBm29l4QLipdZnloQ_HfQ1G5Be',
  // Public half of the nudge-alert key. The private half lives in Vercel as VAPID_PRIVATE_KEY.
  VAPID_PUBLIC: 'BMx_hFNYNf7vWY5HdXjuGDYPjEBMa5QEeZ3zh4OZ3a2MZj8cEf_jHprowcxZZtnFw2W584mMroAHlCpxOFBAMoE',
};
