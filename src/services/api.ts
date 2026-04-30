import { Project, StageStandard, TeamMember, AssignmentChange } from '../types';
import { supabase } from '../lib/supabase';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[] }> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('team, projects, matrix, history')
        .eq('id', 1)
        .maybeSingle();

      if (error) {
        console.error('Supabase fetch error:', error);
        return { team: [], projects: [], matrix: [], history: [] };
      }

      if (!data) {
        return { team: [], projects: [], matrix: [], history: [] };
      }

      return {
        team: data.team || [],
        projects: data.projects || [],
        matrix: data.matrix || [],
        history: data.history || []
      };
    } catch (error) {
      console.error('API Error:', error);
      return { team: [], projects: [], matrix: [], history: [] };
    }
  },

  async saveData(team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[]): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('app_state')
        .upsert({ 
          id: 1, 
          team, 
          projects, 
          matrix,
          history,
          updated_at: new Date().toISOString()
        }, { onConflict: 'id' });

      if (error) {
        console.error('Supabase Save Error:', error);
        throw error;
      }
      return true;
    } catch (error) {
      console.error('Save API Error:', error);
      throw error;
    }
  }
};
