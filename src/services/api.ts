import { Project, StageStandard, TeamMember, AssignmentChange, UserSettings } from '../types';
import { supabase } from '../lib/supabase';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[] }> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (error || !data) {
        // Fallback to localStorage
        const local = localStorage.getItem('gappify_app_state');
        if (local) {
          return JSON.parse(local);
        }
        return { team: [], projects: [], matrix: [], history: [] };
      }

      return {
        team: data.team || [],
        projects: data.projects || [],
        matrix: data.matrix || [],
        history: data.history || []
      };
    } catch (error) {
      const local = localStorage.getItem('gappify_app_state');
      if (local) {
        try {
          return JSON.parse(local);
        } catch (e) {}
      }
      return { team: [], projects: [], matrix: [], history: [] };
    }
  },

  async saveData(team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[]): Promise<boolean> {
    const payload = { team, projects, matrix, history };
    try {
      localStorage.setItem('gappify_app_state', JSON.stringify(payload));
      
      const dbPayload: any = { 
        id: 1, 
        team, 
        projects, 
        matrix,
        history,
        updated_at: new Date().toISOString()
      };
      
      await supabase
        .from('app_state')
        .upsert(dbPayload, { onConflict: 'id' });

      return true;
    } catch (error) {
      // localStorage save already succeeded
      return true;
    }
  },

  async getUserSettings(email: string): Promise<UserSettings | null> {
    try {
      const { data, error } = await supabase
        .from('user_settings')
        .select('settings')
        .eq('email', email.toLowerCase())
        .maybeSingle();
      
      if (error || !data) {
        const local = localStorage.getItem(`user_settings_${email.toLowerCase()}`);
        return local ? JSON.parse(local) : null;
      }
      return data?.settings || null;
    } catch (error) {
      const local = localStorage.getItem(`user_settings_${email.toLowerCase()}`);
      return local ? JSON.parse(local) : null;
    }
  },

  async saveUserSettings(email: string, settings: UserSettings): Promise<boolean> {
    try {
      localStorage.setItem(`user_settings_${email.toLowerCase()}`, JSON.stringify(settings));
      await supabase
        .from('user_settings')
        .upsert({ 
          email: email.toLowerCase(), 
          settings,
          updated_at: new Date().toISOString() 
        }, { onConflict: 'email' });
      return true;
    } catch (error) {
      return true;
    }
  },

  async getGlobalSettings(): Promise<UserSettings | null> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 2)
        .maybeSingle();
      
      if (error || !data || !data.projects || data.projects.length === 0) {
        const local = localStorage.getItem('global_settings');
        return local ? JSON.parse(local) : null;
      }
      
      return data.projects[0] as unknown as UserSettings;
    } catch (err) {
      const local = localStorage.getItem('global_settings');
      return local ? JSON.parse(local) : null;
    }
  },

  async saveGlobalSettings(settings: UserSettings): Promise<boolean> {
    try {
      localStorage.setItem('global_settings', JSON.stringify(settings));
      const payload: any = { 
        id: 2, 
        projects: [settings], 
        updated_at: new Date().toISOString()
      };
      await supabase
        .from('app_state')
        .upsert(payload, { onConflict: 'id' });
      return true;
    } catch (err) {
      return true;
    }
  },

  async getBackupPlans(): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 3)
        .maybeSingle();

      if (error || !data || !data.projects || !Array.isArray(data.projects)) {
        const local = localStorage.getItem('gappify_backup_plans');
        return local ? JSON.parse(local) : [];
      }

      return data.projects;
    } catch (err) {
      const local = localStorage.getItem('gappify_backup_plans');
      return local ? JSON.parse(local) : [];
    }
  },

  async saveBackupPlans(plans: any[]): Promise<boolean> {
    try {
      localStorage.setItem('gappify_backup_plans', JSON.stringify(plans));
      const payload: any = { 
        id: 3, 
        projects: plans, 
        updated_at: new Date().toISOString()
      };
      await supabase
        .from('app_state')
        .upsert(payload, { onConflict: 'id' });
      return true;
    } catch (err) {
      return true;
    }
  }
};
