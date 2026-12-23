import { createClient } from '@supabase/supabase-js'

// Клиент создаётся при обращении, а не при импорте:
// так сборка не падает, если переменные ещё не настроены
export function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

  return url && key ? createClient(url, key) : null
}
