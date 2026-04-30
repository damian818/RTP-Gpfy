import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import { TeamMemberForecast } from '../types';

export function ForecastChart({ forecasts, maxCapacity }: { forecasts: TeamMemberForecast[], maxCapacity: number }) {
  // Transform data for Recharts
  // We need an array where each object is a week, and has a key for each member's hours.
  
  if (!forecasts || forecasts.length === 0) return null;

  const chartData = forecasts[0].aggregatedForecast.map((week, index) => {
    const dataPoint: any = { name: week.dateStr, weekIndex: week.weekIndex };
    forecasts.forEach(member => {
      dataPoint[member.name] = member.aggregatedForecast[index]?.hours || 0;
    });
    return dataPoint;
  });

    const colors = ['#06b6d4', '#10b981', '#f59e0b', '#f43f5e', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316'];

  return (
    <div className="h-96 w-full bg-white dark:bg-slate-900/50 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col transition-colors duration-200 mt-6">
      <h3 className="text-base font-bold text-slate-800 dark:text-slate-300 uppercase tracking-widest mb-6">{chartData.length}-Week Capacity Projection (Trend)</h3>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 5, right: 30, left: 0, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" className="dark:stroke-slate-800" />
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 13, fontWeight: 500}} dy={15} />
          <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 13, fontWeight: 500}} dx={-15} />
          <Tooltip 
            contentStyle={{ borderRadius: '12px', border: 'none', backgroundColor: 'var(--color-slate-900)', color: '#f8fafc', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
            itemStyle={{ fontWeight: 600, fontSize: '14px' }}
            labelStyle={{ color: '#94a3b8', fontSize: '14px', marginBottom: '8px', fontWeight: 500 }}
          />
          <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '14px', color: '#64748b', fontWeight: 500 }} />
          
          <ReferenceLine y={maxCapacity} stroke="#f43f5e" strokeDasharray="5 5" label={{ position: 'top', value: 'CAPACITY LIMIT', fill: '#f43f5e', fontSize: 12, fontWeight: 800 }} />
          
          {forecasts.map((member, i) => (
            <Line 
              key={member.id} 
              type="monotone" 
              dataKey={member.name} 
              stroke={colors[i % colors.length]} 
              strokeWidth={3}
              activeDot={{ r: 6 }} 
              dot={{ r: 4, strokeWidth: 2 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
