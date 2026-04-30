import { Project, StageStandard, TeamMember } from '../types';
import { supabase } from '../lib/supabase';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[] }> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('team, projects, matrix')
        .eq('id', 1)
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        console.log('No data found in Supabase for id: 1. Returning empty state.');
        return { team: [], projects: [], matrix: [] };
      }

      return {
        team: data.team || [],
        projects: data.projects || [],
        matrix: data.matrix || []
      };
    } catch (error) {
      console.error('Detailed Supabase Error:', error);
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
