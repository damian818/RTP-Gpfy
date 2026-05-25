import React, { useMemo, useState } from 'react';
import { Project, TeamMember, StageStandard } from '../types';
import { differenceInWeeks, parseISO, isValid, addWeeks, subWeeks, isAfter, isBefore } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend } from 'recharts';
import { BarChart3, TrendingUp, AlertTriangle, Users, Layout, Zap, Clock, Filter, CheckSquare, Square, ChevronDown } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { getExpectedDuration } from '../lib/domain';

export function Reports({ projects: allProjects, team, matrix }: { projects: Project[], team: TeamMember[], matrix: StageStandard[] }) {
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>(allProjects.map(p => p.id));
  const [roleFilter, setRoleFilter] = useState<'PM' | 'FA' | 'Both'>('Both');
  const [historyWeeks, setHistoryWeeks] = useState(12);
  const [forecastWeeks, setForecastWeeks] = useState(12);
  const [isProjectFilterOpen, setIsProjectFilterOpen] = useState(false);

  const projects = useMemo(() => {
    return allProjects.filter(p => selectedProjectIds.includes(p.id));
  }, [allProjects, selectedProjectIds]);

  const analytics = useMemo(() => {
    const historyThreshold = subWeeks(new Date(), historyWeeks);
    
    const reportData = projects.map(p => {
      let history = p.history || [];
      
      // Fallback: If no history exists, create a virtual history entry for the current stage
      if (history.length === 0 && p.stage) {
        history = [{
          stage: p.stage,
          startedAt: p.stageStartDate || new Date().toISOString(),
        }];
      } else if (history.length > 0 && p.stage && history[history.length - 1].stage !== p.stage) {
        // If history exists but doesn't include current stage, add it
        history = [...history, {
          stage: p.stage,
          startedAt: p.stageStartDate || new Date().toISOString()
        }];
      }

      // Filter history by time window
      const filteredHistory = history.filter(h => {
        const started = parseISO(h.startedAt);
        const completed = h.completedAt ? parseISO(h.completedAt) : new Date();
        return isAfter(completed, historyThreshold);
      });

      const stageAnalysis = filteredHistory.map(h => {
        const stdDuration = getExpectedDuration(p, h.stage, matrix);
        const duration = h.completedAt 
          ? differenceInWeeks(parseISO(h.completedAt), parseISO(h.startedAt))
          : differenceInWeeks(new Date(), parseISO(h.startedAt));
        
        const delay = stdDuration > 0 ? duration - stdDuration : 0;
        return {
          stage: h.stage,
          duration,
          standard: stdDuration,
          delay: Math.max(0, delay),
          isDelayed: delay > 0
        };
      });

      const totalDelay = stageAnalysis.reduce((sum, s) => {
        if (s.stage === 'Done' || s.stage === 'Churned' || s.stage === 'On Hold' || s.stage === 'Completed') return sum;
        return sum + s.delay;
      }, 0);
      
      return {
        ...p,
        stageAnalysis,
        totalDelay
      };
    });

    // 1. Bottleneck Stages (Avg Delay per Stage)
    const stageMetrics: Record<string, { totalDelay: number, count: number, totalDuration: number, totalStdDuration: number }> = {};
    reportData.forEach(p => {
      p.stageAnalysis.forEach(s => {
        if (!s.stage) return; // Guard against empty stages
        if (!stageMetrics[s.stage]) {
          stageMetrics[s.stage] = { totalDelay: 0, count: 0, totalDuration: 0, totalStdDuration: 0 };
        }
        stageMetrics[s.stage].totalDelay += s.delay || 0;
        stageMetrics[s.stage].totalDuration += s.duration || 0;
        stageMetrics[s.stage].totalStdDuration += s.standard || 0;
        stageMetrics[s.stage].count += 1;
      });
    });

    const bottleneckData = Object.entries(stageMetrics)
      .filter(([stage]) => stage !== 'Done' && stage !== 'On Hold' && stage !== 'Churned' && stage !== 'Completed')
      .map(([stage, m]) => {
        const avgStd = m.totalStdDuration / m.count;
        return {
          stage,
          avgDelay: Number((m.totalDelay / m.count).toFixed(1)),
          avgDuration: Number((m.totalDuration / m.count).toFixed(1)),
          standard: Number(avgStd.toFixed(1)),
          efficiency: Number(( (avgStd || 1) / (m.totalDuration / m.count || 1) ).toFixed(2))
        };
      }).sort((a, b) => b.avgDelay - a.avgDelay);

    // 2. Assignee Performance & Specialization
    const assigneeMetrics: Record<string, { totalDelay: number, totalDuration: number, projectCount: number, stages: Record<string, number> }> = {};
    reportData.forEach(p => {
      const ids = [];
      if (roleFilter === 'Both' || roleFilter === 'PM') ids.push(p.pmId);
      if (roleFilter === 'Both' || roleFilter === 'FA') ids.push(p.faId);

      const uniqueIds = Array.from(new Set(ids));

      uniqueIds.forEach(id => {
        if (!id) return;
        if (!assigneeMetrics[id]) {
          assigneeMetrics[id] = { totalDelay: 0, totalDuration: 0, projectCount: 0, stages: {} };
        }
        assigneeMetrics[id].totalDelay += p.totalDelay;
        assigneeMetrics[id].projectCount += 1;
        
        p.stageAnalysis.forEach(s => {
          if (s.stage === 'Done' || s.stage === 'Churned' || s.stage === 'On Hold' || s.stage === 'Completed') return;
          assigneeMetrics[id].totalDuration += s.duration;
          if (!assigneeMetrics[id].stages[s.stage]) assigneeMetrics[id].stages[s.stage] = 0;
          assigneeMetrics[id].stages[s.stage] += s.duration;
        });
      });
    });

    const assigneeData = Object.entries(assigneeMetrics).map(([id, m]) => {
      const bestStage = Object.entries(m.stages).sort((a, b) => a[1] - b[1])[0]?.[0] || 'N/A';
      return {
        name: team.find(t => t.id === id)?.name || 'Unknown',
        role: team.find(t => t.id === id)?.roles.join('/') || 'Unknown',
        avgDelay: Number((m.totalDelay / m.projectCount).toFixed(1)),
        efficiency: Number((m.totalDuration / (m.projectCount * 10 || 1)).toFixed(2)), // Abstract ratio
        bestStage,
        projectCount: m.projectCount
      };
    }).sort((a, b) => b.avgDelay - a.avgDelay);

    // 3. Delay by Project Size/Type
    const sizeMetrics: Record<string, { totalDelay: number, count: number }> = {};
    const typeMetrics: Record<string, { totalDelay: number, count: number }> = {};
    
    reportData.forEach(p => {
      if (!sizeMetrics[p.clientSize]) sizeMetrics[p.clientSize] = { totalDelay: 0, count: 0 };
      sizeMetrics[p.clientSize].totalDelay += p.totalDelay;
      sizeMetrics[p.clientSize].count += 1;

      if (!typeMetrics[p.integrationType]) typeMetrics[p.integrationType] = { totalDelay: 0, count: 0 };
      typeMetrics[p.integrationType].totalDelay += p.totalDelay;
      typeMetrics[p.integrationType].count += 1;
    });

    const sizeData = Object.entries(sizeMetrics).map(([name, m]) => ({
      name,
      avgDelay: Number((m.totalDelay / m.count).toFixed(1))
    }));

    const typeData = Object.entries(typeMetrics).map(([name, m]) => ({
      name,
      avgDelay: Number((m.totalDelay / m.count).toFixed(1))
    }));

    const highRiskProjects = reportData.filter(p => p.riskLevel === 'High');
    const highRiskCount = highRiskProjects.length;
    const highRiskAvgDelay = highRiskCount > 0 
      ? Number((highRiskProjects.reduce((sum, p) => sum + p.totalDelay, 0) / highRiskCount).toFixed(1)) 
      : 0;

    const avgEfficiency = Number((bottleneckData.reduce((sum: number, s) => sum + s.efficiency, 0) / (bottleneckData.length || 1)).toFixed(2));
    const avgAssigneeDelay = Number((assigneeData.reduce((sum: number, a) => sum + a.avgDelay, 0) / (assigneeData.length || 1)).toFixed(1));

    // 4. Go-Live Forecast (Estimated Go-Live Dates)
    const forecastLimit = addWeeks(new Date(), forecastWeeks);
    const goLiveForecast = projects
      .filter(p => p.stage !== 'Completed' && p.stage !== 'On Hold' && p.stage !== 'Done' && p.stage !== 'Churned' && !p.isChurned && !p.isCompleted && !p.isOnHold)
      .map(p => {
        // Calculate remaining weeks based on matrix
        const currentStageIndex = matrix.findIndex(m => m.stageName === p.stage);
        
        // Ensure unique stages are collected to avoid duplication in matrix lookup if multiple sizes match but we are filtering by clientSize anyway.
        // Wait, matrix has multiple sizes, so matrix.filter by clientSize gives the sequence of stages.
        // Actually, getExpectedDuration takes the stageName.
        const remainingStages = matrix.filter((m, idx) => idx > currentStageIndex && m.clientSize === p.clientSize);
        const remainingWeeks = remainingStages.reduce((sum, s) => sum + getExpectedDuration(p, s.stageName, matrix), 0);
        
        // Use current stage finish estimate
        const currentStageExpected = getExpectedDuration(p, p.stage, matrix);
        const elapsed = p.stageStartDate ? differenceInWeeks(new Date(), parseISO(p.stageStartDate)) : 0;
        const currentRemaining = Math.max(0, currentStageExpected - elapsed);
        
        const totalWeeksToLive = currentRemaining + remainingWeeks;
        const estimatedDate = addWeeks(new Date(), totalWeeksToLive);
        
        return {
          id: p.id,
          name: p.name,
          isQuickProject: p.isQuickProject,
          date: estimatedDate,
          weeks: totalWeeksToLive,
          size: p.clientSize
        };
      })
      .filter(p => isBefore(p.date, forecastLimit))
      .sort((a, b) => a.date.getTime() - b.date.getTime());

    // 5. Risk Overview Distribution across the current selected portfolio
    const riskCounts: Record<string, number> = { High: 0, Medium: 0, Low: 0, 'N/A': 0 };
    projects.forEach(p => {
      const rl = p.riskLevel || 'Low';
      if (['High', 'Medium', 'Low', 'N/A'].includes(rl)) {
        riskCounts[rl] += 1;
      } else {
        riskCounts['N/A'] += 1;
      }
    });

    const riskData = [
      { name: 'High Risk', value: riskCounts.High, color: '#f43f5e' },     // Rose/Red
      { name: 'Medium Risk', value: riskCounts.Medium, color: '#f59e0b' }, // Amber
      { name: 'Low Risk', value: riskCounts.Low, color: '#10b981' },       // Emerald
      { name: 'On Track / NA', value: riskCounts['N/A'], color: '#64748b' } // Slate
    ].filter(item => item.value > 0);

    return {
      bottleneckData: bottleneckData.length > 0 ? bottleneckData : [{ stage: 'No Data', avgDelay: 0, avgDuration: 0, standard: 0, efficiency: 0 }],
      assigneeData: assigneeData.length > 0 ? assigneeData : [{ name: 'No Team', role: '', avgDelay: 0, projectCount: 0, efficiency: 0, bestStage: 'N/A' }],
      sizeData: sizeData.length > 0 ? sizeData : [{ name: 'None', avgDelay: 0 }],
      typeData: typeData.length > 0 ? typeData : [{ name: 'None', avgDelay: 0 }],
      avgEfficiency,
      avgAssigneeDelay,
      highRiskCount,
      highRiskAvgDelay,
      goLiveForecast,
      riskData
    };
  }, [projects, team, matrix, roleFilter, historyWeeks, forecastWeeks]);

  const COLORS = ['#0891b2', '#4338ca', '#6366f1', '#a855f7', '#ec4899', '#f43f5e'];

  const toggleProject = (id: string) => {
    setSelectedProjectIds(prev => 
      prev.includes(id) ? prev.filter(pid => pid !== id) : [...prev, id]
    );
  };

  const toggleAllProjects = () => {
    if (selectedProjectIds.length === allProjects.length) {
      setSelectedProjectIds([]);
    } else {
      setSelectedProjectIds(allProjects.map(p => p.id));
    }
  };

  return (
    <div className="space-y-6 py-4">
      {/* Filters Bar */}
      <div className="bg-slate-50 dark:bg-slate-900/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 items-end z-[40]">
        
        <div className="flex flex-col gap-1.5 min-w-[200px] relative">
          <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest flex items-center gap-1.5 ml-1">
            <Filter size={10} /> Active Projects ({selectedProjectIds.length})
          </label>
          <button 
            onClick={() => setIsProjectFilterOpen(!isProjectFilterOpen)}
            className="flex items-center justify-between w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-300 shadow-sm transition-all hover:border-cyan-500/50"
          >
            <span className="truncate">{selectedProjectIds.length === allProjects.length ? 'All Projects Selected' : `${selectedProjectIds.length} Projects Selected`}</span>
            <ChevronDown size={14} className={cn("transition-transform duration-200", isProjectFilterOpen && "rotate-180")} />
          </button>

          <AnimatePresence>
            {isProjectFilterOpen && (
              <>
                <div className="fixed inset-0 z-[45]" onClick={() => setIsProjectFilterOpen(false)} />
                <motion.div 
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 5 }}
                  className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl z-[50] py-2 overflow-hidden flex flex-col max-h-[300px]"
                >
                  <button 
                    onClick={toggleAllProjects}
                    className="w-full text-left px-4 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-3 border-b border-slate-100 dark:border-slate-800 mb-1"
                  >
                    {selectedProjectIds.length === allProjects.length ? <CheckSquare size={16} className="text-cyan-600" /> : <Square size={16} className="text-slate-400" />}
                    <span className="text-xs font-black uppercase">Select/Deselect All</span>
                  </button>
                  <div className="overflow-y-auto px-1 customize-scrollbar">
                    {allProjects.map(p => (
                      <div 
                        key={p.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleProject(p.id);
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg flex items-center gap-3 transition-colors text-xs cursor-pointer group"
                      >
                        <div className="shrink-0">
                          {selectedProjectIds.includes(p.id) ? <CheckSquare size={14} className="text-cyan-600" /> : <Square size={14} className="text-slate-400 group-hover:text-slate-500" />}
                        </div>
                        <span className={cn(
                          "truncate flex items-center gap-2", 
                          selectedProjectIds.includes(p.id) ? "font-bold text-slate-900 dark:text-slate-100" : "text-slate-500"
                        )}>
                          {p.name}
                          {p.isChurned && <span className="text-[8px] bg-amber-100 dark:bg-amber-900/30 text-amber-600 px-1 rounded uppercase font-black">Churned</span>}
                          {p.isCompleted && <span className="text-[8px] bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 px-1 rounded uppercase font-black">Done</span>}
                          {p.isOnHold && <span className="text-[8px] bg-blue-100 dark:bg-blue-900/30 text-blue-600 px-1 rounded uppercase font-black">On Hold</span>}
                        </span>
                      </div>
                    ))}
                  </div>
                </motion.div>
              </>
            )}
          </AnimatePresence>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-1">Role Filter</label>
          <div className="flex bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-1 shadow-sm">
            {['Both', 'PM', 'FA'].map((r) => (
              <button
                key={r}
                onClick={() => setRoleFilter(r as any)}
                className={cn(
                  "px-3 py-1.5 rounded-lg text-xs font-bold transition-all",
                  roleFilter === r 
                    ? "bg-cyan-600 text-white shadow-md shadow-cyan-500/20" 
                    : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                )}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-1">Avg History (Weeks)</label>
          <div className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 shadow-sm">
            <input type="range" min="4" max="52" value={historyWeeks} onChange={e => setHistoryWeeks(Number(e.target.value))} className="w-24 accent-cyan-600" />
            <span className="text-xs font-mono font-black text-cyan-600 dark:text-cyan-400 w-6">{historyWeeks}w</span>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label className="text-[10px] font-black uppercase text-slate-500 tracking-widest ml-1">Forecast View (Weeks)</label>
          <div className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 shadow-sm">
            <input type="range" min="4" max="52" value={forecastWeeks} onChange={e => setForecastWeeks(Number(e.target.value))} className="w-24 accent-cyan-600" />
            <span className="text-xs font-mono font-black text-emerald-600 dark:text-emerald-400 w-6">{forecastWeeks}w</span>
          </div>
        </div>

      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className={cn(
              "p-2 rounded-lg",
              analytics.avgEfficiency >= 1 ? "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600" : "bg-amber-100 dark:bg-amber-900/30 text-amber-600"
            )}>
              <TrendingUp size={20} />
            </div>
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest leading-tight">Efficiency Index</h3>
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-black text-slate-900 dark:text-white">
              {analytics.avgEfficiency}x
            </span>
            <span className={cn(
              "text-[10px] font-bold uppercase",
              analytics.avgEfficiency >= 1 ? "text-emerald-600" : "text-amber-600"
            )}>Actual vs Standard</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm max-w-full overflow-hidden">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-rose-100 dark:bg-rose-900/30 rounded-lg text-rose-600">
              <AlertTriangle size={20} />
            </div>
            <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest leading-tight">Worst Bottleneck</h3>
          </div>
          <div className="flex flex-col">
            <span className="text-sm font-black text-slate-900 dark:text-white truncate" title={analytics.bottleneckData[0]?.stage}>
              {analytics.bottleneckData[0]?.stage || 'None'}
            </span>
            <span className="text-[10px] font-bold text-rose-500 uppercase leading-none mt-1">Avg Delay: {analytics.bottleneckData[0]?.avgDelay || 0} Weeks</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-amber-100 dark:bg-amber-900/30 rounded-lg text-amber-600">
              <AlertTriangle size={20} />
            </div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">High Risk Projects</h3>
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-black text-slate-900 dark:text-white">{analytics.highRiskCount}</span>
            <span className="text-[10px] font-bold text-amber-600 uppercase">Avg Delay: {analytics.highRiskAvgDelay}w</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-indigo-100 dark:bg-indigo-900/30 rounded-lg text-indigo-600">
              <Zap size={20} />
            </div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Complex Profile</h3>
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-black text-slate-900 dark:text-white truncate">{[...analytics.typeData].sort((a,b) => b.avgDelay - a.avgDelay)[0]?.name || 'N/A'}</span>
            <span className="text-[10px] font-bold text-indigo-600 uppercase">Integration Bottleneck</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg text-slate-600 dark:text-slate-400">
              <Users size={20} />
            </div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Avg Team Delay</h3>
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-black text-slate-900 dark:text-white">
              {analytics.avgAssigneeDelay}w
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase">Across All Assignees</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stage Comparison: Actual vs Standard */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <BarChart3 size={20} className="text-cyan-600" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Duration vs Standard Benchmark</h3>
            </div>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.bottleneckData} margin={{ bottom: 20, top: 10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.1} />
                <XAxis dataKey="stage" fontSize={8} stroke="#94a3b8" axisLine={false} tickLine={false} interval={0} angle={-45} textAnchor="end" height={60} />
                <YAxis fontSize={10} stroke="#94a3b8" axisLine={false} tickLine={false} />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }} 
                  contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                  itemStyle={{ fontSize: '10px' }}
                />
                <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '10px', paddingBottom: '20px' }} />
                <Bar name="Actual Duration" dataKey="avgDuration" fill="#0891b2" radius={[4, 4, 0, 0]} barSize={15} />
                <Bar name="Standard Weeks" dataKey="standard" fill="#334155" radius={[4, 4, 0, 0]} barSize={15} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Assignee Efficiency */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <TrendingUp size={20} className="text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Efficiency by Assignee</h3>
            </div>
          </div>
          <div className="h-[300px] overflow-y-auto customize-scrollbar px-2">
            <div className="space-y-4">
              {analytics.assigneeData.map((a, i) => (
                <div key={i} className="bg-slate-50 dark:bg-slate-800/30 p-3 rounded-xl border border-slate-100 dark:border-slate-800 group hover:border-indigo-500/30 transition-all">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{a.name}</span>
                      <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{a.role}</span>
                    </div>
                    <div className="text-right">
                      <span className={cn(
                        "text-xs font-mono font-black",
                        a.avgDelay > 2 ? "text-rose-500" : a.avgDelay > 1 ? "text-amber-500" : "text-emerald-500"
                      )}>+{a.avgDelay}w Delay</span>
                    </div>
                  </div>
                  
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <div className="bg-white/50 dark:bg-white/5 p-2 rounded-lg">
                      <div className="text-[8px] font-black text-slate-400 uppercase mb-1">Volume</div>
                      <div className="text-xs font-bold text-slate-700 dark:text-slate-300">{a.projectCount} Projects</div>
                    </div>
                    <div className="bg-white/50 dark:bg-white/5 p-2 rounded-lg">
                      <div className="text-[8px] font-black text-slate-400 uppercase mb-1">Best At</div>
                      <div className="text-xs font-bold text-indigo-400 truncate">{a.bestStage}</div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {/* Go-Live Forecast Timeline */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col h-[400px]">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-6 flex items-center gap-3">
            <Clock size={18} className="text-emerald-500" />
            Go-Live Forecast Calendar
          </h3>
          <div className="flex-1 overflow-y-auto customize-scrollbar pr-2 space-y-6">
            {Object.entries(
              analytics.goLiveForecast.reduce((acc, p) => {
                const month = p.date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
                if (!acc[month]) acc[month] = [];
                acc[month].push(p);
                return acc;
              }, {} as Record<string, typeof analytics.goLiveForecast>)
            ).map(([month, projects]) => (
              <div key={month}>
                <div className="sticky top-0 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm pb-2 z-10">
                  <h4 className="text-xs font-black text-slate-400 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800 pb-1">{month}</h4>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {projects.map((p) => {
                    const isQP = p.isQuickProject || p.name.toUpperCase().includes('(QP)');
                    return (
                      <div key={p.id} className="bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 p-2 rounded-lg relative overflow-hidden group">
                        <div className={cn("absolute top-0 left-0 w-1 h-full", isQP ? "bg-amber-500" : "bg-emerald-500")}></div>
                        <div className="pl-2">
                          <div className="flex items-center gap-1 min-w-0">
                            <h5 className="text-[11px] font-bold text-slate-900 dark:text-white truncate flex-1" title={p.name}>{p.name}</h5>
                            {isQP && (
                              <span className="text-[7px] shrink-0 font-black tracking-tighter bg-amber-500/10 text-amber-600 dark:text-amber-400 px-1 py-0.2 rounded">QP</span>
                            )}
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <span className="text-[9px] text-slate-500 font-medium">{p.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                            <span className={cn(
                              "text-[8px] font-black px-1.5 py-0.5 rounded-sm",
                              isQP 
                                ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400" 
                                : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400"
                            )}>
                              ~{p.weeks}W
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {analytics.goLiveForecast.length === 0 && (
              <div className="text-xs text-slate-400 font-medium text-center mt-10">No projects in forecast window</div>
            )}
          </div>
        </div>

        {/* Delay by Client Size */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm h-[400px]">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-6 flex items-center gap-3">
            <Layout size={18} className="text-cyan-500" />
            Delay Profile by Size
          </h3>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={analytics.sizeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="avgDelay"
                  label={({ name, value }) => `${name}: ${value}w`}
                >
                  {analytics.sizeData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip 
                   contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Delay by Integration Type */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm h-[400px]">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-6 flex items-center gap-3">
            <Zap size={18} className="text-indigo-500" />
            Integration Complexity
          </h3>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.typeData} margin={{ left: -20, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.1} />
                <XAxis dataKey="name" fontSize={8} axisLine={false} tickLine={false} stroke="#94a3b8" interval={0} angle={-30} textAnchor="end" height={50} />
                <YAxis fontSize={10} axisLine={false} tickLine={false} stroke="#94a3b8" />
                <Tooltip 
                   contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                />
                <Legend verticalAlign="top" iconType="circle" wrapperStyle={{ fontSize: '10px', paddingBottom: '20px' }} />
                <Bar name="Avg Delay (Weeks)" dataKey="avgDelay" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={25} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Risk Overview Chart */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm h-[400px] flex flex-col">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-6 flex items-center gap-3">
            <AlertTriangle size={18} className="text-rose-500" />
            Portfolio Risk Overview
          </h3>
          <div className="h-[210px] flex-grow flex items-center justify-center">
            {analytics.riskData.length === 0 ? (
              <div className="text-xs text-slate-400 font-medium font-mono">No active projects with risk metrics.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.riskData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={70}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {analytics.riskData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip 
                     contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                     itemStyle={{ color: '#fff' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          
          {analytics.riskData.length > 0 && (
            <div className="grid grid-cols-2 gap-x-2 gap-y-2 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/60 shrink-0">
              {analytics.riskData.map((entry, index) => (
                <div key={index} className="flex items-center gap-1.5 min-w-0">
                  <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate font-semibold">
                    {entry.name}: <span className="text-slate-800 dark:text-slate-200 font-bold font-mono">{entry.value}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      
      <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-900/30 p-4 rounded-xl flex gap-3 text-xs text-amber-800 dark:text-amber-200">
        <Clock size={16} className="shrink-0 mt-0.5" />
        <p>
          <strong>Intelligence Note:</strong> Performance data is derived from the project history audit trail. "Avg Delay" represents the variance between actual duration in a stage versus the Standards Matrix benchmark. Stages without completed entries in the history are calculated based on their current active duration.
        </p>
      </div>
    </div>
  );
}
