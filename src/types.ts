export type ClientSize = 'Enterprise' | 'Mid-Market';
export type IntegrationType = 'GPFY Integration' | 'Customer Integration' | 'Mixed Integration';
export type StageName = string;

export type Role = 'PM' | 'FA';

export interface TeamMember {
  id: string;
  name: string;
  roles: Role[];
}

export interface Project {
  id: string;
  name: string;
  pmId: string;
  faId: string;
  clientSize: ClientSize;
  stage: StageName;
  stageStartDate: string; // ISO string
  integrationType: IntegrationType;
  history?: {
    stage: StageName;
    startedAt: string;
    completedAt?: string;
  }[];
}

export interface StageStandard {
  id: string;
  stageName: StageName;
  clientSize: ClientSize;
  expectedHoursPM: number;
  expectedHoursFA: number;
  avgDurationWeeks: number;
}

export interface WeeklyForecast {
  weekIndex: number;
  dateStr: string; // e.g. "Oct 12"
  hours: number;
}

export interface ProjectForecast extends Project {
  weeksInStage: number;
  currentHours: number;
  currentPMHours: number;
  currentFAHours: number;
  forecast: WeeklyForecast[];
}

export interface TeamMemberForecast extends TeamMember {
  activeProjectsCount: number;
  enterpriseCount: number;
  midMarketCount: number;
  currentTotalHours: number;
  currentPMHours: number;
  currentFAHours: number;
  isOverCapacity: boolean;
  projects: ProjectForecast[];
  aggregatedForecast: WeeklyForecast[];
}
