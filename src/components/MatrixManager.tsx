import { useState, useMemo } from 'react';
import { StageStandard, StageName, ClientSize } from '../types';
import { Save, AlertCircle, Plus, Trash2, Loader2, ChevronUp, ChevronDown } from 'lucide-react';

export function MatrixManager({ matrix, onUpdateMatrix, isSaving }: { matrix: StageStandard[], onUpdateMatrix: (m: StageStandard[]) => void, isSaving?: boolean }) {
  const [localMatrix, setLocalMatrix] = useState<StageStandard[]>(matrix);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const groupedStages = useMemo(() => {
    const stages: string[] = [];
    const map = new Map<string, { mmkt?: StageStandard, ent?: StageStandard }>();
    localMatrix.forEach(m => {
      if (!map.has(m.stageName)) {
        map.set(m.stageName, {});
        stages.push(m.stageName);
      }
      const entry = map.get(m.stageName)!;
      if (m.clientSize === 'Mid-Market') entry.mmkt = m;
      if (m.clientSize === 'Enterprise') entry.ent = m;
    });
    return stages.map(name => ({ name, ...map.get(name)! }));
  }, [localMatrix]);

  const handleUpdate = (id: string, field: keyof StageStandard, value: any) => {
    setLocalMatrix(prev => prev.map(m => m.id === id ? { ...m, [field]: value } : m));
    if (error) setError(null);
  };

  const handleRenameStage = (oldName: string, newName: string) => {
    setLocalMatrix(prev => prev.map(m => m.stageName === oldName ? { ...m, stageName: newName } : m));
    if (error) setError(null);
  };

  const handleDeleteStage = (stageName: string) => {
    setLocalMatrix(prev => prev.filter(m => m.stageName !== stageName));
    if (error) setError(null);
  };

  const handleMoveStage = (index: number, direction: 'up' | 'down') => {
    const newStages = [...groupedStages];
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= newStages.length) return;

    // Swap in grouped stages
    const temp = newStages[index];
    newStages[index] = newStages[targetIdx];
    newStages[targetIdx] = temp;

    // Reconstruct localMatrix based on new order
    const reorderedMatrix: StageStandard[] = [];
    newStages.forEach(g => {
      if (g.mmkt) reorderedMatrix.push(g.mmkt);
      if (g.ent) reorderedMatrix.push(g.ent);
    });
    setLocalMatrix(reorderedMatrix);
  };

  const handleAddStage = () => {
    const newStageName = "New Stage " + Math.round(Math.random() * 1000);
    const m1: StageStandard = { id: `stg_${Math.random()}`, stageName: newStageName, clientSize: 'Mid-Market', expectedHoursPM: 0, expectedHoursFA: 0, avgDurationWeeks: 0 };
    const m2: StageStandard = { id: `stg_${Math.random()}`, stageName: newStageName, clientSize: 'Enterprise', expectedHoursPM: 0, expectedHoursFA: 0, avgDurationWeeks: 0 };
    setLocalMatrix(prev => [...prev, m1, m2]);
    if (error) setError(null);
  };

  const handleSave = () => {
    for (let i = 0; i < localMatrix.length; i++) {
        const m = localMatrix[i];
        if (typeof m.expectedHoursPM !== 'number' || isNaN(m.expectedHoursPM) || m.expectedHoursPM < 0) {
            setError(`(${m.stageName}): Expected PM hours must be a non-negative number.`);
            return;
        }
        if (typeof m.expectedHoursFA !== 'number' || isNaN(m.expectedHoursFA) || m.expectedHoursFA < 0) {
            setError(`(${m.stageName}): Expected FA hours must be a non-negative number.`);
            return;
        }
        if (typeof m.avgDurationWeeks !== 'number' || isNaN(m.avgDurationWeeks) || m.avgDurationWeeks < 0) {
            setError(`(${m.stageName}): Average duration weeks must be a non-negative number.`);
            return;
        }
    }
    setError(null);
    onUpdateMatrix(localMatrix);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  return (
    <div className="w-full text-base flex flex-col gap-4">
      <div className="flex justify-between items-start">
        <div className="flex gap-3 items-center">
          <button 
            onClick={handleSave} 
            disabled={isSaving}
            className="flex items-center gap-1 text-sm bg-cyan-600 text-white px-3 py-1.5 rounded-lg hover:bg-cyan-500 transition-colors shadow-[0_0_10px_rgba(8,145,178,0.2)] disabled:opacity-50"
          >
            {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {isSaving ? 'Syncing...' : 'Save Changes'}
          </button>
          <button onClick={handleAddStage} className="flex items-center gap-1 text-sm bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 px-3 py-1.5 rounded-lg hover:bg-slate-300 dark:hover:bg-slate-700 transition-colors font-medium border border-slate-300 dark:border-slate-700">
            <Plus size={16} /> Add Stage
          </button>
          {saveSuccess && <span className="text-sm text-emerald-500 font-bold ml-2 animate-pulse">Saved!</span>}
        </div>
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 px-3 py-1.5 rounded-lg flex items-center gap-2 text-sm animate-pulse">
            <AlertCircle size={16} />
            {error}
          </div>
        )}
      </div>
      
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-[600px] overflow-y-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase tracking-widest font-bold border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10 shadow-sm">
            <tr>
              <th className="p-3 whitespace-nowrap">Stage Name</th>
              <th className="p-3 text-center border-l border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800" colSpan={3}>Mid-Market</th>
              <th className="p-3 text-center border-l border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800" colSpan={3}>Enterprise</th>
              <th className="p-3 w-10"></th>
            </tr>
            <tr className="text-xs">
              <th className="p-2 border-b border-slate-200 dark:border-slate-700"></th>
              <th className="p-2 border-l border-slate-200 dark:border-slate-700 border-b">PM Hrs/Wk</th>
              <th className="p-2 border-l border-slate-200 dark:border-slate-700 border-b">FA Hrs/Wk</th>
              <th className="p-2 border-b border-slate-200 dark:border-slate-700">Avg Dur (Wks)</th>
              <th className="p-2 border-l border-slate-200 dark:border-slate-700 border-b">PM Hrs/Wk</th>
              <th className="p-2 border-l border-slate-200 dark:border-slate-700 border-b">FA Hrs/Wk</th>
              <th className="p-2 border-b border-slate-200 dark:border-slate-700">Avg Dur (Wks)</th>
              <th className="p-2 border-b border-slate-200 dark:border-slate-700"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50 text-slate-800 dark:text-slate-100">
            {groupedStages.map((g, i) => (
              <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 bg-white dark:bg-slate-900/10 transition-colors">
                <td className="p-3 font-semibold text-slate-900 dark:text-slate-200">
                  <div className="flex items-center gap-2 group/row">
                    <div className="flex flex-col opacity-0 group-hover/row:opacity-100 transition-opacity">
                      <button onClick={() => handleMoveStage(i, 'up')} disabled={i === 0} className="text-slate-400 hover:text-cyan-500 disabled:opacity-30"><ChevronUp size={14} /></button>
                      <button onClick={() => handleMoveStage(i, 'down')} disabled={i === groupedStages.length - 1} className="text-slate-400 hover:text-cyan-500 disabled:opacity-30"><ChevronDown size={14} /></button>
                    </div>
                    <input 
                      type="text" 
                      value={g.name} 
                      onChange={e => handleRenameStage(g.name, e.target.value)} 
                      className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-cyan-500 rounded px-2 py-1 outline-none text-slate-900 dark:text-slate-200 transition-colors font-semibold"
                    />
                  </div>
                </td>
                
                {/* Mid-Market Fields */}
                <td className="p-2 border-l border-slate-200 dark:border-slate-800/50">
                  {g.mmkt ? (
                    <input type="number" min="0" step="0.5" value={g.mmkt.expectedHoursPM === null || isNaN(g.mmkt.expectedHoursPM) ? '' : g.mmkt.expectedHoursPM} onChange={e => handleUpdate(g.mmkt!.id, 'expectedHoursPM', e.target.value === '' ? NaN : Number(e.target.value))} className="w-16 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-cyan-500 rounded px-2 py-1 outline-none text-right font-mono text-slate-900 dark:text-slate-200 transition-colors" />
                  ) : <span className="text-slate-400">-</span>}
                </td>
                <td className="p-2 border-l border-slate-200 dark:border-slate-800/50">
                  {g.mmkt ? (
                    <input type="number" min="0" step="0.5" value={g.mmkt.expectedHoursFA === null || isNaN(g.mmkt.expectedHoursFA) ? '' : g.mmkt.expectedHoursFA} onChange={e => handleUpdate(g.mmkt!.id, 'expectedHoursFA', e.target.value === '' ? NaN : Number(e.target.value))} className="w-16 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-cyan-500 rounded px-2 py-1 outline-none text-right font-mono text-slate-900 dark:text-slate-200 transition-colors" />
                  ) : <span className="text-slate-400">-</span>}
                </td>
                <td className="p-2">
                   {g.mmkt ? (
                    <input type="number" min="0" step="0.5" value={g.mmkt.avgDurationWeeks === null || isNaN(g.mmkt.avgDurationWeeks) ? '' : g.mmkt.avgDurationWeeks} onChange={e => handleUpdate(g.mmkt!.id, 'avgDurationWeeks', e.target.value === '' ? NaN : Number(e.target.value))} className="w-16 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-cyan-500 rounded px-2 py-1 outline-none text-right font-mono text-slate-900 dark:text-slate-200 transition-colors" />
                   ) : <span className="text-slate-400">-</span>}
                </td>

                {/* Enterprise Fields */}
                <td className="p-2 border-l border-slate-200 dark:border-slate-800/50">
                 {g.ent ? (
                    <input type="number" min="0" step="0.5" value={g.ent.expectedHoursPM === null || isNaN(g.ent.expectedHoursPM) ? '' : g.ent.expectedHoursPM} onChange={e => handleUpdate(g.ent!.id, 'expectedHoursPM', e.target.value === '' ? NaN : Number(e.target.value))} className="w-16 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-cyan-500 rounded px-2 py-1 outline-none text-right font-mono text-slate-900 dark:text-slate-200 transition-colors" />
                  ) : <span className="text-slate-400">-</span>}
                </td>
                <td className="p-2 border-l border-slate-200 dark:border-slate-800/50">
                 {g.ent ? (
                    <input type="number" min="0" step="0.5" value={g.ent.expectedHoursFA === null || isNaN(g.ent.expectedHoursFA) ? '' : g.ent.expectedHoursFA} onChange={e => handleUpdate(g.ent!.id, 'expectedHoursFA', e.target.value === '' ? NaN : Number(e.target.value))} className="w-16 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-cyan-500 rounded px-2 py-1 outline-none text-right font-mono text-slate-900 dark:text-slate-200 transition-colors" />
                  ) : <span className="text-slate-400">-</span>}
                </td>
                <td className="p-2">
                  {g.ent ? (
                    <input type="number" min="0" step="0.5" value={g.ent.avgDurationWeeks === null || isNaN(g.ent.avgDurationWeeks) ? '' : g.ent.avgDurationWeeks} onChange={e => handleUpdate(g.ent!.id, 'avgDurationWeeks', e.target.value === '' ? NaN : Number(e.target.value))} className="w-16 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 focus:border-cyan-500 rounded px-2 py-1 outline-none text-right font-mono text-slate-900 dark:text-slate-200 transition-colors" />
                  ) : <span className="text-slate-400">-</span>}
                </td>

                <td className="p-2">
                  <button onClick={() => handleDeleteStage(g.name)} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded transition-colors" title="Delete Stage">
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
