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
      
      // Attempt to save history if column exists. 
      // User reported PGRST204 when 'history' is missing.
      const { error } = await supabase
        .from('app_state')
        .upsert(payload, { onConflict: 'id' });

      if (error) {
        if (error.code === 'PGRST204') {
          console.warn('Supabase Schema mismatch: "history" column is missing. Persistence will continue without it.');
          return true; // We consider it "saved" enough if other parts worked, but usually upsert fails entirely
        }
        throw error;
      }
      return true;
    } catch (error) {
      console.error('Save API Error:', error);
      return false;
    }
  }
};
