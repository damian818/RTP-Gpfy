import { Project, StageStandard, TeamMember } from '../types';
import { supabase } from '../lib/supabase';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[] }> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 1)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No data yet, return defaults or empty
          return { team: [], projects: [], matrix: [] };
        }
        throw error;
      }

      return {
        team: data.team || [],
        projects: data.projects || [],
        matrix: data.matrix || []
      };
    } catch (error) {
      console.error('Error fetching from Supabase:', error);
      // Fallback to local if needed or just throw
      throw error;
    }
  },

  async saveData(team: TeamMember[], projects: Project[], matrix: StageStandard[]): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('app_state')
        .upsert({ 
          id: 1, 
          team, 
          projects, 
          matrix,
          updated_at: new Date().toISOString()
        });

      if (error) throw error;
      return true;
    } catch (error) {
      console.error('Error saving to Supabase:', error);
      throw error;
    }
  }
};
