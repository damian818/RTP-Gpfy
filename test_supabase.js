import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
dotenv.config();
const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY);
async function test() {
  const { error } = await supabase.from('app_state').upsert({ id: 2, projects: [], team: [], matrix: [], history: [{ description: '{"test":"json"}' }] }, { onConflict: 'id' });
  console.log('Upsert id: 2 error:', error);
  const { data } = await supabase.from('app_state').select('*').eq('id', 2).single();
  console.log('Data:', data);
}
test();
