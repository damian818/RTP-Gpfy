import { Project, StageStandard, TeamMember } from '../types';
import { supabase } from '../lib/supabase';
import { MOCK_TEAM, MOCK_PROJECTS, MOCK_MATRIX } from '../data/mock';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[] }> {
    try {
      console.log('Fetching state from Supabase (id: 1)...');
      const { data, error, status } = await supabase
        .from('app_state')
        .select('team, projects, matrix')
        .eq('id', 1)
        .maybeSingle();

      if (error) {
        console.error('Supabase GET error:', error);
        console.log('Falling back to mock data due to API error.');
        return { team: MOCK_TEAM, projects: MOCK_PROJECTS, matrix: MOCK_MATRIX };
      }

      if (!data) {
        console.log('No data found in Supabase (Status:', status, '). Initializing with mock data.');
        return { team: MOCK_TEAM, projects: MOCK_PROJECTS, matrix: MOCK_MATRIX };
      }

      console.log('Data successfully loaded from Supabase.');
      return {
        team: data.team || [],
        projects: data.projects || [],
        matrix: data.matrix || []
      };
    } catch (error) {
      console.error('Unexpected error in getData:', error);
      return { team: MOCK_TEAM, projects: MOCK_PROJECTS, matrix: MOCK_MATRIX };
    }
  },

  async saveData(team: TeamMember[], projects: Project[], matrix: StageStandard[]): Promise<boolean> {
    try {
      console.log('Attempting to save state to Supabase (upsert id: 1)...');
      
      const payload = { 
        id: 1, 
        team, 
        projects, 
        matrix,
        updated_at: new Date().toISOString()
      };

      const { data, error, status, statusText } = await supabase
        .from('app_state')
        .upsert(payload, { onConflict: 'id' });

      if (error) {
        console.error('Supabase SAVE error:', {
          code: error.code,
          message: error.message,
          details: error.details,
          hint: error.hint,
          status,
          statusText
        });
        throw error;
      }

      console.log('Supabase SAVE successful (Status:', status, ')');
      return true;
    } catch (error) {
      console.error('Critical failure in saveData:', error);
      throw error;
    }
  }
};
