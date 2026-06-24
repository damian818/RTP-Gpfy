export type ClientSize = 'Enterprise' | 'Mid-Market';
export type IntegrationType = 'GPFY Integration' | 'Customer Integration' | 'Mixed Integration';
export type StageName = string;

export type Role = 'PM' | 'FA' | 'customer';
export type AdminRole = 'System Manager' | 'System User';

export interface TeamMember {
  id: string;
  name: string;
  email?: string;
  roles: Role[];
  adminRole?: AdminRole;
  isActive: boolean;
  gChatUserId?: string;
  jiraName?: string; // Matching JIRA Name
  accessibleProjects?: string[]; // Project IDs/names that this customer user can access
}

export interface UserSettings {
  defaultActiveOnly: boolean;
  defaultMyProjectsOnly: boolean;
  theme: 'light' | 'dark' | 'system';
  forecastWeeks: number;
  maxCapacity: number;
  sandboxMode: boolean;
  gChatWebhookUrl?: string;
  nudgeWebhookUrl?: string;
  massiveNudgeWebhookUrl?: string;
  victoryWebhookUrl?: string;
  churnWebhookUrl?: string;
  staleDays: number;
  nudgeTemplate: string;
  massiveNudgeTemplate: string;
  victoryTemplate: string;
  churnTemplate: string;
  jiraAutoSyncOnLoad?: boolean;
  jiraRiskFieldOverride?: string;
  jiraSizeFieldOverride?: string;
}

export interface AssignmentChange {
  id: string;
  projectId: string;
  field: 'pmId' | 'faId' | 'stage';
  oldValue: string;
  newValue: string;
  updatedAt: string;
  updatedBy: string; // User email or "System"
}

export type RiskLevel = 'Low' | 'Medium' | 'High' | 'N/A';

export interface ProjectLogEntry {
  type: 'RiskLevel' | 'CurrentSituation';
  oldValue: string;
  newValue: string;
  reason?: string;
  updatedAt: string;
  updatedBy?: string;
}

export interface Project {
  id: string;
  name: string;
  isQuickProject?: boolean;
  pmId: string;
  faId: string;
  clientSize: ClientSize;
  stage: StageName;
  projectStartDate?: string; // ISO string
  stageStartDate: string; // ISO string
  integrationType: IntegrationType;
  riskLevel?: RiskLevel;
  currentSituation?: string;
  jiraKey?: string; // e.g. PROJ-101
  jiraSyncDetails?: JiraSyncDetails;
  logs?: ProjectLogEntry[];
  isChurned?: boolean;
  isCompleted?: boolean;
  isOnHold?: boolean;
  preChurnStage?: StageName;
  preHoldStage?: StageName;
  preCompleteStage?: StageName;
  history?: {
    stage: StageName;
    startedAt: string;
    completedAt?: string;
    updatedBy?: string;
  }[];
  domains?: string;
}

export interface JiraSyncDetails {
  key: string;
  status: string;         // e.g. "To Do", "In Progress", "Blocked", "Done", "On Hold"
  assigneeName?: string;  // e.g. "John Doe"
  projectManager?: string; // customfield Project Manager
  functionalAnalyst?: string; // customfield Functional Analyst
  summary?: string;       // Jira ticket title
  priority?: string;      // e.g. "High", "Medium", "Low", "N/A"
  dueDate?: string;       // ISO String / string
  lastSyncedAt: string;   // ISO String
  isMocked?: boolean;
  url?: string;           // Direct link to Jira issue
  risk?: string;          // customfield Risk Custom Field
  marketSegment?: string; // customfield Market Segment Custom Field
  created?: string;       // Jira ticket creation date
}

export interface StageStandard {
  id: string;
  stageName: StageName;
  clientSize: ClientSize;
  expectedHoursPM: number;
  expectedHoursFA: number;
  avgDurationWeeks: number;
  jiraStatus?: string; // Mapped JIRA status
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

export interface CoverageComment {
  id: string;
  text: string;
  authorId: string;
  authorEmail: string;
  authorName: string;
  createdAt: string; // ISO format
}

export interface BackupCoverage {
  id: string;
  projectId: string;
  backupPmId?: string;
  backupFaId?: string;
  actionRequired: string;
  returnComments?: string;
  comments?: CoverageComment[];
}

export interface BackupPlan {
  id: string;
  startDate: string;
  endDate: string;
  createdBy: string;
  outOfOfficeMemberId?: string;
  coverages: BackupCoverage[];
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
