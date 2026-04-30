import { Project, StageStandard, TeamMember } from '../types';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[] }> {
    const res = await fetch('/api/data');
    if (!res.ok) throw new Error('Failed to fetch data');
    const data = await res.json();
    return data;
  },

  async saveData(team: TeamMember[], projects: Project[], matrix: StageStandard[]): Promise<boolean> {
    const res = await fetch('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ team, projects, matrix }),
    });
    if (!res.ok) throw new Error('Failed to save data');
    const result = await res.json();
    return result.success;
  }
};
