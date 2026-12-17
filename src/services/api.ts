import { Project, StageStandard, TeamMember, AssignmentChange, UserSettings } from '../types';
import { supabase } from '../lib/supabase';

type StateSnapshot = {
  team: TeamMember[];
  projects: Project[];
  matrix: StageStandard[];
  history: AssignmentChange[];
};

// What this tab last loaded from (or pushed to) the database. Used to tell which
// rows this tab really changed, so a save never replaces rows edited elsewhere.
let baseline: StateSnapshot | null = null;

const cloneSnapshot = (snapshot: StateSnapshot): StateSnapshot => JSON.parse(JSON.stringify(snapshot));

const indexById = (rows: any[]): Map<string, any> =>
  new Map((rows || []).map((row: any) => [String(row.id), row]));

const toSnapshot = (data: any): StateSnapshot => ({
  team: data.team || [],
  projects: data.projects || [],
  matrix: data.matrix || [],
  history: data.history || []
});

const readLocalSnapshot = (): StateSnapshot => {
  try {
    const local = localStorage.getItem('gappify_app_state');
    if (local) return toSnapshot(JSON.parse(local));
  } catch (e) {}
  return { team: [], projects: [], matrix: [], history: [] };
};

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[] }> {
    try {
      const { data, error } = await supabase
        .from('app_state')
        .select('*')
        .eq('id', 1)
        .maybeSingle();

      if (error || !data) {
        // Fallback to localStorage. This copy can be hours old, so it becomes the
        // baseline: a later save merges against the database instead of replacing it.
        const cached = readLocalSnapshot();
        baseline = cached;
        return cached;
      }

      const loaded = toSnapshot(data);
      baseline = loaded;
      return loaded;
    } catch (error) {
      const cached = readLocalSnapshot();
      baseline = cached;
      return cached;
    }
  },

  async saveData(team: TeamMember[], projects: Project[], matrix: StageStandard[], history: AssignmentChange[]): Promise<boolean> {
    const payload: StateSnapshot = { team, projects, matrix, history };

    try {
      localStorage.setItem('gappify_app_state', JSON.stringify(payload));
    } catch (e) {}

    if (!baseline) {
      // Nothing was loaded in this tab, so there is no way to know which rows are
      // ours. Refuse to write instead of overwriting every project.
      throw new Error('Save skipped: tracker state was not loaded in this tab');
    }

    const baseProjects = indexById(baseline.projects);
    const localProjects = indexById(projects);

    const dirtyIds = new Set<string>();
    localProjects.forEach((row: any, id: string) => {
      const before = baseProjects.get(id);
      if (!before || JSON.stringify(before) !== JSON.stringify(row)) dirtyIds.add(id);
    });

    const deletedIds = new Set<string>();
    baseProjects.forEach((_row: any, id: string) => {
      if (!localProjects.has(id)) deletedIds.add(id);
    });

    const teamChanged = JSON.stringify(baseline.team) !== JSON.stringify(team);
    const matrixChanged = JSON.stringify(baseline.matrix) !== JSON.stringify(matrix);
    const historyChanged = JSON.stringify(baseline.history) !== JSON.stringify(history);

    if (dirtyIds.size === 0 && deletedIds.size === 0 && !teamChanged && !matrixChanged && !historyChanged) {
      return true;
    }

    // Read the current row first: rows this tab did not touch keep the value that is
    // already in the database, even when this tab still has an older copy of them.
    const { data: current, error: readError } = await supabase
      .from('app_state')
      .select('projects,team,matrix,history')
      .eq('id', 1)
      .maybeSingle();

    if (readError) {
      throw readError;
    }

    const serverProjects: any[] = Array.isArray(current?.projects) ? current!.projects : [];
    const serverProjectsById = indexById(serverProjects);

    const mergedProjects: any[] = [];
    serverProjects.forEach((row: any) => {
      if (deletedIds.has(String(row.id))) return;
      mergedProjects.push(dirtyIds.has(String(row.id)) ? localProjects.get(String(row.id)) : row);
    });
    localProjects.forEach((row: any, id: string) => {
      if (!serverProjectsById.has(id) && dirtyIds.has(id)) mergedProjects.push(row);
    });

    const mergedTeam = teamChanged || !Array.isArray(current?.team) ? team : current!.team;
    const mergedMatrix = matrixChanged || !Array.isArray(current?.matrix) ? matrix : current!.matrix;

    let mergedHistory: AssignmentChange[] = historyChanged || !Array.isArray(current?.history) ? history : current!.history;
    if (historyChanged && Array.isArray(current?.history)) {
      const localHistoryIds = new Set((history || []).map(entry => entry.id));
      mergedHistory = [...(history || [])];
      current!.history.forEach((entry: any) => {
        if (!localHistoryIds.has(entry.id)) mergedHistory.push(entry);
      });
      mergedHistory.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    }

    const { error } = await supabase
      .from('app_state')
      .upsert({
        id: 1,
        team: mergedTeam,
        projects: mergedProjects,
        matrix: mergedMatrix,
        history: mergedHistory,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });

    if (error) {
      throw error;
    }

    // What this tab just pushed becomes the new baseline, so the next save only sends
    // the rows edited after this point.
    baseline = cloneSnapshot(payload);
    return true;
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
