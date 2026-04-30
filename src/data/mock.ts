import { Project, StageStandard, TeamMember } from '../types';
import { subWeeks } from 'date-fns';

const today = new Date();

export const MOCK_TEAM: TeamMember[] = [
  { id: 'u1', name: 'Ron Villanueva', roles: ['FA'], isActive: true },
  { id: 'u2', name: 'Adam Abad', roles: ['FA'], isActive: true },
  { id: 'u3', name: 'Mike F', roles: ['PM'], isActive: true },
  { id: 'u4', name: 'Jeff', roles: ['PM', 'FA'], isActive: true },
];

export const MOCK_MATRIX: StageStandard[] = [
  { id: 'm1', stageName: 'Initial', clientSize: 'Mid-Market', expectedHoursPM: 1, expectedHoursFA: 1, avgDurationWeeks: 1 },
  { id: 'm2', stageName: 'Initial', clientSize: 'Enterprise', expectedHoursPM: 2, expectedHoursFA: 3, avgDurationWeeks: 1 },
  
  { id: 'm3', stageName: 'GPFY Integration', clientSize: 'Mid-Market', expectedHoursPM: 0.5, expectedHoursFA: 0.5, avgDurationWeeks: 1 },
  { id: 'm4', stageName: 'GPFY Integration', clientSize: 'Enterprise', expectedHoursPM: 1, expectedHoursFA: 1, avgDurationWeeks: 1 },
  
  { id: 'm5', stageName: 'Customer Integration', clientSize: 'Mid-Market', expectedHoursPM: 1, expectedHoursFA: 1, avgDurationWeeks: 2 },
  { id: 'm6', stageName: 'Customer Integration', clientSize: 'Enterprise', expectedHoursPM: 2, expectedHoursFA: 2, avgDurationWeeks: 2 },
  
  { id: 'm7', stageName: 'Mixed Integration', clientSize: 'Mid-Market', expectedHoursPM: 1, expectedHoursFA: 1, avgDurationWeeks: 2 },
  { id: 'm8', stageName: 'Mixed Integration', clientSize: 'Enterprise', expectedHoursPM: 2, expectedHoursFA: 2, avgDurationWeeks: 2 },
  
  { id: 'm9', stageName: 'Working Session', clientSize: 'Mid-Market', expectedHoursPM: 2, expectedHoursFA: 3, avgDurationWeeks: 2 },
  { id: 'm10', stageName: 'Working Session', clientSize: 'Enterprise', expectedHoursPM: 4, expectedHoursFA: 8, avgDurationWeeks: 2 },
  
  { id: 'm11', stageName: 'Pre Go-Live', clientSize: 'Mid-Market', expectedHoursPM: 1, expectedHoursFA: 1, avgDurationWeeks: 1 },
  { id: 'm12', stageName: 'Pre Go-Live', clientSize: 'Enterprise', expectedHoursPM: 2, expectedHoursFA: 2, avgDurationWeeks: 1 },
  
  { id: 'm13', stageName: 'Soft Go-Live', clientSize: 'Mid-Market', expectedHoursPM: 1, expectedHoursFA: 1, avgDurationWeeks: 2 },
  { id: 'm14', stageName: 'Soft Go-Live', clientSize: 'Enterprise', expectedHoursPM: 2, expectedHoursFA: 2, avgDurationWeeks: 2 },
];

// Helper to generate a past date string
const pastDate = (weeksAgo: number) => subWeeks(today, weeksAgo).toISOString();

