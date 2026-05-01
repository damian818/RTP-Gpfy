import React, { useMemo } from 'react';
import { Project, TeamMember, StageStandard } from '../types';
import { differenceInWeeks, parseISO, isValid, addWeeks } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend } from 'recharts';
import { BarChart3, TrendingUp, AlertTriangle, Users, Layout, Zap, Clock } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '../lib/utils';

export function Reports({ projects, team, matrix }: { projects: Project[], team: TeamMember[], matrix: StageStandard[] }) {
  const analytics = useMemo(() => {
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

      const stageAnalysis = history.map(h => {
        const standard = matrix.find(m => m.stageName === h.stage && m.clientSize === p.clientSize);
        const duration = h.completedAt 
          ? differenceInWeeks(parseISO(h.completedAt), parseISO(h.startedAt))
          : differenceInWeeks(new Date(), parseISO(h.startedAt));
        
        const delay = standard ? duration - standard.avgDurationWeeks : 0;
        return {
          stage: h.stage,
          duration,
          standard: standard?.avgDurationWeeks || 0,
          delay: Math.max(0, delay),
          isDelayed: delay > 0
        };
      });

      const totalDelay = stageAnalysis.reduce((sum, s) => sum + s.delay, 0);
      
      return {
        ...p,
        stageAnalysis,
        totalDelay
      };
    });

    // 1. Bottleneck Stages (Avg Delay per Stage)
    const stageMetrics: Record<string, { totalDelay: number, count: number, totalDuration: number }> = {};
    reportData.forEach(p => {
      p.stageAnalysis.forEach(s => {
        if (!s.stage) return; // Guard against empty stages
        if (!stageMetrics[s.stage]) {
          stageMetrics[s.stage] = { totalDelay: 0, count: 0, totalDuration: 0 };
        }
        stageMetrics[s.stage].totalDelay += s.delay || 0;
        stageMetrics[s.stage].totalDuration += s.duration || 0;
        stageMetrics[s.stage].count += 1;
      });
    });

    const bottleneckData = Object.entries(stageMetrics)
      .filter(([stage]) => stage !== 'Done' && stage !== 'On Hold')
      .map(([stage, m]) => ({
        stage,
        avgDelay: Number((m.totalDelay / m.count).toFixed(1)),
        avgDuration: Number((m.totalDuration / m.count).toFixed(1)),
        standard: matrix.find(x => x.stageName === stage)?.avgDurationWeeks || 0,
        efficiency: Number(( (matrix.find(x => x.stageName === stage)?.avgDurationWeeks || 1) / (m.totalDuration / m.count || 1) ).toFixed(2))
      })).sort((a, b) => b.avgDelay - a.avgDelay);

    // 2. Assignee Performance & Specialization
    const assigneeMetrics: Record<string, { totalDelay: number, totalDuration: number, projectCount: number, stages: Record<string, number> }> = {};
    reportData.forEach(p => {
      [p.pmId, p.faId].forEach(id => {
        if (!id) return;
        if (!assigneeMetrics[id]) {
          assigneeMetrics[id] = { totalDelay: 0, totalDuration: 0, projectCount: 0, stages: {} };
        }
        assigneeMetrics[id].totalDelay += p.totalDelay;
        assigneeMetrics[id].projectCount += 1;
        
        p.stageAnalysis.forEach(s => {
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
        role: team.find(t => t.id === id)?.roles[0] || 'Unknown',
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

    const avgEfficiency = Number((bottleneckData.reduce((sum: number, s) => sum + s.efficiency, 0) / (bottleneckData.length || 1)).toFixed(2));
    const avgAssigneeDelay = Number((assigneeData.reduce((sum: number, a) => sum + a.avgDelay, 0) / (assigneeData.length || 1)).toFixed(1));

    // 4. Go-Live Forecast (Estimated Go-Live Dates)
    const goLiveForecast = projects
      .filter(p => p.stage !== 'Completed' && p.stage !== 'On Hold')
      .map(p => {
        // Calculate remaining weeks based on matrix
        const currentStageIndex = matrix.findIndex(m => m.stageName === p.stage);
        const remainingStages = matrix.filter((m, idx) => idx > currentStageIndex && m.clientSize === p.clientSize);
        const remainingWeeks = remainingStages.reduce((sum, s) => sum + s.avgDurationWeeks, 0);
        
        // Use current stage finish estimate
        const currentStageStd = matrix.find(m => m.stageName === p.stage && m.clientSize === p.clientSize);
        const elapsed = p.stageStartDate ? differenceInWeeks(new Date(), parseISO(p.stageStartDate)) : 0;
        const currentRemaining = Math.max(0, (currentStageStd?.avgDurationWeeks || 0) - elapsed);
        
        const totalWeeksToLive = currentRemaining + remainingWeeks;
        const estimatedDate = addWeeks(new Date(), totalWeeksToLive);
        
        return {
          id: p.id,
          name: p.name,
          date: estimatedDate,
          weeks: totalWeeksToLive,
          size: p.clientSize
        };
      })
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, 10);

    return {
      bottleneckData: bottleneckData.length > 0 ? bottleneckData : [{ stage: 'No Data', avgDelay: 0, avgDuration: 0, standard: 0, efficiency: 0 }],
      assigneeData: assigneeData.length > 0 ? assigneeData : [{ name: 'No Team', role: '', avgDelay: 0, projectCount: 0, efficiency: 0, bestStage: 'N/A' }],
      sizeData: sizeData.length > 0 ? sizeData : [{ name: 'None', avgDelay: 0 }],
      typeData: typeData.length > 0 ? typeData : [{ name: 'None', avgDelay: 0 }],
      avgEfficiency,
      avgAssigneeDelay,
      goLiveForecast
    };
  }, [projects, team, matrix]);

  const COLORS = ['#0891b2', '#4338ca', '#6366f1', '#a855f7', '#ec4899', '#f43f5e'];

  return (
    <div className="space-y-8 py-6">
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
            <div className="p-2 bg-cyan-100 dark:bg-cyan-900/30 rounded-lg text-cyan-600">
              <Layout size={20} />
            </div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">High Risk size</h3>
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-black text-slate-900 dark:text-white">{[...analytics.sizeData].sort((a,b) => b.avgDelay - a.avgDelay)[0]?.name || 'N/A'}</span>
            <span className="text-[10px] font-bold text-cyan-600 uppercase">Heaviest Delay Profile</span>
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Go-Live Forecast Timeline */}
        <div className="lg:col-span-1 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col h-[400px]">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-6 flex items-center gap-3">
            <Clock size={18} className="text-emerald-500" />
            Go-Live Forecast
          </h3>
          <div className="flex-1 overflow-y-auto customize-scrollbar space-y-3 pr-2">
            {analytics.goLiveForecast.map((p, i) => (
              <div key={p.id} className="relative pl-6 pb-4 border-l border-slate-100 dark:border-slate-800 last:pb-0">
                <div className="absolute left-[-5px] top-1 w-2.5 h-2.5 rounded-full bg-emerald-500 border-2 border-white dark:border-slate-900 shadow-sm" />
                <div className="flex justify-between items-start">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white truncate max-w-[120px]">{p.name}</h4>
                    <span className="text-[10px] text-slate-500 font-medium">Est. {p.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</span>
                  </div>
                  <div className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[9px] font-black px-1.5 py-0.5 rounded">
                    IN ~{p.weeks}W
                  </div>
                </div>
              </div>
            ))}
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
              <BarChart data={analytics.typeData} margin={{ left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.1} />
                <XAxis dataKey="name" fontSize={8} axisLine={false} tickLine={false} stroke="#94a3b8" />
                <YAxis fontSize={10} axisLine={false} tickLine={false} stroke="#94a3b8" />
                <Tooltip 
                   contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                />
                <Bar dataKey="avgDelay" fill="#6366f1" radius={[4, 4, 0, 0]} barSize={25} />
              </BarChart>
            </ResponsiveContainer>
          </div>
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
