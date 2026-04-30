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
        // Double check if there are ANY records in the table - helps debug if ID is different
        const { data: allRecords, error: listError } = await supabase.from('app_state').select('id').limit(5);
        if (!listError && allRecords && allRecords.length > 0) {
          console.log('Found records with these IDs:', allRecords.map(r => r.id).join(', '));
        } else {
          console.log('Confirmed: No records found in app_state table.');
        }
        return { team: [], projects: [], matrix: [], history: [] };
      }

      console.log('Fields available in record:', Object.keys(data).join(', '));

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
      const payload = { 
        id: 1, 
        team, 
        projects, 
        matrix,
        history,
        updated_at: new Date().toISOString()
      };
      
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