export const MOCK_PROJECTS: Project[] = [
  { id: 'p1', name: 'Proofpoint', pmId: 'u3', faId: 'u1', clientSize: 'Mid-Market', stage: 'Pre Go-Live', stageStartDate: pastDate(3), integrationType: 'Mixed Integration' },
  { id: 'p2', name: 'Aveanna', pmId: 'u3', faId: 'u1', clientSize: 'Enterprise', stage: 'Working Session', stageStartDate: pastDate(0), integrationType: 'Mixed Integration' },
  { id: 'p3', name: 'Workiva', pmId: 'u4', faId: 'u1', clientSize: 'Mid-Market', stage: 'Soft Go-Live', stageStartDate: pastDate(12), integrationType: 'Mixed Integration' },
  { id: 'p4', name: 'Nkarta', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'On Hold', stageStartDate: pastDate(0), integrationType: 'Mixed Integration' },
  { id: 'p5', name: '2U', pmId: 'u4', faId: 'u1', clientSize: 'Enterprise', stage: 'Mixed Integration', stageStartDate: pastDate(2), integrationType: 'Mixed Integration' },
  { id: 'p6', name: 'Greendot (QP)', pmId: 'u3', faId: 'u1', clientSize: 'Enterprise', stage: 'Pre Go-Live', stageStartDate: pastDate(2), integrationType: 'Mixed Integration' },
  { id: 'p7', name: 'Apollo', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'Pre Go-Live', stageStartDate: pastDate(8), integrationType: 'Mixed Integration' },
  { id: 'p8', name: 'Melinta', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'Working Session', stageStartDate: pastDate(16), integrationType: 'Mixed Integration' },
  { id: 'p9', name: 'Rigel', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'Working Session', stageStartDate: pastDate(16), integrationType: 'Mixed Integration' },
  { id: 'p10', name: 'Yext (QP)', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'On Hold', stageStartDate: pastDate(0), integrationType: 'Mixed Integration' },
  { id: 'p11', name: 'Puma (QP)', pmId: 'u3', faId: 'u1', clientSize: 'Mid-Market', stage: 'Soft Go-Live', stageStartDate: pastDate(4), integrationType: 'Mixed Integration' },
  { id: 'p12', name: 'Sumitomo', pmId: 'u3', faId: 'u1', clientSize: 'Enterprise', stage: 'On Hold', stageStartDate: pastDate(0), integrationType: 'Mixed Integration' },
  { id: 'p13', name: 'Cvent', pmId: 'u4', faId: 'u4', clientSize: 'Mid-Market', stage: 'Mixed Integration', stageStartDate: pastDate(3), integrationType: 'Mixed Integration' },
  { id: 'p14', name: 'Corcept (QP)', pmId: 'u4', faId: 'u2', clientSize: 'Mid-Market', stage: 'Soft Go-Live', stageStartDate: pastDate(4), integrationType: 'Mixed Integration' },
  { id: 'p15', name: 'DiscMedicine', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'On Hold', stageStartDate: pastDate(0), integrationType: 'Mixed Integration' },
  { id: 'p16', name: 'Wave Life', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'GPFY Integration', stageStartDate: pastDate(12), integrationType: 'GPFY Integration' },
  { id: 'p17', name: 'Clear Street', pmId: 'u4', faId: 'u2', clientSize: 'Mid-Market', stage: 'Soft Go-Live', stageStartDate: pastDate(8), integrationType: 'Mixed Integration' },
  { id: 'p18', name: 'Latch (QP)', pmId: 'u3', faId: 'u2', clientSize: 'Mid-Market', stage: 'GPFY Integration', stageStartDate: pastDate(2), integrationType: 'GPFY Integration' },
  { id: 'p19', name: 'Avalara', pmId: 'u4', faId: 'u1', clientSize: 'Enterprise', stage: 'Working Session', stageStartDate: pastDate(3), integrationType: 'Mixed Integration' },
  { id: 'p20', name: 'QP Evercommerce', pmId: 'u4', faId: 'u1', clientSize: 'Mid-Market', stage: 'Soft Go-Live', stageStartDate: pastDate(16), integrationType: 'Mixed Integration' },
  { id: 'p21', name: 'QP Remitly', pmId: 'u4', faId: 'u2', clientSize: 'Mid-Market', stage: 'GPFY Integration', stageStartDate: pastDate(4), integrationType: 'GPFY Integration' },
  { id: 'p22', name: 'BeOne', pmId: 'u4', faId: 'u2', clientSize: 'Enterprise', stage: 'Working Session', stageStartDate: pastDate(2), integrationType: 'Mixed Integration' },
  { id: 'p23', name: 'RealPage', pmId: 'u4', faId: 'u1', clientSize: 'Enterprise', stage: 'Soft Go-Live', stageStartDate: pastDate(16), integrationType: 'Mixed Integration' },
  { id: 'p24', name: 'Pinterest', pmId: 'u4', faId: 'u1', clientSize: 'Enterprise', stage: 'Customer Integration', stageStartDate: pastDate(4), integrationType: 'Customer Integration' },
  { id: 'p25', name: 'Standardbio', pmId: 'u3', faId: 'u4', clientSize: 'Mid-Market', stage: 'Working Session', stageStartDate: pastDate(20), integrationType: 'Mixed Integration' },
];
