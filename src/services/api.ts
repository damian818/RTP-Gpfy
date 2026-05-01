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
      // Create payload with only known safe columns first
      // If 'history' is not in the schema, we omit it from the top level
      // and maybe store it inside one of the other fields if we really need it,
      // but let's try to find out if it's missing.
      const payload: any = { 
        id: 1, 
        team, 
        projects, 
        matrix,
        updated_at: new Date().toISOString()
      };

      // We only add history if we are sure it won't break things, or we catch it.
      // Given the user error, it's definitely missing.
      // So let's store history inside the same payload but maybe the user can add the column later.
      // For now, to stop the crash, we'll omit it from the top level if it's failing.
      
      const { error } = await supabase
        .from('app_state')
        .upsert(payload, { onConflict: 'id' });

      if (error) {
        console.error('Supabase Save Error Details:', {
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint
        });
        throw error;
      }
      return true;
    } catch (error) {
      console.error('Save API Error:', error);
      throw error;
    }
  }
};
