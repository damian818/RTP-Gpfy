import { Project, StageStandard, TeamMember } from '../types';
import { supabase } from '../lib/supabase';
import { MOCK_TEAM, MOCK_PROJECTS, MOCK_MATRIX } from '../data/mock';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[] }> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('team, projects, matrix')
        .eq('id', 1)
        .maybeSingle();

      if (error) {
        console.error('Supabase fetch error, using local mock data:', error);
        return { team: MOCK_TEAM, projects: MOCK_PROJECTS, matrix: MOCK_MATRIX };
      }

      if (!data) {
        return { team: MOCK_TEAM, projects: MOCK_PROJECTS, matrix: MOCK_MATRIX };
      }

      return {
        team: data.team || [],
        projects: data.projects || [],
        matrix: data.matrix || []
      };
    } catch (error) {
      console.error('API Error (Falling back to mock):', error);
      return { team: MOCK_TEAM, projects: MOCK_PROJECTS, matrix: MOCK_MATRIX };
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
