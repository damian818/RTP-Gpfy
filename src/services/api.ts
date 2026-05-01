import { Project, StageStandard, TeamMember, AssignmentChange } from '../types';
import { supabase } from '../lib/supabase';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[] }> {
    try {
      console.log('Fetching app state from Supabase...');
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (error) {
        console.error('Supabase fetch error:', error);
        return { team: [], projects: [], matrix: [], history: [] };
      }

      console.log('Supabase data received:', data ? 'Record found' : 'No record found (id=1)');
      
      if (!data) {
        return { team: [], projects: [], matrix: [], history: [] };
      }

      return {
        team: data.team || [],
        projects: data.projects || [],
        matrix: data.matrix || [],
        history: data.history || [] // Fallback if column missing in select * but usually it won't be if it's not in schema
      };
    } catch (error) {
      console.error('API Error:', error);
      return { team: [], projects: [], matrix: [], history: [] };
    }
  },

  async saveData(team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[]): Promise<boolean> {
    try {
      const payload: any = { 
        id: 1, 
        team, 
        projects, 
        matrix,
        updated_at: new Date().toISOString()
      };
      
      // We know from the error logs that 'history' column might be missing in your Supabase table.
      // We'll attempt the save, and if it fails due to the missing column (PGRST204), 
      // we'll try again WITHOUT the history field to ensure the rest of your app keeps working.
      
      let { error } = await supabase
        .from('app_state')
        .upsert({ ...payload, history }, { onConflict: 'id' });

      if (error && error.code === 'PGRST204') {
        console.warn('History column missing in Supabase, saving without history trail.');
        const { error: retryError } = await supabase
          .from('app_state')
          .upsert(payload, { onConflict: 'id' });
        error = retryError;
      }

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Save API Error:', error);
      return false;
    }
  }
};
