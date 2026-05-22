import { differenceInCalendarWeeks, addWeeks, format } from 'date-fns';
import { Project, StageStandard, TeamMember, TeamMemberForecast, ProjectForecast, StageName, IntegrationType } from '../types';

const WORKFLOW: Record<string, string | ((proj: Project) => StageName)> = {
  'Initial': 'Working Session',
  'Working Session': (proj: Project) => proj.integrationType,
  'GPFY Integration': 'Pre Go-Live',
  'Customer Integration': 'Pre Go-Live',
  'Mixed Integration': 'Pre Go-Live',
  'Pre Go-Live': 'Soft Go-Live',
  'Soft Go-Live': 'Done',
  'Completed': '',
  'Done': '',
  'Churned': '',
  'On Hold': ''
};

export function calculateWeeksUntilStart(startDate: string, baselineDate: Date = new Date()): number {
  const start = new Date(startDate);
  return differenceInCalendarWeeks(start, baselineDate);
}

export function calculateWeeksInStage(startDate: string, baselineDate: Date = new Date()): number {
  const start = new Date(startDate);
  // Ensure we don't return negative weeks if date is slightly in the future due to timezone
  return Math.max(0, differenceInCalendarWeeks(baselineDate, start));
}

export function getCurrentStandard(matrix: StageStandard[], stage: StageName, size: string): StageStandard | undefined {
  return matrix.find(m => m.stageName === stage && m.clientSize === size);
}

export function getExpectedDuration(project: Project, stageName: string, matrix: StageStandard[]): number {
  const isQP = project.isQuickProject || project.name.toUpperCase().includes('(QP)');
  if (isQP) {
    const mmStd = matrix.find(m => m.stageName === stageName && m.clientSize === 'Mid-Market');
    if (mmStd) {
      return Math.round(0.5 * mmStd.avgDurationWeeks);
    }
  }
  const std = matrix.find(m => m.stageName === stageName && m.clientSize === project.clientSize);
  return std?.avgDurationWeeks || 0;
}

export function simulateProjectForecast(
  project: Project,
  matrix: StageStandard[],
  roleHoursFn: (std: StageStandard) => number,
  baselineDate: Date = new Date(),
  weeksToForecast: number = 5
): ProjectForecast['forecast'] {
  let currentStage = project.stage;
  const weeksUntilStart = calculateWeeksUntilStart(project.stageStartDate, baselineDate);
  const weeksInCurrentStage = calculateWeeksInStage(project.stageStartDate, baselineDate);
  const forecast: ProjectForecast['forecast'] = [];

  let remainingWeeksInStage = 0;
  const standard = getCurrentStandard(matrix, currentStage, project.clientSize);

  if (standard) {
    const avg = getExpectedDuration(project, currentStage, matrix);
    if (weeksInCurrentStage < avg) {
      remainingWeeksInStage = avg - weeksInCurrentStage;
    } else {
      // 50% Extension Rule: If delayed, add 50% of the accumulated delay time before transition
      const delay = weeksInCurrentStage - avg;
      remainingWeeksInStage = Math.ceil(delay * 0.5); // Round up to ensure at least some time if delayed
      if (remainingWeeksInStage === 0 && delay > 0) remainingWeeksInStage = 1; 
    }
  }

  for (let i = 0; i < weeksToForecast; i++) {
    const targetDate = addWeeks(baselineDate, i);
    const dateStr = format(targetDate, 'MMM d');

    if (weeksUntilStart > i) {
      forecast.push({ weekIndex: i, dateStr, hours: 0 });
      continue;
    }

    if (currentStage === 'Completed' || currentStage === 'On Hold' || currentStage === 'Done' || currentStage === 'Churned' || project.isChurned || project.isCompleted) {
      forecast.push({ weekIndex: i, dateStr, hours: 0 });
      continue;
    }

    const currentStd = getCurrentStandard(matrix, currentStage, project.clientSize);
    forecast.push({
      weekIndex: i,
      dateStr,
      hours: currentStd ? roleHoursFn(currentStd) : 0
    });

    remainingWeeksInStage--;

    // Transition Logic
    if (remainingWeeksInStage <= 0) {
      const nextStageResolver = WORKFLOW[currentStage];
      let nextStage: StageName | null = null;
      
      if (typeof nextStageResolver === 'function') {
        nextStage = nextStageResolver(project);
      } else if (typeof nextStageResolver === 'string' && nextStageResolver) {
        nextStage = nextStageResolver as StageName;
      } else {
        // Fallback: Transition to the next stage in the matrix sequentially
        const uniqueStages = Array.from(new Set(matrix.map(m => m.stageName)));
        const idx = uniqueStages.indexOf(currentStage);
        if (idx !== -1 && idx < uniqueStages.length - 1) {
          nextStage = uniqueStages[idx + 1];
        }
      }

      if (nextStage) {
        currentStage = nextStage;
        const nextStd = getCurrentStandard(matrix, currentStage, project.clientSize);
        remainingWeeksInStage = nextStd ? getExpectedDuration(project, currentStage, matrix) : 0;
      } else {
        currentStage = 'Completed';
      }
    }
  }

  return forecast;
}

