import React, { useState, useMemo, useEffect } from 'react';
import { TeamMember, Role } from '../types';
import { Plus, Trash2, Save, AlertCircle, Loader2, Search } from 'lucide-react';

export function TeamManager({ teamMembers, onUpdateTeam, isSaving }: { teamMembers: TeamMember[], onUpdateTeam: (t: TeamMember[]) => void, isSaving?: boolean }) {
  const [localTeam, setLocalTeam] = useState<TeamMember[]>(teamMembers);

  // Sync with props when coming from API
  useEffect(() => {
    setLocalTeam(teamMembers);
  }, [teamMembers]);
  const [error, setError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  
  // Filtering & Sorting State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterRole, setFilterRole] = useState<string>('All Roles');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const filteredAndSortedTeam = useMemo(() => {
    return localTeam
      .filter(t => {
        const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesRole = filterRole === 'All Roles' || t.roles.includes(filterRole as Role);
        return matchesSearch && matchesRole;
      })
      .sort((a, b) => {
        const valA = a.name.toLowerCase();
        const valB = b.name.toLowerCase();
        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
  }, [localTeam, searchQuery, filterRole, sortDirection]);

  const handleUpdate = (id: string, field: keyof TeamMember, value: string) => {
    setLocalTeam(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t));
    if (error) setError(null);
  };

  const handleRoleChange = (id: string, role: Role, checked: boolean) => {
    setLocalTeam(prev => prev.map(t => {
      if (t.id === id) {
        const newRoles = checked ? [...t.roles, role] : t.roles.filter(r => r !== role);
        return { ...t, roles: newRoles };
      }
      return t;
    }));
    if (error) setError(null);
  };

  const handleAdd = () => {
    const newMember: TeamMember = {
      id: `u${Math.random().toString(36).substr(2, 9)}`,
      name: 'New Team Member',
      roles: ['PM']
    };
    setLocalTeam([newMember, ...localTeam]);
    if (error) setError(null);
  };

  const handleDelete = (id: string) => {
    setLocalTeam(prev => prev.filter(t => t.id !== id));
    if (error) setError(null);
  };

  const handleSave = () => {
    for (let i = 0; i < localTeam.length; i++) {
        const t = localTeam[i];
        if (!t.name || t.name.trim() === '') {
            setError(`Row ${i + 1}: Name is required.`);
            return;
        }
    }
    setError(null);
    onUpdateTeam(localTeam);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  return (
    <div className="w-full text-base">
      <div className="flex flex-col gap-4 mb-6">
        <div className="flex justify-between items-start">
          <div className="flex gap-2 items-center">
            <button onClick={handleAdd} className="flex items-center gap-1 text-sm bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-3 py-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors">
              <Plus size={16} /> Add Member
            </button>
            <button 
              onClick={handleSave} 
              disabled={isSaving}
              className="flex items-center gap-1 text-sm bg-cyan-600 text-white px-3 py-1.5 rounded hover:bg-cyan-500 transition-colors shadow-[0_0_10px_rgba(8,145,178,0.2)] disabled:opacity-50 font-bold"
            >
              {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              {isSaving ? 'Syncing...' : 'Save Changes'}
            </button>
            {saveSuccess && <span className="text-sm text-emerald-500 font-bold ml-2 animate-pulse">Changes Saved!</span>}
          </div>
          {error && (
            <div className="bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 px-3 py-1.5 rounded flex items-center gap-2 text-sm animate-pulse">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input 
              type="text" 
              placeholder="Search member..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:border-cyan-500"
            />
          </div>
          <select value={filterRole} onChange={e => setFilterRole(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option>All Roles</option>
            <option>PM</option>
            <option>FA</option>
          </select>
        </div>
      </div>
      
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-[600px] overflow-y-auto shadow-sm">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase tracking-widest font-bold border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10 shadow-sm">
            <tr>
              <th className="p-3 cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')}>
                <div className="flex items-center gap-1">
                  Name {sortDirection === 'asc' ? '↑' : '↓'}
                </div>
              </th>
              <th className="p-3">Role</th>
              <th className="p-3 text-center w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50 text-slate-800 dark:text-slate-100">
            {filteredAndSortedTeam.length === 0 ? (
              <tr>
                <td colSpan={3} className="p-8 text-center text-slate-400 italic bg-white dark:bg-slate-900 flex flex-col items-center gap-2">
                  <Search size={32} className="opacity-20 mb-2" />
                  No members match your criteria.
                </td>
              </tr>
            ) : filteredAndSortedTeam.map(t => (
              <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 bg-white dark:bg-slate-900/10">
                <td className="p-2">
                  <input type="text" value={t.name} onChange={e => handleUpdate(t.id, 'name', e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded px-2 py-1 outline-none text-slate-900 dark:text-slate-200" />
                </td>
                <td className="p-2">
                  <div className="flex gap-4">
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={t.roles.includes('PM')} onChange={e => handleRoleChange(t.id, 'PM', e.target.checked)} className="accent-cyan-600" />
                      <span className="text-slate-700 dark:text-slate-300">PM</span>
                    </label>
                    <label className="flex items-center gap-1 cursor-pointer">
                      <input type="checkbox" checked={t.roles.includes('FA')} onChange={e => handleRoleChange(t.id, 'FA', e.target.checked)} className="accent-cyan-600" />
                      <span className="text-slate-700 dark:text-slate-300">FA</span>
                    </label>
                  </div>
                </td>
                <td className="p-2 text-center text-slate-400 dark:text-slate-500">
                  <button onClick={() => handleDelete(t.id)} className="hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-500/10 transition-colors"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
