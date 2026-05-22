import { ProjectForecast } from '../types';
import { cn } from '../lib/utils';
import { FolderGit2, Calendar, Clock } from 'lucide-react';

interface DrillDownListProps {
  projects: ProjectForecast[];
  title?: string;
  emptyMessage?: string;
  maxHeight?: string;
}

export function DrillDownList({ projects, title, emptyMessage = "No matching projects.", maxHeight = "max-h-[300px]" }: DrillDownListProps) {
  if (projects.length === 0) {
    return <div className="text-[10px] text-slate-500 italic py-4 text-center">{emptyMessage}</div>;
  }

  return (
    <div className="flex flex-col gap-2">
      {title && (
        <div className="text-[10px] font-black uppercase tracking-widest text-cyan-500/80 mb-1 border-b border-white/5 pb-1 flex items-center gap-1.5">
          <FolderGit2 size={10} />
          {title}
        </div>
      )}
      <div className={cn("overflow-y-auto pr-1 customize-scrollbar space-y-1.5", maxHeight)}>
        {projects.map(p => (
          <div 
            key={p.id} 
            className="group/item bg-white/5 hover:bg-white/10 p-2.5 rounded-xl border border-white/5 transition-all duration-200"
          >
            <div className="flex justify-between items-start gap-2 mb-1.5">
              <span className="text-xs font-bold text-white group-hover/item:text-cyan-400 transition-colors truncate">
                {p.name}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {(p.isQuickProject || p.name.toUpperCase().includes('(QP)')) && (
                  <span className="text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-tighter bg-amber-500/20 text-amber-300 border border-amber-500/30" title="Quick Project">
                    QP
                  </span>
                )}
                <span className={cn(
                  "text-[8px] px-1.5 py-0.5 rounded font-black uppercase tracking-tighter shrink-0 border",
                  p.clientSize === 'Enterprise' 
                    ? "bg-cyan-500/20 text-cyan-300 border-cyan-500/30" 
                    : "bg-slate-500/20 text-slate-300 border-slate-500/30"
                )}>
                  {p.clientSize === 'Enterprise' ? 'ENT' : 'MM'}
                </span>
              </div>
            </div>
            
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <div className="flex items-center gap-1 text-[9px] text-slate-400 font-medium">
                <Calendar size={10} className="text-slate-500" />
                {p.stage}
              </div>
              <div className="flex items-center gap-1 text-[9px] text-slate-500 font-mono">
                <Clock size={10} className={cn(p.weeksInStage > 3 ? "text-rose-500" : "text-emerald-500")} />
                {p.weeksInStage}w
              </div>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-2 pt-2 border-t border-white/5 flex justify-between items-center px-1">
        <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Total Projects</span>
        <span className="text-[10px] font-mono text-cyan-400 font-bold">{projects.length}</span>
      </div>
    </div>
  );
}
