import React, { useState } from 'react';
import { Project, TeamMemberForecast, TeamMember } from '../types';
import { ChevronDown, ChevronRight, ChevronLeft, AlertCircle, CheckCircle2 } from 'lucide-react';
import { cn } from '../lib/utils';

interface HeatmapProps {
  forecasts: TeamMemberForecast[];
  maxCapacity: number;
  onUpdateProject?: (project: Project) => void;
  teamMembers: TeamMember[];
}

export function Heatmap({ forecasts, maxCapacity, onUpdateProject, teamMembers }: HeatmapProps) {
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [weekIndex, setWeekIndex] = useState(0);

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

  const handlePrev = () => setWeekIndex(Math.max(0, weekIndex - 1));
  const handleNext = () => setWeekIndex(Math.min(forecastWeeksCount, weekIndex + 1));

  return (
    <div className="w-full bg-white dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm text-base overflow-hidden transition-colors duration-200">
      <div className="p-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800/50">
        <h2 className="text-base font-bold text-slate-800 dark:text-slate-300 uppercase tracking-widest">Team Capacity Heatmap</h2>
      </div>
      <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
        <table className="w-full text-left border-collapse relative">
          <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 shadow-sm">
            <tr className="text-slate-600 dark:text-slate-400 uppercase font-bold text-sm tracking-wide">
              <th className="p-4 w-12 text-center"></th>
              <th className="p-4 w-60">Team Member</th>
              <th className="p-4 w-32">Projects</th>
              <th className="p-4 w-32">ENT / MM</th>
              <th className="p-4 whitespace-nowrap">
                <div className="flex items-center gap-3">
                  <button onClick={handlePrev} disabled={weekIndex === 0} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent" title="Previous Week">
                    <ChevronLeft size={16} />
                  </button>
                  <span className="w-24 text-center">
                    {weekIndex === 0 ? 'Current' : `Wk ${weekIndex} (${forecasts[0]?.aggregatedForecast[weekIndex - 1]?.dateStr})`}
                  </span>
                  <button onClick={handleNext} disabled={weekIndex === forecastWeeksCount} className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 disabled:hover:bg-transparent" title="Next Week">
                    <ChevronRight size={16} />
                  </button>
                </div>
              </th>
              <th className="p-4 w-32">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/50 text-slate-700 dark:text-slate-200">
            {forecasts.map(member => {
              const weekHours = weekIndex === 0 ? member.currentTotalHours : (member.aggregatedForecast[weekIndex - 1]?.hours ?? 0);
              const isOver = weekHours > maxCapacity;
              return (
                <React.Fragment key={member.id}>
                  {/* Parent Row */}
                  <tr 
                    className={cn("hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer", expandedRows.has(member.id) && "bg-cyan-50 dark:bg-cyan-900/10")}
                    onClick={() => toggleRow(member.id)}
                  >
                    <td className="p-4 text-slate-500 text-center">
                      {expandedRows.has(member.id) ? <ChevronDown size={18} className="mx-auto" /> : <ChevronRight size={18} className="mx-auto" />}
                    </td>
                    <td className="p-4">
                      <div className="flex flex-col">
                        <span className="font-semibold text-slate-900 dark:text-slate-100">{member.name}</span>
                        <div className="flex gap-1 mt-1">
                          {member.roles.map(role => (
                            <span key={role} className={cn(
                              "text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-tighter shadow-sm",
                              role === 'PM' ? "bg-cyan-100 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-400 border border-cyan-200 dark:border-cyan-800" : 
                              "bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800"
                            )}>
                              {role}
                            </span>
                          ))}
                        </div>
                      </div>
                    </td>
                    <td className="p-4">{member.activeProjectsCount}</td>
                    <td className="p-4"><span className="text-cyan-600 dark:text-cyan-400 font-mono">{member.enterpriseCount}</span> / <span className="text-slate-500 font-mono">{member.midMarketCount}</span></td>
                    <td className="p-4">
                      <div className="flex flex-col">
                         <span className="font-mono text-lg text-slate-800 dark:text-slate-200">{weekHours}h</span>
                         {weekIndex === 0 && member.roles.length > 1 && (
                           <div className="flex gap-2 text-[10px] font-bold font-mono text-slate-500">
                             <span className="text-cyan-600">{member.currentPMHours}p</span>
                             <span className="text-indigo-600">{member.currentFAHours}f</span>
                           </div>
                         )}
                      </div>
                    </td>
                    <td className="p-4">
                      {isOver ? (
                         <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-[10px] font-bold uppercase tracking-widest bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300">
                           OVER LOAD
                         </span>
                      ) : (
                         <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded text-[10px] font-bold uppercase tracking-widest bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                           NOMINAL
                         </span>
                      )}
                    </td>
                  </tr>

                  {/* Drill-down Rows */}
                  {expandedRows.has(member.id) && (
                    <tr className="bg-slate-50 dark:bg-slate-900/30">
                      <td colSpan={6} className="p-0">
                        <div className="pl-16 pr-6 py-5">
                          <table className="w-full text-left text-sm bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden shadow-sm dark:shadow-[0_4_12px_rgba(0,0,0,0.5)]">
                            <thead>
                              <tr className="bg-slate-100 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 uppercase font-bold text-xs tracking-wide">
                                <th className="p-3 text-center">Role</th>
                                <th className="p-3">Project Name</th>
                                <th className="p-3">Size</th>
                                <th className="p-3">Current Stage</th>
                                <th className="p-3 whitespace-nowrap">Integration Type</th>
                                <th className="p-3">Wks In</th>
                                <th className="p-3">Hours</th>
                                {onUpdateProject && <th className="p-3">Reassign PM / FA</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/30 text-slate-700 dark:text-slate-300">
                              {member.projects.length === 0 ? (
                                 <tr><td colSpan={8} className="p-4 text-center text-slate-400 dark:text-slate-500 italic">No active projects assigned.</td></tr>
                              ) : member.projects.map(proj => {
                                const projWeekHours = weekIndex === 0 ? proj.currentHours : (proj.forecast[weekIndex - 1]?.hours ?? 0);
                                return (
                                <tr key={proj.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                                  <td className="p-3 text-center">
                                    <div className="flex justify-center gap-1">
                                      {proj.pmId === member.id && <span className="text-[9px] bg-cyan-100 dark:bg-cyan-900/50 text-cyan-700 dark:text-cyan-400 px-1.5 rounded font-black border border-cyan-200 dark:border-cyan-800">PM</span>}
                                      {proj.faId === member.id && <span className="text-[9px] bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-400 px-1.5 rounded font-black border border-indigo-200 dark:border-indigo-800">FA</span>}
                                    </div>
                                  </td>
                                  <td className="p-3 font-semibold text-slate-800 dark:text-slate-200">{proj.name}</td>
                                  <td className="p-3">
                                    <span className={cn("text-xs uppercase font-mono font-bold", proj.clientSize === 'Enterprise' ? 'text-cyan-600 dark:text-cyan-400' : 'text-slate-500 dark:text-slate-300')}>
                                      {proj.clientSize === 'Enterprise' ? 'ENT' : 'MM'}
                                    </span>
                                  </td>
                                  <td className="p-3 font-medium">
                                    <span className={cn(
                                      "px-2 py-1 rounded text-xs uppercase tracking-wide",
                                      proj.stage === 'Completed' ? "bg-emerald-100 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" :
                                      proj.stage === 'On Hold' ? "bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300" :
                                      "bg-cyan-50 dark:bg-cyan-900/20 text-cyan-700 dark:text-cyan-400 border border-cyan-100 dark:border-cyan-800/50"
                                    )}>
                                      {proj.stage}
                                    </span>
                                  </td>
                                  <td className="p-3">
                                    {onUpdateProject ? (
                                      <select 
                                        value={proj.integrationType} 
                                        onChange={(e) => onUpdateProject({ ...proj, integrationType: e.target.value as any })}
                                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <option value="GPFY Integration">GPFY Integration</option>
                                        <option value="Customer Integration">Customer Integration</option>
                                        <option value="Mixed Integration">Mixed Integration</option>
                                      </select>
                                    ) : <span className="text-slate-600 dark:text-slate-400 font-medium">{proj.integrationType}</span>}
                                  </td>
                                  <td className={cn("p-3 font-mono", proj.weeksInStage > 3 ? "text-rose-600 dark:text-rose-400 font-bold" : "text-emerald-600 dark:text-emerald-400")}>{proj.weeksInStage}</td>
                                  <td className="p-3 font-mono text-slate-500 dark:text-slate-400">{projWeekHours}h</td>
                                  {onUpdateProject && (
                                    <td className="p-3 flex items-center gap-2">
                                      <select 
                                        value={proj.pmId} 
                                        onChange={(e) => onUpdateProject({ ...proj, pmId: e.target.value })}
                                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500"
                                        onClick={(e) => e.stopPropagation()}
                                        title="PM"
                                      >
                                        {teamMembers.filter(t => t.roles.includes('PM')).map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
                                      </select>
                                      <select 
                                        value={proj.faId} 
                                        onChange={(e) => onUpdateProject({ ...proj, faId: e.target.value })}
                                        className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded px-2 py-1 text-sm text-slate-800 dark:text-slate-200 outline-none focus:border-cyan-500"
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