export function generateTeamForecasts(
  members: TeamMember[],
  projects: Project[],
  matrix: StageStandard[],
  maxCapacity: number,
  baselineDate: Date = new Date(),
  weeksToForecast: number = 5
): TeamMemberForecast[] {
  return members.map(member => {
    const memberProjects = projects.filter(p => p.pmId === member.id || p.faId === member.id);
    
    const projectForecasts: ProjectForecast[] = memberProjects.map(proj => {
      const getRoleHours = (std: StageStandard | undefined) => {
        if (!std) return { pm: 0, fa: 0, total: 0 };
        const isPM = proj.pmId === member.id;
        const isFA = proj.faId === member.id;
        const pmHrs = isPM ? std.expectedHoursPM : 0;
        const faHrs = isFA ? std.expectedHoursFA : 0;
        return { pm: pmHrs, fa: faHrs, total: pmHrs + faHrs };
      };

      const weeksInStage = calculateWeeksInStage(proj.stageStartDate, baselineDate);
      const weeksUntilStart = calculateWeeksUntilStart(proj.stageStartDate, baselineDate);
      const standard = getCurrentStandard(matrix, proj.stage, proj.clientSize);
      
      const roleHours = getRoleHours(standard);

      const currentPMHours = (proj.stage === 'On Hold' || proj.stage === 'Completed' || proj.stage === 'Done' || proj.stage === 'Churned' || proj.isChurned || proj.isCompleted || weeksUntilStart > 0) 
        ? 0 
        : roleHours.pm;
      const currentFAHours = (proj.stage === 'On Hold' || proj.stage === 'Completed' || proj.stage === 'Done' || proj.stage === 'Churned' || proj.isChurned || proj.isCompleted || weeksUntilStart > 0) 
        ? 0 
        : roleHours.fa;
      const currentHours = currentPMHours + currentFAHours;
      
      const forecast = simulateProjectForecast(proj, matrix, (std) => getRoleHours(std).total, baselineDate, weeksToForecast);
      
      return {
        ...proj,
        weeksInStage,
        currentHours,
        currentPMHours,
        currentFAHours,
        forecast
      };
    });

    let enterpriseCount = 0;
    let midMarketCount = 0;
    let currentTotalHours = 0;
    let currentPMHoursTotal = 0;
    let currentFAHoursTotal = 0;
    let activeProjectsCount = 0;

    projectForecasts.forEach(p => {
      if (p.stage !== 'Completed' && p.stage !== 'On Hold' && p.stage !== 'Done' && p.stage !== 'Churned' && !p.isChurned && !p.isCompleted) {
        activeProjectsCount++;
        currentTotalHours += p.currentHours;
        currentPMHoursTotal += p.currentPMHours;
        currentFAHoursTotal += p.currentFAHours;
        if (p.clientSize === 'Enterprise') enterpriseCount++;
        if (p.clientSize === 'Mid-Market') midMarketCount++;
      }
    });

    // Aggregate Weekly Forecasts
    const aggregatedForecast: ProjectForecast['forecast'] = Array.from({ length: weeksToForecast }).map((_, i) => {
      const dateStr = projectForecasts.length > 0 && projectForecasts[0].forecast[i] 
        ? projectForecasts[0].forecast[i].dateStr 
        : format(addWeeks(baselineDate, i), 'MMM d');
        
      return {
        weekIndex: i,
        dateStr,
        hours: projectForecasts.reduce((sum, p) => sum + p.forecast[i].hours, 0)
      };
    });

    // Determine if over capacity in the current week, or any future forecasted week
    const isOverCapacity = currentTotalHours > maxCapacity || aggregatedForecast.some(f => f.hours > maxCapacity);

    return {
      ...member,
      activeProjectsCount,
      enterpriseCount,
      midMarketCount,
      currentTotalHours,
      currentPMHours: currentPMHoursTotal,
      currentFAHours: currentFAHoursTotal,
      isOverCapacity,
      projects: projectForecasts.sort((a, b) => b.currentHours - a.currentHours),
      aggregatedForecast
    };
  }).sort((a, b) => b.currentTotalHours - a.currentTotalHours);
}
