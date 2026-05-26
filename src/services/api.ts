import { Project, StageStandard, TeamMember, AssignmentChange, UserSettings } from '../types';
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
        history: data.history || []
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
      
      let { error } = await supabase
        .from('app_state')
        .upsert({ ...payload, history }, { onConflict: 'id' });

      if (error && error.code === 'PGRST204') {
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
  },

  async getUserSettings(email: string): Promise<UserSettings | null> {
    try {
      const { data, error } = await supabase
        .from('user_settings')
        .select('settings')
        .eq('email', email.toLowerCase())
        .maybeSingle();
      
      if (error) {
        if (error.code === 'PGRST205') {
          console.warn('user_settings table not found, defaulting to null');
          return null;
        }
        throw error;
      }
      return data?.settings || null;
    } catch (error) {
      console.error('Fetch Settings Error:', error);
      return null;
    }
  },

  async saveUserSettings(email: string, settings: UserSettings): Promise<boolean> {
    try {
      const { error } = await supabase
        .from('user_settings')
        .upsert({ 
          email: email.toLowerCase(), 
          settings,
          updated_at: new Date().toISOString() 
        }, { onConflict: 'email' });
      
      if (error) {
        if (error.code === 'PGRST205') {
          console.warn('user_settings table not found, cannot save');
          return false;
        }
        throw error;
      }
      return true;
    } catch (error) {
      console.error('Save Settings Error:', error);
      return false;
    }
  },

  async getGlobalSettings(): Promise<UserSettings | null> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 2)
        .maybeSingle();
      
      if (error) throw error;
      
      if (data && data.projects && data.projects.length > 0) {
        return data.projects[0] as unknown as UserSettings;
      }
      return null;
    } catch (err) {
      console.error('Fetch Global Settings Error:', err);
      return null;
    }
  },

  async saveGlobalSettings(settings: UserSettings): Promise<boolean> {
    try {
      const payload: any = { 
        id: 2, 
        projects: [settings], 
        updated_at: new Date().toISOString()
      };
      
      let { error } = await supabase
        .from('app_state')
        .upsert(payload, { onConflict: 'id' });

      if (error && error.code === 'PGRST204') {
        const { error: retryError } = await supabase
          .from('app_state')
          .upsert(payload, { onConflict: 'id' });
        error = retryError;
      }

      if (error) throw error;
      return true;
    } catch (err) {
      console.error('Save Global Settings Error:', err);
      return false;
    }
  },

  async getBackupPlans(): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 3)
        .maybeSingle();

      if (error) throw error;

      if (data && data.projects && Array.isArray(data.projects)) {
        return data.projects;
      }
      return [];
    } catch (err) {
      console.error('Fetch Backup Plans Error:', err);
      return [];
    }
  },

  async saveBackupPlans(plans: any[]): Promise<boolean> {
    try {
      const payload: any = { 
        id: 3, 
        projects: plans, 
        updated_at: new Date().toISOString()
      };

      let { error } = await supabase
        .from('app_state')
        .upsert(payload, { onConflict: 'id' });

      if (error && error.code === 'PGRST204') {
        const { error: retryError } = await supabase
          .from('app_state')
          .upsert(payload, { onConflict: 'id' });
        error = retryError;
      }

      if (error) throw error;
      return true;
    } catch (err) {
      console.error('Save Backup Plans Error:', err);
      return false;
    }
  }
};
