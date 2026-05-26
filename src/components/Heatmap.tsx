import React, { useState } from 'react';
import { Project, TeamMemberForecast, TeamMember, BackupPlan } from '../types';
import { ChevronDown, ChevronRight, ChevronLeft, Umbrella } from 'lucide-react';
import { cn } from '../lib/utils';
import { addWeeks, isWithinInterval, parseISO, startOfDay, endOfDay, isSameDay, startOfWeek, endOfWeek, areIntervalsOverlapping } from 'date-fns';

interface HeatmapProps {
  forecasts: TeamMemberForecast[];
  maxCapacity: number;
  onUpdateProject?: (project: Project) => void;
  teamMembers: TeamMember[];
  selectedWeekIndex: number;
  onWeekChange: (index: number) => void;
  isManager?: boolean;
  currentMemberId?: string;
  backupPlans?: BackupPlan[];
}

export function Heatmap({ forecasts, maxCapacity, onUpdateProject, teamMembers, selectedWeekIndex, onWeekChange, isManager = false, currentMemberId, backupPlans = [] }: HeatmapProps) {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  const toggleRow = (id: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const forecastWeeksCount = forecasts[0]?.aggregatedForecast.length ?? 0;

  const handlePrev = () => onWeekChange(Math.max(0, selectedWeekIndex - 1));
  const handleNext = () => onWeekChange(Math.min(forecastWeeksCount, selectedWeekIndex + 1));

  return (
    <div className="w-full bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm text-sm overflow-hidden transition-colors duration-200">
      <div className="p-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/50">
        <h2 className="text-sm font-bold text-slate-800 dark:text-slate-300 uppercase tracking-widest">Team Capacity Heatmap</h2>
      </div>
      <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
        <table className="w-full text-left border-collapse relative">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-sm">
            <tr className="text-slate-600 dark:text-slate-400 uppercase font-bold text-xs tracking-wide">
              <th className="p-3 w-10 text-center"></th>
              <th className="p-3 w-52">Team Member</th>
              <th className="p-3 w-28">Projects</th>
              <th className="p-3 w-28">ENT / MM</th>
              <th className="p-3 whitespace-nowrap bg-cyan-500/5">
                <div className="flex items-center gap-2 justify-center">
                  <button onClick={handlePrev} disabled={selectedWeekIndex === 0} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent" title="Previous Week">
                    <ChevronLeft size={14} />
                  </button>
                  <span className="w-24 text-center font-black text-cyan-600 dark:text-cyan-400 uppercase">
                    {Number(selectedWeekIndex) === 0 ? 'Current Week' : `Week ${selectedWeekIndex}`}
                  </span>
                  <button onClick={handleNext} disabled={selectedWeekIndex === forecastWeeksCount} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent" title="Next Week">
                    <ChevronRight size={14} />
                  </button>
                </div>
              </th>
              <th className="p-3 w-28">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-slate-700 dark:text-slate-200">
            {forecasts.map(member => {
              const weekHours = selectedWeekIndex === 0 ? member.currentTotalHours : (member.aggregatedForecast[selectedWeekIndex]?.hours ?? 0);
              const isOver = weekHours > maxCapacity;
              const currentWeekDate = addWeeks(new Date(), selectedWeekIndex);
              
              const activeBackupPlan = backupPlans.find(plan => {
                if (plan.outOfOfficeMemberId !== member.id && !(plan.createdBy === member.id && !plan.outOfOfficeMemberId)) return false;
                if (!plan.startDate || !plan.endDate) return false;
                const planStart = startOfDay(parseISO(plan.startDate));
                const planEnd = endOfDay(parseISO(plan.endDate));
                const weekStart = startOfWeek(currentWeekDate, { weekStartsOn: 1 });
                const weekEnd = endOfWeek(currentWeekDate, { weekStartsOn: 1 });
                
                return areIntervalsOverlapping(
                  { start: planStart, end: planEnd },
                  { start: weekStart, end: weekEnd }
                );
              });

              return (
                <React.Fragment key={member.id}>
                  {/* Parent Row */}
                  <tr 
                    className={cn(
                      "hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer relative", 
                      expandedRows.has(member.id) && "bg-cyan-50 dark:bg-cyan-900/10",
                      activeBackupPlan && "bg-amber-50/50 dark:bg-amber-900/10"
                    )}
                    onClick={() => toggleRow(member.id)}
                  >
                    <td className="p-3 text-slate-500 text-center relative z-10">
                      {expandedRows.has(member.id) ? <ChevronDown size={14} className="mx-auto" /> : <ChevronRight size={14} className="mx-auto" />}
                    </td>
                    <td className="p-3 relative z-10">
                      <div className="flex flex-col">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">{member.name}</span>
                          {activeBackupPlan && (
                            <div className="flex items-center justify-center p-1 bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 rounded-full" title="Active Backup Plan">
                              <Umbrella size={12} strokeWidth={3} />
                            </div>
                          )}
                        </div>
                        <div className="flex gap-1 mt-0.5">
                          {member.roles.map(role => (
                            <span key={role} className={cn(
                              "text-[8px] px-1 py-0.5 rounded font-bold uppercase tracking-tighter shadow-sm",
                              role === 'PM' ? "bg-cyan-100 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800" : 
                              "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800"
                            )}>
                              {role}
                            </span>
                          ))}
                        </div>
                      </div>
                    </td>
                    <td className="p-3">{member.activeProjectsCount}</td>
                    <td className="p-3"><span className="text-cyan-600 dark:text-cyan-400 font-mono">{member.enterpriseCount}</span> / <span className="text-slate-500 font-mono">{member.midMarketCount}</span></td>
                    <td className="p-3 whitespace-nowrap bg-cyan-500/[0.02]">
                      <div className="flex flex-col items-center">
                         <span className={cn("font-mono text-base", isOver ? "text-rose-600 dark:text-rose-400 font-black" : "text-slate-800 dark:text-slate-200")}>{weekHours}h</span>
                         {selectedWeekIndex === 0 && member.roles.length > 1 && (
                           <div className="flex gap-2 text-[9px] font-bold font-mono text-slate-500">
                             <span className="text-cyan-600">{member.currentPMHours}p</span>
                             <span className="text-indigo-600">{member.currentFAHours}f</span>
                           </div>
                         )}
                         {selectedWeekIndex > 0 && (
                           <span className="text-[9px] text-slate-400 font-medium">Forecasted</span>
                         )}
                      </div>
                    </td>
                    <td className="p-3">
                      {isOver ? (
                         <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-widest bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 animate-pulse">
                           OVER LOAD
                         </span>
                      ) : (
                         <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-widest bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                           NOMINAL
                         </span>
                      )}
                    </td>
                  </tr>

                  {/* Drill-down Rows */}
                  {expandedRows.has(member.id) && (
                    <tr className="bg-slate-50 dark:bg-slate-900/30">
                      <td colSpan={6} className="p-0">
                        <div className="pl-12 pr-4 py-3">
                          <table className="w-full text-left text-xs bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm dark:shadow-[0_4_12px_rgba(0,0,0,0.5)]">
                            <thead>
                              <tr className="bg-slate-100 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 uppercase font-bold text-[10px] tracking-wide">
                                <th className="p-2 text-center">Role</th>
                                <th className="p-2">Project Name</th>
                                <th className="p-2">Size</th>
                                <th className="p-2">Current Stage</th>
                                <th className="p-2 whitespace-nowrap">Integration Type</th>
                                <th className="p-2">Wks In</th>
                                <th className="p-2">Hours</th>
                                {onUpdateProject && <th className="p-2">Reassign PM / FA</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/30 text-slate-700 dark:text-slate-300">
                              {member.projects.length === 0 ? (
                                 <tr><td colSpan={8} className="p-3 text-center text-slate-400 dark:text-slate-500 italic">No active projects assigned.</td></tr>
                              ) : member.projects.map(proj => {
                                const projWeekHours = selectedWeekIndex === 0 ? proj.currentHours : (proj.forecast[selectedWeekIndex]?.hours ?? 0);
                                return (
                                <tr key={proj.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                  <td className="p-2 text-center">
                                    <div className="flex justify-center gap-1">
                                      {proj.pmId === member.id && <span className="text-[8px] bg-cyan-100 dark:bg-cyan-900/50 text-cyan-700 dark:text-cyan-400 px-1 rounded font-black border border-cyan-200 dark:border-cyan-800">PM</span>}
                                      {proj.faId === member.id && <span className="text-[8px] bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-400 px-1 rounded font-black border border-indigo-200 dark:border-indigo-800">FA</span>}
                                    </div>
                                  </td>
                                  <td className="p-2">
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-semibold text-slate-800 dark:text-slate-200">{proj.name}</span>
                                      {(proj.isQuickProject || proj.name.toUpperCase().includes('(QP)')) && (
                                        <span className="text-[8px] bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 px-1 py-0.5 rounded font-black uppercase tracking-tighter" title="Quick Project">
                                          QP
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                  <td className="p-2">
                                    <span className={cn("text-[10px] uppercase font-mono font-bold", proj.clientSize === 'Enterprise' ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-300')}>
                                      {proj.clientSize === 'Enterprise' ? 'ENT' : 'MM'}
                                    </span>
                                  </td>
                                  <td className="p-2 font-medium">
                                    <span className={cn(
                                      "px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wide",
                                      proj.stage === 'Completed' ? "bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" :
                                      proj.stage === 'On Hold' ? "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300" :
                                      "bg-cyan-50 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-400 border border-cyan-100 dark:border-cyan-800/50"
                                    )}>
                                      {proj.stage || 'Not Set'}
                                    </span>
                                  </td>
                                  <td className="p-2">
                                    {(onUpdateProject && (isManager || proj.pmId === currentMemberId || proj.faId === currentMemberId)) ? (
                                      <select 
                                        value={proj.integrationType} 
                                        onChange={(e) => onUpdateProject({ ...proj, integrationType: e.target.value as any })}
                                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <option value="GPFY Integration">GPFY Integration</option>
                                        <option value="Customer Integration">Customer Integration</option>
                                        <option value="Mixed Integration">Mixed Integration</option>
                                      </select>
                                    ) : <span className="text-slate-600 dark:text-slate-400 font-medium">{proj.integrationType}</span>}
                                  </td>
                                  <td className={cn("p-2 font-mono", proj.weeksInStage > 3 ? "text-rose-600 dark:text-rose-400 font-bold" : "text-emerald-600 dark:text-emerald-400")}>{proj.weeksInStage}</td>
                                  <td className="p-2 font-mono text-slate-500 dark:text-slate-400">{projWeekHours}h</td>
                                  {onUpdateProject && (
                                    <td className="p-2 flex items-center gap-1.5">
                                      <select 
                                        value={proj.pmId} 
                                        onChange={(e) => onUpdateProject({ ...proj, pmId: e.target.value })}
                                        disabled={!isManager && proj.pmId !== currentMemberId && proj.faId !== currentMemberId}
                                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                        onClick={(e) => e.stopPropagation()}
                                        title="PM"
                                      >
                                        {teamMembers.filter(t => t.roles.includes('PM')).map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                                      </select>
                                      <select 
                                        value={proj.faId} 
                                        onChange={(e) => onUpdateProject({ ...proj, faId: e.target.value })}
                                        disabled={!isManager && proj.pmId !== currentMemberId && proj.faId !== currentMemberId}
                                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-1.5 py-0.5 text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500 disabled:opacity-50 disabled:cursor-not-allowed"
                                        onClick={(e) => e.stopPropagation()}
                                        title="FA"
                                      >
                                        {teamMembers.filter(t => t.roles.includes('FA')).map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                                      </select>
                                    </td>
                                  )}
                                </tr>
                              )})}
                            </tbody>
                          </table>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}