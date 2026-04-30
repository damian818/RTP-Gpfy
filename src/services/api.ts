import { Project, StageStandard, TeamMember } from '../types';
import { MOCK_TEAM, MOCK_PROJECTS, MOCK_MATRIX } from '../data/mock';

export const api = {
  async getData(): Promise<{ team: TeamMember[], projects: Project[], matrix: StageStandard[] }> {
    try {
      const res = await fetch('/api/data');
      if (!res.ok) throw new Error('Failed to fetch from server');
      const data = await res.json();
      
      // If there is no data at all (brand new), return mocks
      if (!data.team && !data.projects && !data.matrix) {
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
      const res = await fetch('/api/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ team, projects, matrix }),
      });
      
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.error('Save API failure details:', {
          status: res.status,
          statusText: res.statusText,
          errData
        });
        const errorMessage = errData.error || errData.message || `Server error (${res.status}): ${res.statusText}`;
        throw new Error(errorMessage);
      }
      
      const result = await res.json();
      return result.success;
    } catch (error) {
      console.error('Save API Error:', error);
      throw error;
    }
  }
};
