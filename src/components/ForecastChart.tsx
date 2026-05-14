import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, ReferenceArea } from 'recharts';
import { TeamMemberForecast } from '../types';

export function ForecastChart({ 
  forecasts, 
  maxCapacity, 
  onWeekClick,
  selectedWeekIndex 
}: { 
  forecasts: TeamMemberForecast[], 
  maxCapacity: number,
  onWeekClick?: (index: number) => void,
  selectedWeekIndex?: number
}) {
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
    <div className="h-96 w-full bg-white dark:bg-slate-900/50 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col transition-colors duration-200 mt-6 relative">
      <div className="flex justify-between items-center mb-6">
        <h3 className="text-base font-bold text-slate-800 dark:text-slate-300 uppercase tracking-widest">{chartData.length}-Week Capacity Projection</h3>
        {selectedWeekIndex !== undefined && (
          <div className="text-[10px] bg-cyan-500/10 text-cyan-500 px-2 py-1 rounded font-black tracking-widest uppercase animate-pulse">
            Selected: {Number(selectedWeekIndex) === 0 ? 'Current Week' : `Week ${selectedWeekIndex}`} ({chartData[selectedWeekIndex]?.name})
          </div>
        )}
      </div>
      <div className="flex-1 w-full min-h-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart 
            data={chartData} 
            margin={{ top: 5, right: 30, left: 0, bottom: 20 }}
            onClick={(data) => {
            if (data && data.activeTooltipIndex !== undefined && onWeekClick) {
              onWeekClick(Number(data.activeTooltipIndex));
            }
          }}
        >
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#cbd5e1" className="dark:stroke-slate-800" />
          <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 13, fontWeight: 500}} dy={15} />
          <YAxis axisLine={false} tickLine={false} tick={{fill: '#64748b', fontSize: 13, fontWeight: 500}} dx={-15} />
          <Tooltip 
            cursor={{ stroke: '#06b6d4', strokeWidth: 2, strokeDasharray: '5 5' }}
            content={({ active, label, payload }) => {
              if (active && payload && payload.length) {
                return (
                  <div className="bg-slate-900 border border-white/10 rounded-2xl shadow-2xl p-4 min-w-[200px]">
                    <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 border-b border-white/5 pb-2">
                       Forecast: {label}
                    </div>
                    <div className="space-y-2">
                      {[...(payload || [])].sort((a, b) => ((b.value as number) || 0) - ((a.value as number) || 0)).map((item, index) => (
                        <div key={index} className="flex justify-between items-center gap-4">
                          <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }}></div>
                            <span className="text-xs font-bold text-slate-200">{item.name}</span>
                          </div>
                          <span className="text-xs font-mono font-bold text-white leading-none">{item.value}h</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 pt-2 border-t border-white/5 flex justify-between items-center">
                      <span className="text-[9px] font-bold text-slate-500 uppercase">Total Load</span>
                      <span className="text-sm font-mono font-black text-cyan-400">
                        {payload.reduce((acc, curr) => acc + (curr.value as number), 0)}h
                      </span>
                    </div>
                  </div>
                );
              }
              return null;
            }}
          />
          <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '14px', color: '#64748b', fontWeight: 500 }} />
          
          <ReferenceLine y={maxCapacity} stroke="#f43f5e" strokeDasharray="5 5" label={{ position: 'top', value: 'CAPACITY LIMIT', fill: '#f43f5e', fontSize: 12, fontWeight: 800 }} />
          
          {selectedWeekIndex !== undefined && chartData[selectedWeekIndex] && (
            <ReferenceArea 
              x1={chartData[selectedWeekIndex].name} 
              x2={chartData[selectedWeekIndex + 1]?.name || chartData[selectedWeekIndex].name} 
              fill="#06b6d4" 
              fillOpacity={0.05} 
            />
          )}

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
    </div>
  );
}
