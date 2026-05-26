import React from 'react';

export function ToggleSwitch({ checked, onChange, disabled }: { checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; }) {
  return (
    <label className={`flex items-center ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}>
      <div className="relative">
        <input 
          type="checkbox" 
          checked={checked} 
          onChange={e => onChange(e.target.checked)} 
          disabled={disabled}
          className="sr-only" 
        />
        <div className={`block w-8 h-4 rounded-full ${checked ? 'bg-cyan-500' : 'bg-slate-200 dark:bg-slate-800'}`}></div>
        <div className={`dot absolute left-0 top-0 bg-white dark:bg-slate-900 w-4 h-4 rounded-full transition-transform duration-200 border-2 ${checked ? 'translate-x-full border-cyan-500' : 'border-slate-300 dark:border-slate-600'}`}></div>
      </div>
    </label>
  );
}
