import React, { useMemo } from 'react';
import { Project, TeamMember, StageStandard } from '../types';
import { differenceInWeeks, parseISO, isValid } from 'date-fns';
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
      .filter(([stage]) => stage !== 'Done' && stage !== 'On Hold') // Only filter active bottleneck stages
      .map(([stage, m]) => ({
        stage,
        avgDelay: Number((m.totalDelay / m.count).toFixed(1)),
        avgDuration: Number((m.totalDuration / m.count).toFixed(1))
      })).sort((a, b) => b.avgDelay - a.avgDelay);

    // 2. Assignee Performance (Avg Project Delay)
    const assigneeMetrics: Record<string, { totalDelay: number, projectCount: number }> = {};
    reportData.forEach(p => {
      [p.pmId, p.faId].forEach(id => {
        if (!id) return;
        if (!assigneeMetrics[id]) {
          assigneeMetrics[id] = { totalDelay: 0, projectCount: 0 };
        }
        assigneeMetrics[id].totalDelay += p.totalDelay;
        assigneeMetrics[id].projectCount += 1;
      });
    });

    const assigneeData = Object.entries(assigneeMetrics).map(([id, m]) => ({
      name: team.find(t => t.id === id)?.name || 'Unknown',
      role: team.find(t => t.id === id)?.roles[0] || 'Unknown',
      avgDelay: Number((m.totalDelay / m.projectCount).toFixed(1)),
      projectCount: m.projectCount
    })).sort((a, b) => b.avgDelay - a.avgDelay);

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

    return {
      bottleneckData: bottleneckData.length > 0 ? bottleneckData : [{ stage: 'No Data', avgDelay: 0, avgDuration: 0 }],
      assigneeData: assigneeData.length > 0 ? assigneeData : [{ name: 'No Team', role: '', avgDelay: 0, projectCount: 0 }],
      sizeData: sizeData.length > 0 ? sizeData : [{ name: 'None', avgDelay: 0 }],
      typeData: typeData.length > 0 ? typeData : [{ name: 'None', avgDelay: 0 }]
    };
  }, [projects, team, matrix]);

  const COLORS = ['#0891b2', '#4338ca', '#6366f1', '#a855f7', '#ec4899', '#f43f5e'];

  return (
    <div className="space-y-8 py-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-3 mb-3">
            <div className="p-2 bg-rose-100 dark:bg-rose-900/30 rounded-lg text-rose-600">
              <AlertTriangle size={20} />
            </div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Worst Bottleneck</h3>
          </div>
          <div className="flex flex-col">
            <span className="text-xl font-black text-slate-900 dark:text-white truncate">{analytics.bottleneckData[0]?.stage || 'None'}</span>
            <span className="text-[10px] font-bold text-rose-500 uppercase">Avg Delay: {analytics.bottleneckData[0]?.avgDelay || 0} Weeks</span>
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
              {(analytics.assigneeData.reduce((sum, a) => sum + a.avgDelay, 0) / (analytics.assigneeData.length || 1)).toFixed(1)}w
            </span>
            <span className="text-[10px] font-bold text-slate-400 uppercase">Across All Assignees</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stage Bottlenecks */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <BarChart3 size={20} className="text-cyan-600" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Average Delay by Stage</h3>
            </div>
          </div>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.bottleneckData} layout="vertical" margin={{ left: 40 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#e2e8f0" opacity={0.1} />
                <XAxis type="number" fontSize={10} stroke="#94a3b8" axisLine={false} tickLine={false} label={{ value: 'Weeks delayed', position: 'bottom', offset: -5, fontSize: 10, fill: '#64748b' }} />
                <YAxis dataKey="stage" type="category" fontSize={10} stroke="#94a3b8" axisLine={false} tickLine={false} width={100} />
                <Tooltip 
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }} 
                  contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                  itemStyle={{ color: '#22d3ee' }}
                />
                <Bar dataKey="avgDelay" radius={[0, 4, 4, 0]}>
                  {analytics.bottleneckData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? '#f43f5e' : '#0891b2'} fillOpacity={0.8} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Assignee Efficiency */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              <TrendingUp size={20} className="text-indigo-600" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">Avg Delay by Assignee</h3>
            </div>
          </div>
          <div className="h-[300px] overflow-y-auto customize-scrollbar px-2">
            <div className="space-y-4">
              {analytics.assigneeData.map((a, i) => (
                <div key={i} className="flex items-center gap-4 group">
                  <div className="flex flex-col min-w-[120px]">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{a.name}</span>
                    <span className="text-[10px] text-slate-400 font-bold uppercase">{a.role} ({a.projectCount} projs)</span>
                  </div>
                  <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, (a.avgDelay / Math.max(...analytics.assigneeData.map(d => d.avgDelay))) * 100)}%` }}
                      className={cn(
                        "h-full rounded-full transition-all duration-1000",
                        a.avgDelay > 2 ? "bg-rose-500" : a.avgDelay > 1 ? "bg-amber-500" : "bg-emerald-500"
                      )}
                    />
                  </div>
                  <span className={cn(
                    "text-xs font-mono font-bold w-12 text-right",
                    a.avgDelay > 2 ? "text-rose-500" : a.avgDelay > 1 ? "text-amber-500" : "text-emerald-500"
                  )}>{a.avgDelay}w</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Delay by Client Size */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-6 flex items-center gap-3">
            <Layout size={18} className="text-cyan-500" />
            Client Size Bottlenecks
          </h3>
          <div className="h-[250px]">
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
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} stroke="rgba(255,255,255,0.1)" />
                  ))}
                </Pie>
                <Tooltip 
                   contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                   itemStyle={{ color: '#fff' }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Delay by Integration Type */}
        <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-6 flex items-center gap-3">
            <Zap size={18} className="text-indigo-500" />
            Complexity Analysis (Integration Type)
          </h3>
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.typeData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" opacity={0.1} />
                <XAxis dataKey="name" fontSize={9} axisLine={false} tickLine={false} stroke="#94a3b8" />
                <YAxis fontSize={10} axisLine={false} tickLine={false} stroke="#94a3b8" />
                <Tooltip 
                   contentStyle={{ backgroundColor: '#0f172a', border: 'none', borderRadius: '12px', fontSize: '10px' }}
                   itemStyle={{ color: '#818cf8' }}
                />
                <Bar dataKey="avgDelay" fill="#6366f1" radius={[4, 4, 0, 0]} />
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
