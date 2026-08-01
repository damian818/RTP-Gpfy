import { useState, useMemo, useEffect } from 'react';
import { generateTeamForecasts } from './lib/domain';
import { exportToCSV, cn } from './lib/utils';
import { getExpectedDuration } from './lib/domain';
import { Heatmap } from './components/Heatmap';
import { ForecastChart } from './components/ForecastChart';
import { ToggleSwitch } from './components/ToggleSwitch';
import { ProjectManager } from './components/ProjectManager';
import { MatrixManager } from './components/MatrixManager';
import { TeamManager } from './components/TeamManager';
import { BackupPlansManager } from './components/BackupPlansManager';
import { Chatbot } from './components/Chatbot';
import { differenceInWeeks, isValid, parseISO } from 'date-fns';
import { Reports } from './components/Reports';
import { ChartGantt, ClipboardList, Timer, TrendingUp, LayoutDashboard, ListTodo, Download, Settings2, ShieldAlert, TableProperties, Users, Moon, Sun, Menu, X, Cpu, ChevronLeft, ChevronRight, Loader2, Save, ChevronDown, Info, Filter, Search, Clock, Zap, BarChart3, LogOut, User, Activity, Umbrella, Trash2, Edit3 } from 'lucide-react';
import { Project, TeamMember, StageStandard, AssignmentChange, ProjectForecast, UserSettings, BackupPlan } from './types';
import { api } from './services/api';
import { motion, AnimatePresence } from 'motion/react';
import { supabase } from './lib/supabase';
import { Login } from './components/Login';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { ActionTracker } from './components/ActionTracker';
import { McpIntegrationTab } from './components/McpIntegrationTab';

import { DrillDownList } from './components/DrillDownList';

const REQUIRED_DOMAIN = 'gappify.com';

const Logo = ({ size = 20, className = "" }: { size?: number, className?: string }) => (
  <div className={`relative flex items-center justify-center ${className}`} style={{ width: size * 1.5, height: size * 1.5 }}>
    <ChartGantt size={size * 1.2} className="text-white" />
  </div>
);

function KPICard({ title, value, label, drillDown, icon, colorClass = "text-slate-800 dark:text-slate-100", index = 0 }: { title: string, value: string | number, label: string, drillDown?: React.ReactNode, icon?: React.ReactNode, colorClass?: string, index?: number }) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <motion.div 
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ 
        duration: 0.4, 
        delay: index * 0.05, 
        ease: [0.215, 0.61, 0.355, 1] 
      }}
      className={`relative transition-all duration-300 ${isHovered ? 'z-[100]' : 'z-10'}`}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className={`h-full bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col relative group transition-all duration-300 ${isHovered ? 'border-cyan-500/50 shadow-lg -translate-y-1' : ''} overflow-hidden`}>
        {/* Background Decor */}
        <div className={`absolute -right-4 -top-4 transition-all duration-500 pointer-events-none ${isHovered ? 'opacity-15 scale-110' : 'opacity-5'}`}>
          {icon && <div className="scale-[2.5]">{icon}</div>}
        </div>

        <div className="flex justify-between items-start mb-0.5 relative z-10">
          <div className="flex items-center gap-1.5">
            {icon && (
              <div className={`p-1 rounded-lg transition-all duration-300 ${isHovered ? 'bg-cyan-500 text-white scale-110 shadow-md shadow-cyan-500/20' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                {icon}
              </div>
            )}
            <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">{title}</span>
          </div>
          {drillDown && (
            <Info 
              size={12} 
              className={`transition-colors duration-300 ${isHovered ? 'text-cyan-500' : 'text-slate-300 dark:text-slate-600'}`} 
            />
          )}
        </div>
        
        <div className="flex items-baseline gap-1.5 relative z-10">
          <span className={`text-2xl font-black font-mono tracking-tighter ${colorClass}`}>{value}</span>
          <span className="text-[10px] font-bold text-slate-400 uppercase">{label}</span>
        </div>
      </div>
      
      <AnimatePresence>
        {isHovered && drillDown && (
          <motion.div 
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.98 }}
            className="absolute top-full left-0 right-0 mt-3 p-4 bg-slate-900 dark:bg-slate-800 text-white rounded-xl shadow-2xl z-[110] border border-white/10 before:content-[''] before:absolute before:-top-2 before:left-8 before:w-4 before:h-4 before:bg-slate-900 before:dark:bg-slate-800 before:rotate-45 before:border-l before:border-t before:border-white/10 pointer-events-auto"
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-400 mb-3 pb-1.5 border-b border-white/5 flex items-center gap-2">
              <TrendingUp size={10} />
              Insights & Data
            </div>
            <div className="text-slate-300 overflow-hidden">
              {drillDown}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

export default function App() {
  const [user, setUser] = useState<SupabaseUser | null>(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'dashboard' | 'projects' | 'reports' | 'matrix' | 'team' | 'settings' | 'backups' | 'action_tracker' | 'mcp'>('dashboard');

  const apiFetch = async (url: string, options: RequestInit = {}) => {
    try {
      const sessionData = await supabase.auth.getSession();
      const token = sessionData.data.session?.access_token || '';
      const email = user?.email || '';
      const name = user?.user_metadata?.full_name || user?.user_metadata?.name || email.split('@')[0] || '';
      
      const headers: any = {
        'Content-Type': 'application/json',
        ...options.headers,
        'x-user-email': email,
        'x-user-name': name,
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      };

      const res = await fetch(url, { ...options, headers });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || errData.message || `API request failed with status ${res.status}`);
      }
      return res.json();
    } catch (error: any) {
      console.error('API fetch error:', error);
      throw error;
    }
  };
  // States
  const [projects, setProjects] = useState<Project[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [matrix, setMatrix] = useState<StageStandard[]>([]);
  const [history, setHistory] = useState<AssignmentChange[]>([]);
  const [backupPlans, setBackupPlans] = useState<BackupPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [isFirstLoad, setIsFirstLoad] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isSettingsSaving, setIsSettingsSaving] = useState(false);
  const [settingsSaveSuccess, setSettingsSaveSuccess] = useState(false);
  
  // Dashboard Section states
  const [isHeatmapExpanded, setIsHeatmapExpanded] = useState(true);
  const [isChartExpanded, setIsChartExpanded] = useState(true);
  const [selectedWeekIndex, setSelectedWeekIndex] = useState(0);
  
  // Settings
  const [maxCapacity, setMaxCapacity] = useState(35);
  const [sandboxMode, setSandboxMode] = useState(false);
  const [forecastWeeks, setForecastWeeks] = useState(5);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [filterMyProjects, setFilterMyProjects] = useState(false);

  // User Settings
  const DEFAULT_SETTINGS: UserSettings = {
    defaultActiveOnly: true,
    defaultMyProjectsOnly: false,
    theme: 'system',
    forecastWeeks: 5,
    maxCapacity: 35,
    sandboxMode: false,
    gChatWebhookUrl: '',
    nudgeWebhookUrl: '',
    massiveNudgeWebhookUrl: '',
    victoryWebhookUrl: '',
    churnWebhookUrl: '',
    staleDays: 7,
    nudgeTemplate: '🔔 *Update Reminder:* {{ProjectName}}\n\nHey {{AssignedPM}} & {{AssignedFA}}, just a friendly nudge to provide a quick status update for *{{ProjectName}}*. It\'s currently in the _{{Stage}}_ stage.\n\n🔗 <{{AppURL}}|Open Resource Manager>',
    massiveNudgeTemplate: '🗓️ *Daily Project Health Check*\n\nWe found *{{StaleCount}}* projects that haven\'t received an update in more than {{StaleDays}} days. \n\n{{StaleList}}\n\n🚀 _"Clear communication is the bridge between confusion and clarity."_\n\n🔗 <{{AppURL}}|View all projects>',
    victoryTemplate: '🎉 *VICTORY:* {{ProjectName}} is Complete! 🏆\n\nHuge congrats to the project team: {{AssignedPM}} & {{AssignedFA}}! \n\n*Project Stats:* \n⏱️ Duration: {{Duration}}\n📍 Final Stage: {{Stage}}\n📊 Efficiency: {{Efficiency}}\n\n✨ *AI Journey Retrospective:* \n{{AIMagic}}\n\nGreat job everyone! 🎊',
    churnTemplate: '📉 *Project Update:* {{ProjectName}} (Churned)\n\nProject *{{ProjectName}}* has been marked as churned. We want to acknowledge the dedicated efforts of {{AssignedPM}} and {{AssignedFA}} throughout this project.\n\n🔍 *AI Retrospective:* \n{{AIMagic}}\n\nLet\'s take these learnings forward to our next mission. 💪'
  };

  const [userSettings, setUserSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  
  // App Statuses states
  const [appStatuses, setAppStatuses] = useState<any[]>([]);
  const [loadingStatuses, setLoadingStatuses] = useState<boolean>(false);
  const [statusIdInput, setStatusIdInput] = useState('');
  const [statusLabelInput, setStatusLabelInput] = useState('');
  const [statusColorInput, setStatusColorInput] = useState('#64748B');
  const [editingStatusId, setEditingStatusId] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);

  const fetchAppStatuses = async () => {
    try {
      setLoadingStatuses(true);
      const sessionData = await supabase.auth.getSession();
      const token = sessionData.data.session?.access_token || '';
      const email = user?.email || '';
      const name = user?.user_metadata?.full_name || user?.user_metadata?.name || email.split('@')[0] || '';

      const response = await fetch('/api/gappify/statuses', {
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'x-user-email': email,
          'x-user-name': name
        }
      });
      if (response.ok) {
        const data = await response.json();
        setAppStatuses(data);
      }
    } catch (err) {
      console.error('Failed to fetch statuses in settings:', err);
    } finally {
      setLoadingStatuses(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'settings' && user?.email) {
      fetchAppStatuses();
    }
  }, [activeTab, user?.email]);

  const handleSaveAppStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusIdInput.trim() || !statusLabelInput.trim()) {
      setStatusError('Status ID and Label are required.');
      return;
    }
    setStatusError(null);

    try {
      const sessionData = await supabase.auth.getSession();
      const token = sessionData.data.session?.access_token || '';
      const email = user?.email || '';
      const name = user?.user_metadata?.full_name || user?.user_metadata?.name || email.split('@')[0] || '';

      const response = await fetch('/api/gappify/statuses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': token ? `Bearer ${token}` : '',
          'x-user-email': email,
          'x-user-name': name
        },
        body: JSON.stringify({
          id: statusIdInput.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          label: statusLabelInput.trim(),
          color: statusColorInput
        })
      });

      if (response.ok) {
        setStatusIdInput('');
        setStatusLabelInput('');
        setStatusColorInput('#64748B');
        setEditingStatusId(null);
        fetchAppStatuses();
      } else {
        const errData = await response.json();
        setStatusError(errData.message || 'Failed to save status.');
      }
    } catch (err: any) {
      setStatusError(err.message || 'Error saving status.');
    }
  };

  const handleDeleteAppStatus = async (id: string) => {
    setStatusError(null);
    try {
      const sessionData = await supabase.auth.getSession();
      const token = sessionData.data.session?.access_token || '';
      const email = user?.email || '';
      const name = user?.user_metadata?.full_name || user?.user_metadata?.name || email.split('@')[0] || '';

      const response = await fetch(`/api/gappify/statuses/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': token ? `Bearer ${token}` : '',
          'x-user-email': email,
          'x-user-name': name
        }
      });

      if (response.ok) {
        fetchAppStatuses();
      } else {
        const errData = await response.json();
        setStatusError(errData.message || 'Failed to delete status.');
      }
    } catch (err: any) {
      setStatusError(err.message || 'Error deleting status.');
    }
  };
  
  // Filters
  const [showRolePM, setShowRolePM] = useState(true);
  const [showRoleFA, setShowRoleFA] = useState(true);

  // Derived state
  const [isSupervisorMode, setIsSupervisorMode] = useState(true);

  // Derived state
  const currentUserMember = useMemo(() => {
    if (!user?.email) return null;
    const userEmail = user.email.trim().toLowerCase();
    return team.find(t => t.email?.trim().toLowerCase() === userEmail);
  }, [team, user]);

  const isManager = useMemo(() => {
    if (!user?.email) return false;
    const email = user.email.trim().toLowerCase();
    
    // Bootstrap: The primary user email is granted Manager status to prevent lockouts
    if (email === 'damian@gappify.com') {
      return isSupervisorMode;
    }
    
    // Broaden role check to be case-insensitive and match likely manual entries
    // Added trim() to ensure whitespace doesn't break access
    const role = currentUserMember?.adminRole?.trim().toLowerCase();
    const managerVariants = ['system manager', 'admin', 'administrator', 'manager', 'sys manager', 'supervisor'];
    return managerVariants.some(v => role === v) || role?.includes('manager') || role?.includes('admin');
  }, [currentUserMember, user?.email, isSupervisorMode]);

  const activeProjects = useMemo(() => {
    let filtered = projects;
    
    if (!includeInactive) {
      filtered = filtered.filter(p => !p.isChurned && !p.isCompleted && !p.isOnHold);
    }
    
    return filtered;
  }, [projects, includeInactive]);

  const viewProjects = useMemo(() => {
    if (filterMyProjects && currentUserMember) {
      const getLocalTodayString = (): string => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };
      const todayStr = getLocalTodayString();

      const isUserBackupForProject = (projectId: string, memberId: string): boolean => {
        return (backupPlans || []).some(plan => {
          if (plan.endDate) {
            const cleanEndDate = plan.endDate.substring(0, 10);
            if (cleanEndDate < todayStr) {
              return false;
            }
          }
          return (plan.coverages || []).some(cov => 
            cov.projectId === projectId && 
            (cov.backupPmId === memberId || cov.backupFaId === memberId)
          );
        });
      };

      return activeProjects.filter(p => 
        p.pmId === currentUserMember.id || 
        p.faId === currentUserMember.id || 
        isUserBackupForProject(p.id, currentUserMember.id)
      );
    }
    return activeProjects;
  }, [activeProjects, filterMyProjects, currentUserMember, backupPlans]);

  const forecasts = useMemo(() => {
    // Only forecast for active team members who have PM or FA roles assigned
    const activeTeam = team.filter(m => m.isActive !== false && (m.roles.includes('PM') || m.roles.includes('FA')));
    let filteredTeam = activeTeam;
    if (!showRolePM && !showRoleFA) filteredTeam = [];
    else if (!showRolePM) filteredTeam = activeTeam.filter(m => m.roles.includes('FA'));
    else if (!showRoleFA) filteredTeam = activeTeam.filter(m => m.roles.includes('PM'));
    
    // Forecast should always use global activeProjects to maintain team dependency data,
    // but the displayed set should react to filters if appropriate.
    return generateTeamForecasts(filteredTeam, activeProjects, matrix, maxCapacity, new Date(), forecastWeeks);
  }, [team, activeProjects, matrix, maxCapacity, forecastWeeks, showRolePM, showRoleFA]);

  const allForecastProjects = useMemo(() => {
    const seen = new Set<string>();
    const list: ProjectForecast[] = [];
    forecasts.forEach(member => {
      member.projects.forEach(p => {
        if (!seen.has(p.id)) {
          seen.add(p.id);
          list.push(p);
        }
      });
    });
    return list;
  }, [forecasts]);

  const selectedWeekMetrics = useMemo(() => {
    let total = 0;
    let pmTotal = 0;
    let faTotal = 0;

    forecasts.forEach(member => {
      if (selectedWeekIndex === 0) {
        total += member.currentTotalHours;
        pmTotal += member.currentPMHours;
        faTotal += member.currentFAHours;
      } else {
        const week = member.aggregatedForecast[selectedWeekIndex];
        if (week) {
          total += week.hours;
          // Note: TeamMemberForecast currently doesn't break down PM/FA hours in aggregatedForecast beyond Week 0.
          // For simplicity in this demo, we'll assume the same ratio or just show total.
          // But I can actually calculate it from projects if I wanted to be precise.
          member.projects.forEach(p => {
            const fw = p.forecast[selectedWeekIndex];
            if (fw) {
              // We'd need to know if the member is PM or FA for this project
              const isPM = p.pmId === member.id;
              const isFA = p.faId === member.id;
              if (isPM) pmTotal += fw.hours;
              if (isFA) faTotal += fw.hours;
            }
          });
        }
      }
    });

    return { total, pmTotal, faTotal };
  }, [forecasts, selectedWeekIndex]);

  const handleExport = () => {
    const flatData: any[] = [];
    forecasts.forEach(member => {
      member.projects.forEach(p => {
        flatData.push({
          TeamMember: member.name,
          MemberRoles: member.roles.join(', '),
          ProjectName: p.name,
          PM: team.find(t => t.id === p.pmId)?.name || '',
          FA: team.find(t => t.id === p.faId)?.name || '',
          ClientSize: p.clientSize,
          Stage: p.stage,
          IntegrationType: p.integrationType,
          WeeksInStage: p.weeksInStage,
          CurrentWeeklyHours: p.currentHours,
          Week1_Hrs: p.forecast[0]?.hours || 0,
          Week2_Hrs: p.forecast[1]?.hours || 0,
          Week3_Hrs: p.forecast[2]?.hours || 0,
          Week4_Hrs: p.forecast[3]?.hours || 0,
          Week5_Hrs: p.forecast[4]?.hours || 0,
        });
      });
    });
    exportToCSV(flatData, `capacity_forecast_${new Date().toISOString().split('T')[0]}.csv`);
  };

  const handleUpdateProjectSandbox = (updatedProject: Project) => {
    if (!sandboxMode) return;
    setProjects(prev => prev.map(p => p.id === updatedProject.id ? updatedProject : p));
  };

  const handleChatbotAddProject = (p: Partial<Project>) => {
    const newProj: Project = {
      id: `p${Math.random().toString(36).substr(2, 9)}`,
      name: p.name || 'New Project',
      pmId: p.pmId || team.find(t => t.roles.includes('PM'))?.id || '',
      faId: p.faId || team.find(t => t.roles.includes('FA'))?.id || '',
      clientSize: p.clientSize || 'Mid-Market',
      stage: p.stage || 'Initial',
      stageStartDate: new Date().toISOString(),
      integrationType: p.integrationType || 'Mixed Integration'
    };
    handleUpdateProjectsWithHistory([newProj, ...projects], []);
  };

  // Authentication check
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      const currentUser = session?.user ?? null;
      
      if (currentUser && currentUser.email) {
        setUser(currentUser);
        const domain = currentUser.email.toLowerCase().split('@')[1];
        if (domain !== 'gappify.com') {
          setActiveTab('action_tracker');
        }
      }
      setAuthChecking(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user ?? null;
      if (currentUser && currentUser.email) {
        setUser(currentUser);
        setAuthError(null);
        const domain = currentUser.email.toLowerCase().split('@')[1];
        if (domain !== 'gappify.com') {
          setActiveTab('action_tracker');
        }
      } else {
        setUser(null);
      }
      setAuthChecking(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setUser(null);
  };

  // Persistence logic (Load)
  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await api.getData();
        const bkpPlans = await api.getBackupPlans();
        // Filter out system stages from the matrix on load
        const systemStages = ['On Hold', 'Churned', 'Done'];
        const filteredMatrix = (data.matrix || []).filter(m => !systemStages.includes(m.stageName));
        setProjects(data.projects);
        setTeam(data.team);
        setMatrix(filteredMatrix);
        setHistory(data.history || []);
        setBackupPlans(bkpPlans || []);

        // Load global settings from Supabase
        try {
          const dbSettings = await api.getGlobalSettings();
          if (dbSettings) {
            applySettings(dbSettings);
          } else {
            // Fallback to local storage if global isn't fetched
            const savedSettings = localStorage.getItem('global_settings') || localStorage.getItem('settings_damian@gappify.com');
            if (savedSettings) {
              const parsed = JSON.parse(savedSettings);
              applySettings(parsed);
              // Save to global if it was just loaded from local Fallback for the first time
              if (isManager) {
                api.saveGlobalSettings(parsed).catch(console.error);
              }
            }
          }
        } catch (err) {
          console.error('Failed to load global settings:', err);
        }

        // Important: set isFirstLoad to false AFTER data is set to avoid immediate auto-save
        setTimeout(() => setIsFirstLoad(false), 500);
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [user?.email]);

  const applySettings = (parsed: UserSettings) => {
    // Merge with defaults to ensure new fields are populated for existing users
    const merged = { ...DEFAULT_SETTINGS, ...parsed };
    
    // Explicitly fallback if fields are empty strings (which might happen if "saved" while playing around)
    if (!merged.nudgeTemplate) merged.nudgeTemplate = DEFAULT_SETTINGS.nudgeTemplate;
    if (!merged.massiveNudgeTemplate) merged.massiveNudgeTemplate = DEFAULT_SETTINGS.massiveNudgeTemplate;
    if (!merged.victoryTemplate) merged.victoryTemplate = DEFAULT_SETTINGS.victoryTemplate;
    if (!merged.churnTemplate) merged.churnTemplate = DEFAULT_SETTINGS.churnTemplate;

    setUserSettings(merged);
    setIncludeInactive(!merged.defaultActiveOnly);
    setFilterMyProjects(merged.defaultMyProjectsOnly);
    setForecastWeeks(merged.forecastWeeks || 5);
    setMaxCapacity(merged.maxCapacity || 35);
    setSandboxMode(merged.sandboxMode || false);
    if (merged.theme === 'dark') setIsDarkMode(true);
    else if (merged.theme === 'light') setIsDarkMode(false);
  };

  // Auto-save logic (Debounced)
  useEffect(() => {
    if (isFirstLoad || isLoading) return;

    const timer = setTimeout(async () => {
      setIsSaving(true);
      try {
        await api.saveData(team, projects, matrix, history);
        setHasUnsavedChanges(false);
      } catch (error) {
        console.error('Auto-save failed:', error);
      } finally {
        setIsSaving(false);
      }
    }, 2000); // 2 second debounce for Supabase persistence

    return () => clearTimeout(timer);
  }, [team, projects, matrix, history, isFirstLoad, isLoading]);

  const handleUpdateProjectsWithHistory = (newProjects: Project[], changes: AssignmentChange[]) => {
    setProjects(newProjects);
    if (changes.length > 0) {
      setHistory(prev => [...changes, ...prev]);
    }
    setHasUnsavedChanges(true);
  };

  const handleUpdateTeam = (newTeam: TeamMember[]) => {
    setTeam(newTeam);
    setHasUnsavedChanges(true);
  };

  const handleUpdateMatrix = (newMatrix: StageStandard[]) => {
    setMatrix(newMatrix);
    setHasUnsavedChanges(true);
  };

  const handleSaveSettings = async () => {
    setIsSettingsSaving(true);
    try {
      await api.saveGlobalSettings(userSettings);
      localStorage.setItem('global_settings', JSON.stringify(userSettings));
      setSettingsSaveSuccess(true);
      setTimeout(() => setSettingsSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to save settings:', err);
    } finally {
      setIsSettingsSaving(false);
    }
  };

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const toggleDesktopSidebar = () => setIsDesktopSidebarCollapsed(!isDesktopSidebarCollapsed);

  const sidebarWidth = isDesktopSidebarCollapsed ? 'w-20' : 'w-64';

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center">
        <Loader2 className="text-cyan-600 animate-spin mb-4" size={48} />
        <p className="text-slate-400 font-bold uppercase tracking-widest text-xs">Verifying Session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <Login />
        {authError && (
          <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[200]">
            <div className="bg-rose-500 text-white px-6 py-3 rounded-2xl shadow-2xl font-bold text-sm border border-white/20 animate-bounce">
              {authError}
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-200 font-sans selection:bg-cyan-900/30 overflow-hidden">
      
      {/* Mobile Sidebar Overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-40 lg:hidden" onClick={toggleSidebar}></div>
      )}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 ${sidebarWidth} bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col z-50 transform transition-all duration-300 lg:relative lg:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className={`p-6 border-b border-slate-200 dark:border-slate-800 flex items-center ${isDesktopSidebarCollapsed ? 'justify-center px-0' : 'justify-between'}`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 bg-gradient-to-br from-cyan-600 to-blue-700 dark:from-cyan-500 dark:to-blue-600 rounded-xl flex items-center justify-center shrink-0 shadow-lg shadow-cyan-500/20 ring-1 ring-white/20">
              <Logo size={22} />
            </div>
            {!isDesktopSidebarCollapsed && (
              <div className="flex flex-col min-w-0 transition-opacity duration-300">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white leading-none whitespace-nowrap">
                  Resource<br/>Tracker
                </h1>
                <div className="flex items-center gap-1.5 mt-1">
                   <div className="w-1 h-1 rounded-full bg-emerald-500"></div>
                   <span className="text-[9px] font-black text-slate-500 dark:text-slate-400 uppercase truncate max-w-[100px]">{user?.email?.split('@')[0]}</span>
                </div>
              </div>
            )}
          </div>
          <button className="lg:hidden text-slate-500 dark:text-slate-400 shrink-0" onClick={toggleSidebar}>
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto py-4 px-3 space-y-1.5">
          {!isDesktopSidebarCollapsed && <h2 className="px-2 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-1 whitespace-nowrap">Main Menu</h2>}
          {user?.email?.toLowerCase().endsWith('@gappify.com') && (
            <>
              <button title="Dashboard" onClick={() => { setActiveTab('dashboard'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'dashboard' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                <LayoutDashboard size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Dashboard</span>}
              </button>
              <button title="Project Roster" onClick={() => { setActiveTab('projects'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'projects' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                <ListTodo size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Project Roster</span>}
              </button>
              
              <button title="Backup Plans" onClick={() => { setActiveTab('backups'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'backups' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                <Umbrella size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Backup Plans</span>}
              </button>

              {isManager && (
                <button title="Performance Reports" onClick={() => { setActiveTab('reports'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'reports' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                  <BarChart3 size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Performance Reports</span>}
                </button>
              )}
              
              {isManager && (
                <>
                  <button title="Team Members" onClick={() => { setActiveTab('team'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'team' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                    <Users size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Team Members</span>}
                  </button>
                  <button title="Standards Matrix" onClick={() => { setActiveTab('matrix'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'matrix' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                    <TableProperties size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Standards Matrix</span>}
                  </button>
                </>
              )}

              <button title="Settings" onClick={() => { setActiveTab('settings'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'settings' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                <Settings2 size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Settings</span>}
              </button>
            </>
          )}

          <button title="Action Log Tracker" onClick={() => { setActiveTab('action_tracker'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'action_tracker' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
            <ClipboardList size={18} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">Action Tracker</span>}
          </button>
          <button title="MCP & AI Agents" onClick={() => { setActiveTab('mcp'); setIsSidebarOpen(false); }} className={`w-full text-left px-2.5 py-2 rounded-xl font-semibold transition-colors flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'gap-3'} ${activeTab === 'mcp' ? 'bg-cyan-50 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
            <Cpu size={18} className="shrink-0 text-cyan-500" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap text-sm">MCP & AI Agents</span>}
          </button>
        </div>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-3">
          {user?.email?.toLowerCase() === 'damian@gappify.com' && (
            <button 
              onClick={() => setIsSupervisorMode(!isSupervisorMode)}
              className={cn(
                "w-full text-left px-2.5 py-2 rounded-xl font-bold transition-all flex items-center border mb-1 group shadow-sm",
                isSupervisorMode 
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-900/20 dark:border-emerald-800 dark:text-emerald-400" 
                  : "bg-slate-100 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400"
              )}
            >
              <div className="shrink-0 mr-3">
                {isSupervisorMode ? <ShieldAlert size={18} className="text-emerald-500" /> : <User size={18} />}
              </div>
              {!isDesktopSidebarCollapsed && (
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase tracking-wider opacity-60 leading-none mb-0.5">Test View</span>
                  <span className="text-[11px] leading-tight">{isSupervisorMode ? 'Supervisor View' : 'Standard User'}</span>
                </div>
              )}
            </button>
          )}

          <div className={`flex items-center ${isDesktopSidebarCollapsed ? 'justify-center' : 'justify-between px-2'}`}>
            {!isDesktopSidebarCollapsed && <span className="text-sm font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">Dark Mode</span>}
            <button title="Toggle Dark Mode" onClick={() => setIsDarkMode(!isDarkMode)} className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors shrink-0">
              {isDarkMode ? <Sun size={18} className="text-yellow-400" /> : <Moon size={18} className="text-slate-600" />}
            </button>
          </div>
          
          <button 
            title="Log Out" 
            onClick={handleLogout} 
            className={`w-full flex items-center justify-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800/50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 py-2 rounded-xl font-semibold transition-colors text-xs ${isDesktopSidebarCollapsed ? 'px-0' : ''}`}
          >
            <LogOut size={16} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap">Sign Out</span>}
          </button>

          <button title="Export CSV" onClick={handleExport} className={`w-full flex items-center justify-center gap-2 bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white py-2 rounded-xl font-semibold transition-colors text-xs ${isDesktopSidebarCollapsed ? 'px-0' : ''}`}>
          <Download size={16} className="shrink-0" /> {!isDesktopSidebarCollapsed && <span className="whitespace-nowrap">Export CSV</span>}
        </button>
          
          <button 
            onClick={toggleDesktopSidebar} 
            className="hidden lg:flex items-center justify-center w-full p-2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors mt-2"
          >
            {isDesktopSidebarCollapsed ? <ChevronRight size={20} /> : <div className="flex items-center gap-2 text-sm font-bold"><ChevronLeft size={20}/> Collapse</div>}
          </button>
        </div>
      </aside>

      {/* Main Content Wrapper */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden lg:relative">
        
        {/* Mobile Header */}
        <header className="lg:hidden bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 bg-gradient-to-br from-cyan-600 to-blue-700 dark:from-cyan-500 dark:to-blue-600 rounded-xl flex items-center justify-center shadow-md shadow-cyan-500/20 ring-1 ring-white/20">
              <Logo size={20} />
            </div>
            <h1 className="font-bold text-slate-900 dark:text-white">Resource Tracker</h1>
          </div>
          <button onClick={toggleSidebar} className="p-2 -mr-2 text-slate-600 dark:text-slate-300">
            <Menu size={24} />
          </button>
        </header>

        {/* Top bar for configuration */}
        <div className="bg-white/50 dark:bg-slate-950/50 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-6 py-4 shrink-0 flex flex-wrap gap-4 items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-1.5 rounded-lg shadow-sm">
              <label className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold border-r border-slate-200 dark:border-slate-700 pr-3 mr-1">Project Status:</label>
              <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">
                <input type="checkbox" checked={!includeInactive} onChange={e => setIncludeInactive(!e.target.checked)} className="accent-cyan-600 w-4 h-4" /> Active Only
              </label>
              {currentUserMember && (
                <label className="flex items-center gap-2 cursor-pointer text-sm font-bold border-l border-slate-200 dark:border-slate-700 pl-3">
                  <input 
                    type="checkbox" 
                    checked={filterMyProjects} 
                    onChange={e => setFilterMyProjects(e.target.checked)} 
                    className="accent-cyan-600 w-4 h-4 cursor-pointer" 
                  /> {isManager ? 'Filter My Projects' : 'Show My Projects Only'}
                </label>
              )}
            </div>

            {activeTab === 'dashboard' && (
              <>
                <div className="flex items-center gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-lg shadow-sm">
                  <label className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold">Forecast:</label>
                  <input type="range" min="5" max="52" value={forecastWeeks} onChange={e => setForecastWeeks(Number(e.target.value))} className="w-20 accent-cyan-500" />
                  <span className="text-cyan-700 dark:text-cyan-400 text-sm font-mono font-bold w-6">{forecastWeeks}w</span>
                </div>
                <div className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3 py-1.5 rounded-lg shadow-sm">
                  <label className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold">Max Cap:</label>
                  <input type="number" value={maxCapacity} onChange={e => setMaxCapacity(Number(e.target.value))} className="w-12 bg-transparent text-cyan-700 dark:text-cyan-400 text-sm font-mono font-bold outline-none text-right" />
                </div>
                <div className="flex items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-4 py-1.5 rounded-lg shadow-sm">
                  <label className="text-xs text-slate-500 dark:text-slate-400 uppercase tracking-widest font-bold border-r border-slate-200 dark:border-slate-700 pr-3 mr-1">Roles:</label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={showRolePM} onChange={e => setShowRolePM(e.target.checked)} className="accent-cyan-600 w-4 h-4" /> PM
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm font-bold text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={showRoleFA} onChange={e => setShowRoleFA(e.target.checked)} className="accent-cyan-600 w-4 h-4" /> FA
                  </label>
                </div>
              </>
            )}
          </div>
          
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-slate-900 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm ml-auto">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-widest flex items-center gap-1.5"><Settings2 size={14}/> Sandbox Mode</span>
              <ToggleSwitch checked={sandboxMode} onChange={setSandboxMode} />
            </label>
          </div>
        </div>

        {/* Scrollable Main Area */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 relative">
          {isLoading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-50/50 dark:bg-slate-950/50 backdrop-blur-sm z-50">
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="text-cyan-600 animate-spin" size={48} />
                <p className="text-lg font-bold text-slate-600 dark:text-slate-400">Loading Database...</p>
              </div>
            </div>
          ) : (
            <div className="max-w-full xl:px-4 mx-auto w-full h-full">

              {activeTab === 'dashboard' && (
                <div className="space-y-6">
                
                {sandboxMode && (
                  <div className="bg-cyan-50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/20 text-cyan-800 dark:text-cyan-100 p-4 flex gap-4 items-center rounded-xl text-base shadow-sm">
                    <div className="w-8 h-8 rounded-full bg-cyan-100 dark:bg-cyan-500/20 flex items-center justify-center shrink-0">
                      <ShieldAlert size={16} className="text-cyan-600 dark:text-cyan-400" />
                    </div>
                    <p className="text-sm"><strong>Sandbox Active:</strong> Adjust assignments and integration types inline within the Heatmap to simulate capacity impacts. Uncheck to revert.</p>
                  </div>
                )}

                <div className="grid grid-cols-2 lg:grid-cols-6 md:grid-cols-3 gap-4">
                  <KPICard 
                    index={0}
                    title="Portfolio" 
                    icon={<TableProperties size={16} className="text-cyan-500" />}
                    value={viewProjects.length} 
                    label="Projects" 
                    drillDown={
                      <DrillDownList 
                        projects={allForecastProjects} 
                        title="Active Inventory"
                        maxHeight="max-h-60"
                      />
                    }
                  />
                  <KPICard 
                    index={1}
                    title="Quick Projects" 
                    icon={<Zap size={16} className="text-amber-500 animate-pulse" />}
                    value={viewProjects.filter(p => p.isQuickProject || p.name.toUpperCase().includes('(QP)')).length} 
                    label="Active QPs" 
                    colorClass="text-amber-600 dark:text-amber-400"
                    drillDown={
                      <DrillDownList 
                        projects={allForecastProjects.filter(p => p.isQuickProject || p.name.toUpperCase().includes('(QP)'))} 
                        title="Active Quick Projects"
                        maxHeight="max-h-60"
                        emptyMessage="No active QP projects currently."
                      />
                    }
                  />
                  <KPICard 
                    index={2}
                    title={Number(selectedWeekIndex) === 0 ? "Current Workload" : `Week ${selectedWeekIndex} Workload`}
                    icon={<Zap size={16} className="text-indigo-500" />}
                    value={selectedWeekMetrics.total + 'h'} 
                    label={Number(selectedWeekIndex) === 0 ? "Total / Wk" : "Forecasted / Wk"} 
                    drillDown={
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                            <div className="text-[8px] font-black text-cyan-400 uppercase tracking-widest mb-1">PM Load</div>
                            <div className="text-lg font-mono font-bold text-white">{selectedWeekMetrics.pmTotal}h</div>
                          </div>
                          <div className="bg-white/5 p-2 rounded-lg border border-white/5">
                            <div className="text-[8px] font-black text-indigo-400 uppercase tracking-widest mb-1">FA Load</div>
                            <div className="text-lg font-mono font-bold text-white">{selectedWeekMetrics.faTotal}h</div>
                          </div>
                        </div>
                        <DrillDownList 
                          projects={allForecastProjects.slice(0, 8)} 
                          title="High Impact Projects"
                          maxHeight="max-h-40"
                        />
                      </div>
                    }
                  />
                  <KPICard 
                    index={3}
                    title="Delayed" 
                    icon={<Clock size={16} className="text-rose-500 animate-pulse" />}
                    value={(() => {
                      return viewProjects.filter(p => {
                        const startDate = p.stageStartDate ? parseISO(p.stageStartDate) : null;
                        const avgWeeks = getExpectedDuration(p, p.stage, matrix);
                        const weeksIn = (startDate && isValid(startDate)) ? differenceInWeeks(new Date(), startDate) : 0;
                        const delayVal = avgWeeks > 0 ? weeksIn - avgWeeks : 0;
                        return delayVal > 0 && p.stage !== 'Completed' && p.stage !== 'On Hold' && p.stage !== 'Churned' && p.stage !== 'Done' && !p.isCompleted && !p.isOnHold;
                      }).length;
                    })()} 
                    label="Active Issues"
                    colorClass={viewProjects.some(p => {
                      const startDate = p.stageStartDate ? parseISO(p.stageStartDate) : null;
                      const avgWeeks = getExpectedDuration(p, p.stage, matrix);
                      const weeksIn = (startDate && isValid(startDate)) ? differenceInWeeks(new Date(), startDate) : 0;
                      return (avgWeeks > 0 ? weeksIn - avgWeeks : 0) > 0 && p.stage !== 'Completed' && p.stage !== 'On Hold' && p.stage !== 'Churned' && p.stage !== 'Done' && !p.isCompleted && !p.isOnHold;
                    }) ? "text-rose-600 dark:text-rose-400" : "text-emerald-500"}
                    drillDown={
                      <DrillDownList 
                        projects={allForecastProjects.filter(p => {
                          const avgWeeks = getExpectedDuration(p, p.stage, matrix);
                          const delayVal = avgWeeks > 0 ? p.weeksInStage - avgWeeks : 0;
                          return delayVal > 0 && p.stage !== 'Completed' && p.stage !== 'On Hold';
                        })}
                        title="Projects with Delays"
                        emptyMessage="No delayed projects currently."
                        maxHeight="max-h-60"
                      />
                    }
                  />
                  <KPICard 
                    index={4}
                    title="Capacity Alerts" 
                    icon={<ShieldAlert size={16} className={forecasts.filter(m => m.isOverCapacity).length > 0 ? "text-rose-500 animate-bounce" : "text-slate-400"} />}
                    value={forecasts.filter(m => m.isOverCapacity).length} 
                    label="Members @ Risk" 
                    colorClass={forecasts.filter(m => m.isOverCapacity).length > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400 dark:text-slate-500"}
                    drillDown={
                      <div className="space-y-1 max-h-48 overflow-y-auto pr-1 customize-scrollbar">
                        {forecasts.filter(m => m.isOverCapacity).length > 0 ? (
                          forecasts.filter(m => m.isOverCapacity).map(m => (
                            <div key={m.id} className="flex justify-between items-center text-[10px] bg-rose-500/10 hover:bg-rose-500/20 p-2 rounded transition-colors group/item">
                              <span className="text-rose-200 font-bold truncate mr-2 group-hover/item:text-white transition-colors">{m.name}</span>
                              <span className="text-white font-mono font-bold shrink-0">{m.currentTotalHours}h</span>
                            </div>
                          ))
                        ) : (
                          <div className="text-[10px] text-emerald-400 italic py-2">Global capacity is healthy.</div>
                        )}
                      </div>
                    }
                  />
                  <KPICard 
                    index={5}
                    title="Avg Utilization" 
                    icon={<Cpu size={16} className="text-emerald-500" />}
                    value={Math.round((selectedWeekMetrics.total / (team.length * maxCapacity)) * 100) + '%'} 
                    label={Number(selectedWeekIndex) === 0 ? "Global" : `Week ${selectedWeekIndex} Global`} 
                    colorClass="text-emerald-600 dark:text-emerald-400"
                    drillDown={
                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Total Hours</span>
                          <span className="text-white font-mono">{selectedWeekMetrics.total}h</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-slate-400">Available</span>
                          <span className="text-white font-mono">{team.length * maxCapacity}h</span>
                        </div>
                      </div>
                    }
                  />
                </div>

                <div className="space-y-6">
                  {/* Heatmap Section */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <button 
                      onClick={() => setIsHeatmapExpanded(!isHeatmapExpanded)}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <Cpu className="text-cyan-600" size={20} />
                        <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest">Resource Heatmap & Allocations</h2>
                      </div>
                      <ChevronDown size={20} className={`text-slate-400 transition-transform duration-300 ${isHeatmapExpanded ? '' : '-rotate-90'}`} />
                    </button>
                    
                    <AnimatePresence initial={false}>
                      {isHeatmapExpanded && (
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: "auto" }}
                          exit={{ height: 0 }}
                          transition={{ duration: 0.3, ease: "easeInOut" }}
                          className="overflow-hidden"
                        >
                          <div className="p-4">
                            <Heatmap 
                              forecasts={forecasts} 
                              maxCapacity={maxCapacity} 
                              onUpdateProject={sandboxMode ? handleUpdateProjectSandbox : undefined}
                              teamMembers={team}
                              selectedWeekIndex={selectedWeekIndex}
                              onWeekChange={setSelectedWeekIndex}
                              isManager={isManager}
                              currentMemberId={currentUserMember?.id}
                              backupPlans={backupPlans}
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Chart Section */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
                    <button 
                      onClick={() => setIsChartExpanded(!isChartExpanded)}
                      className="w-full flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <Cpu className="text-indigo-600" size={20} />
                        <h2 className="text-sm font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest">Predictive Forecast Analysis</h2>
                      </div>
                      <ChevronDown size={20} className={`text-slate-400 transition-transform duration-300 ${isChartExpanded ? '' : '-rotate-90'}`} />
                    </button>
                    
                    <AnimatePresence initial={false}>
                      {isChartExpanded && (
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: "auto" }}
                          exit={{ height: 0 }}
                          transition={{ duration: 0.3, ease: "easeInOut" }}
                          className="overflow-hidden"
                        >
                          <div className="p-4">
                            <ForecastChart 
                              forecasts={forecasts} 
                              maxCapacity={maxCapacity} 
                              onWeekClick={setSelectedWeekIndex}
                              selectedWeekIndex={selectedWeekIndex}
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
                
              </div>
            )}

            {activeTab === 'projects' && (
              <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 lg:p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest mb-1">Project Roster</h2>
                <ProjectManager 
                  projects={projects} 
                  teamMembers={team} 
                  forecasts={forecasts} 
                  onUpdateProjects={handleUpdateProjectsWithHistory} 
                  matrix={matrix} 
                  isSaving={isSaving}
                  history={history}
                  currentMemberId={currentUserMember?.id}
                  isManager={isManager}
                  globalIncludeInactive={includeInactive}
                  globalFilterMyProjects={filterMyProjects}
                  userSettings={userSettings}
                  backupPlans={backupPlans}
                />
              </div>
            )}

            {activeTab === 'reports' && (
              <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest mb-1">Performance Intelligence</h2>
                <Reports 
                  projects={projects.filter(p => {
                    const isActive = p.isChurned !== true && p.isCompleted !== true && p.isOnHold !== true;
                    if (!includeInactive && !isActive) return false;
                    const matchesMyOnly = filterMyProjects && currentUserMember ? (p.pmId === currentUserMember.id || p.faId === currentUserMember.id) : true;
                    if (!matchesMyOnly) return false;
                    return true;
                  })} 
                  team={team} 
                  matrix={matrix} 
                />
              </div>
            )}

            {activeTab === 'team' && (
              <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest mb-1">Team Members</h2>
                <TeamManager teamMembers={team} onUpdateTeam={handleUpdateTeam} isSaving={isSaving} projects={projects} />
              </div>
            )}

            {activeTab === 'matrix' && (
              <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest mb-1">Standards Matrix</h2>
                <MatrixManager matrix={matrix} onUpdateMatrix={handleUpdateMatrix} isSaving={isSaving} />
              </div>
            )}

            {activeTab === 'backups' && (
              <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm">
                <BackupPlansManager 
                  projects={projects}
                  teamMembers={team}
                  currentUserEmail={user?.email || ''}
                  currentUserName={user?.user_metadata?.full_name || user?.user_metadata?.name || ''}
                  userSettings={userSettings}
                  backupPlans={backupPlans}
                  onUpdatePlans={setBackupPlans}
                />
              </div>
            )}

            {activeTab === 'action_tracker' && (
              <ActionTracker currentUser={user} />
            )}

            {activeTab === 'mcp' && (
              <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 lg:p-6 shadow-sm">
                <McpIntegrationTab apiFetch={apiFetch} />
              </div>
            )}

            {activeTab === 'settings' && (
              <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm max-w-2xl">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-lg font-bold text-slate-800 dark:text-slate-200 uppercase tracking-widest">User Settings</h2>
                  <div className="flex items-center gap-2 text-xs font-bold text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-900/30 px-3 py-1 rounded-full border border-cyan-100 dark:border-cyan-800/50">
                    <ShieldAlert size={12}/> {isManager ? 'System Manager' : 'System User'}: {currentUserMember ? currentUserMember.name : 'Unlinked Resource'}
                  </div>
                </div>
                
                <div className="space-y-8">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="flex flex-col gap-2">
                       <label className="text-sm font-bold text-slate-700 dark:text-slate-300">Default View: Active Projects</label>
                       <p className="text-xs text-slate-500 mb-2">When enabled, churned, completed, and on-hold projects are hidden by default.</p>
                       <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-slate-900 w-max px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
                        <ToggleSwitch checked={userSettings.defaultActiveOnly || false} onChange={val => { const newSettings = { ...userSettings, defaultActiveOnly: val }; setUserSettings(newSettings); setIncludeInactive(!val); }} />
                         <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{userSettings.defaultActiveOnly ? 'Strict' : 'Show All'}</span>
                      </label>
                    </div>

                    <div className="flex flex-col gap-2">
                       <label className="text-sm font-bold text-slate-700 dark:text-slate-300">Default View: My Projects Only</label>
                       <p className="text-xs text-slate-500 mb-2">Filter the dashboard to only show your assigned projects upon login.</p>
                       <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-slate-900 w-max px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
                        <ToggleSwitch checked={userSettings.defaultMyProjectsOnly || false} onChange={val => { const newSettings = { ...userSettings, defaultMyProjectsOnly: val }; setUserSettings(newSettings); setFilterMyProjects(val); }} />
                         <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{userSettings.defaultMyProjectsOnly ? 'Personalized' : 'Global View'}</span>
                      </label>
                    </div>
                  </div>

                  {isManager && (
                    <>
                      <h3 className="text-xs font-bold text-slate-400 uppercase tracking-widest pt-4 border-t border-slate-100 dark:border-slate-800">Global System Config</h3>
                      <div className="flex flex-col gap-2">
                        <label className="text-sm font-bold text-slate-700 dark:text-slate-300">Forecast Length (Weeks)</label>
                        <p className="text-xs text-slate-500 mb-2">Adjust how far into the future the predictive models compile data.</p>
                        <div className="flex items-center gap-4">
                          <input type="range" min="5" max="52" value={forecastWeeks} onChange={e => {
                            const val = Number(e.target.value);
                            setForecastWeeks(val);
                            const newSettings = { ...userSettings, forecastWeeks: val };
                            setUserSettings(newSettings);
                          }} className="w-full max-w-md accent-cyan-600" />
                          <span className="text-sm font-mono text-cyan-600 dark:text-cyan-400 font-bold bg-cyan-50 dark:bg-cyan-900/30 px-2 py-1 rounded">{forecastWeeks} weeks</span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2">
                        <label className="text-sm font-bold text-slate-700 dark:text-slate-300">Max Capacity (Hours/Week)</label>
                        <p className="text-xs text-slate-500 mb-2">The targeted 100% utilization threshold for members.</p>
                        <input type="number" value={maxCapacity} onChange={e => {
                          const val = Number(e.target.value);
                          setMaxCapacity(val);
                          const newSettings = { ...userSettings, maxCapacity: val };
                          setUserSettings(newSettings);
                        }} className="w-full max-w-[120px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 outline-none focus:border-cyan-500 font-mono text-slate-900 dark:text-slate-100" />
                      </div>

                      <div className="flex flex-col gap-2">
                        <label className="text-sm font-bold text-slate-700 dark:text-slate-300">Sandbox Mode</label>
                        <p className="text-xs text-slate-500 mb-2">Enable drag-and-drop & drop-down overriding of project stages natively in the dashboard heatmap to simulate resource changes in real time.</p>
                        <label className="flex items-center gap-2 cursor-pointer bg-white dark:bg-slate-900 w-max px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 shadow-sm">
                          <ToggleSwitch checked={sandboxMode} onChange={val => { setSandboxMode(val); const newSettings = { ...userSettings, sandboxMode: val }; setUserSettings(newSettings); }} />
                          <span className="text-sm font-semibold text-slate-700 dark:text-slate-300">{sandboxMode ? 'Enabled' : 'Disabled'}</span>
                        </label>
                      </div>

                      <div className="flex flex-col gap-2">
                        <label className="text-sm font-bold text-slate-700 dark:text-slate-300">Stale Project Threshold (Days)</label>
                        <p className="text-xs text-slate-500 mb-2">Projects that haven't been updated in this many days will be flagged for follow-up.</p>
                        <div className="flex items-center gap-4">
                          <input type="number" min="1" max="90" value={userSettings.staleDays || 7} onChange={e => {
                            const val = Number(e.target.value);
                            const newSettings = { ...userSettings, staleDays: val };
                            setUserSettings(newSettings);
                          }} className="w-full max-w-[120px] bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 outline-none focus:border-cyan-500 font-mono text-slate-900 dark:text-slate-100" />
                          <span className="text-sm text-slate-500">days</span>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2">
                        <label className="text-sm font-bold text-slate-700 dark:text-slate-300">Default GChat Webhook (Fallback)</label>
                        <p className="text-xs text-slate-500 mb-2">Used for sending updates if a template-specific webhook is left blank below.</p>
                        <input type="text" placeholder="https://chat.googleapis.com/v1/spaces/..." value={userSettings.gChatWebhookUrl || ''} onChange={e => {
                          setUserSettings({ ...userSettings, gChatWebhookUrl: e.target.value });
                        }} className="w-full max-w-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 outline-none focus:border-cyan-500 font-mono text-[10px] text-slate-900 dark:text-slate-100" />
                      </div>

                      <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold text-slate-500 uppercase tracking-widest">Notification Templates</h4>
                          <span className="text-[10px] text-cyan-500 font-medium">Overrides supported ⚡</span>
                        </div>
                        <p className="text-[10px] text-slate-400">Available variables: <code className="text-cyan-500">{"{{AssignedPM}}"}</code>, <code className="text-cyan-500">{"{{AssignedFA}}"}</code>, <code className="text-cyan-500">{"{{ProjectName}}"}</code>, <code className="text-cyan-500">{"{{Stage}}"}</code>, <code className="text-cyan-500">{"{{Duration}}"}</code>, <code className="text-cyan-500">{"{{Efficiency}}"}</code>, <code className="text-cyan-500">{"{{AppURL}}"}</code>, <code className="text-cyan-500">{"{{AIMagic}}"}</code>, <code className="text-cyan-500">{"{{StaleCount}}"}</code>, <code className="text-cyan-500">{"{{StaleDays}}"}</code>, <code className="text-cyan-500">{"{{StaleList}}"}</code></p>
                        
                        <div className="grid grid-cols-1 gap-4">
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-tight">Individual Nudge</label>
                              <input 
                                type="text"
                                placeholder="Webhook URL..."
                                value={userSettings.nudgeWebhookUrl || ''}
                                onChange={e => setUserSettings({ ...userSettings, nudgeWebhookUrl: e.target.value })}
                                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-[10px] font-mono w-64 focus:border-cyan-500 outline-none"
                              />
                            </div>
                            <textarea 
                              rows={3}
                              value={userSettings.nudgeTemplate}
                              onChange={e => setUserSettings({ ...userSettings, nudgeTemplate: e.target.value })}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono outline-none focus:border-cyan-500"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-tight">Daily Summary (Massive Nudge)</label>
                              <input 
                                type="text"
                                placeholder="Webhook URL..."
                                value={userSettings.massiveNudgeWebhookUrl || ''}
                                onChange={e => setUserSettings({ ...userSettings, massiveNudgeWebhookUrl: e.target.value })}
                                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-[10px] font-mono w-64 focus:border-cyan-500 outline-none"
                              />
                            </div>
                            <textarea 
                              rows={3}
                              value={userSettings.massiveNudgeTemplate}
                              onChange={e => setUserSettings({ ...userSettings, massiveNudgeTemplate: e.target.value })}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono outline-none focus:border-cyan-500"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-tight">Project Victory (Completed)</label>
                              <input 
                                type="text"
                                placeholder="Webhook URL..."
                                value={userSettings.victoryWebhookUrl || ''}
                                onChange={e => setUserSettings({ ...userSettings, victoryWebhookUrl: e.target.value })}
                                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-[10px] font-mono w-64 focus:border-cyan-500 outline-none"
                              />
                            </div>
                            <textarea 
                              rows={4}
                              value={userSettings.victoryTemplate}
                              onChange={e => setUserSettings({ ...userSettings, victoryTemplate: e.target.value })}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono outline-none focus:border-cyan-500"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-tight">Churn Alert</label>
                              <input 
                                type="text"
                                placeholder="Webhook URL..."
                                value={userSettings.churnWebhookUrl || ''}
                                onChange={e => setUserSettings({ ...userSettings, churnWebhookUrl: e.target.value })}
                                className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-2 py-0.5 text-[10px] font-mono w-64 focus:border-cyan-500 outline-none"
                              />
                            </div>
                            <textarea 
                              rows={4}
                              value={userSettings.churnTemplate}
                              onChange={e => setUserSettings({ ...userSettings, churnTemplate: e.target.value })}
                              className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono outline-none focus:border-cyan-500"
                            />
                          </div>
                        </div>
                      </div>
                      
                      <div className="pt-6 mt-6 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2 mb-6">
                          <Activity size={18} className="text-blue-500" />
                          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-widest">Jira Integration</h3>
                        </div>
                        
                        <div className="space-y-6">
                          <div className="bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-4 space-y-4">
                            <div className="flex items-center justify-between">
                              <div>
                                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">Auto-Sync on Load</h4>
                                <p className="text-[10px] text-slate-500">Automatically connect and pull updates from configured Jira issues when launching the app.</p>
                              </div>
                              <div className="relative inline-block w-8 h-4">
                                <ToggleSwitch checked={userSettings.jiraAutoSyncOnLoad || false} onChange={val => {
                                  setUserSettings({ ...userSettings, jiraAutoSyncOnLoad: val });
                                }} />
                              </div>
                            </div>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-4 space-y-4">
                            <div>
                              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mb-1">Field Mapping Overrides</h4>
                              <p className="text-[10px] text-slate-500 mb-4">Define explicit Jira custom field names or IDs to resolve specific properties if auto-detection fails. Leave blank to rely on smart detection.</p>
                              
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-tight mb-1">Risk Level Field</label>
                                  <input 
                                    type="text"
                                    placeholder="e.g. customfield_10010 or Risk Level"
                                    value={userSettings.jiraRiskFieldOverride || ''}
                                    onChange={e => setUserSettings({ ...userSettings, jiraRiskFieldOverride: e.target.value })}
                                    className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs outline-none focus:border-cyan-500 transition-colors"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-tight mb-1">Market Segment Field</label>
                                  <input 
                                    type="text"
                                    placeholder="e.g. customfield_10015 or Segment"
                                    value={userSettings.jiraSizeFieldOverride || ''}
                                    onChange={e => setUserSettings({ ...userSettings, jiraSizeFieldOverride: e.target.value })}
                                    className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs outline-none focus:border-cyan-500 transition-colors"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Status Configurator */}
                      <div className="pt-6 mt-6 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center gap-2 mb-4">
                          <ListTodo size={18} className="text-cyan-500" />
                          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-widest">Master Checklist Statuses</h3>
                        </div>
                        <p className="text-xs text-slate-500 mb-4">
                          Define and customize the statuses available for checklist action items in the Action Tracker.
                        </p>

                        <form onSubmit={handleSaveAppStatus} className="bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl p-4 mb-4 space-y-4">
                          <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300">
                            {editingStatusId ? 'Edit Status' : 'Add New Status'}
                          </h4>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-bold text-slate-500 uppercase">Status ID</label>
                              <input 
                                type="text"
                                placeholder="e.g. active"
                                disabled={editingStatusId !== null}
                                value={statusIdInput}
                                onChange={e => setStatusIdInput(e.target.value)}
                                className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs outline-none focus:border-cyan-500 transition-colors font-mono disabled:opacity-60"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-bold text-slate-500 uppercase">Label</label>
                              <input 
                                type="text"
                                placeholder="e.g. Active"
                                value={statusLabelInput}
                                onChange={e => setStatusLabelInput(e.target.value)}
                                className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-xs outline-none focus:border-cyan-500 transition-colors"
                              />
                            </div>
                            <div className="flex flex-col gap-1">
                              <label className="text-[10px] font-bold text-slate-500 uppercase">Color</label>
                              <div className="flex items-center gap-2">
                                <input 
                                  type="color"
                                  value={statusColorInput}
                                  onChange={e => setStatusColorInput(e.target.value)}
                                  className="w-8 h-8 rounded cursor-pointer border border-slate-200 dark:border-slate-700 bg-transparent"
                                />
                                <input 
                                  type="text"
                                  placeholder="#64748B"
                                  value={statusColorInput}
                                  onChange={e => setStatusColorInput(e.target.value)}
                                  className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs outline-none focus:border-cyan-500 transition-colors font-mono"
                                />
                              </div>
                            </div>
                          </div>

                          {statusError && (
                            <p className="text-xs text-rose-500 font-bold">{statusError}</p>
                          )}

                          <div className="flex justify-end gap-2 pt-2">
                            {editingStatusId && (
                              <button 
                                type="button"
                                onClick={() => {
                                  setEditingStatusId(null);
                                  setStatusIdInput('');
                                  setStatusLabelInput('');
                                  setStatusColorInput('#64748B');
                                }}
                                className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg transition-all"
                              >
                                Cancel
                              </button>
                            )}
                            <button 
                              type="submit"
                              className="px-4 py-1.5 text-xs font-bold text-white bg-cyan-600 hover:bg-cyan-500 rounded-lg transition-all shadow shadow-cyan-600/10 cursor-pointer"
                            >
                              {editingStatusId ? 'Update Status' : 'Add Status'}
                            </button>
                          </div>
                        </form>

                        <div className="space-y-2 max-h-60 overflow-y-auto">
                          {loadingStatuses ? (
                            <div className="text-center py-4 text-xs text-slate-400">Loading statuses...</div>
                          ) : appStatuses.length === 0 ? (
                            <div className="text-center py-4 text-xs text-slate-400">No custom statuses configured.</div>
                          ) : (
                            appStatuses.map(status => (
                              <div key={status.id} className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-xl">
                                <div className="flex items-center gap-3">
                                  <span className="w-3.5 h-3.5 rounded-full shadow-sm border border-black/10 animate-pulse" style={{ backgroundColor: status.color }} />
                                  <div className="flex flex-col">
                                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{status.label}</span>
                                    <span className="text-[10px] font-mono text-slate-400">{status.id} • {status.color}</span>
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button 
                                    onClick={() => {
                                      setEditingStatusId(status.id);
                                      setStatusIdInput(status.id);
                                      setStatusLabelInput(status.label);
                                      setStatusColorInput(status.color || '#64748B');
                                    }}
                                    className="p-1.5 text-slate-400 hover:text-cyan-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                    title="Edit status"
                                  >
                                    <Edit3 size={14} />
                                  </button>
                                  <button 
                                    onClick={() => handleDeleteAppStatus(status.id)}
                                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
                                    title="Delete status"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    </>
                  )}
                  
                  <div className="flex items-center gap-4 pt-6 mt-6 border-t border-slate-100 dark:border-slate-800">
                    <button 
                      onClick={handleSaveSettings}
                      disabled={isSettingsSaving}
                      className="flex items-center gap-2 px-6 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white font-bold rounded-xl shadow-lg shadow-cyan-500/20 transition-all active:scale-95 disabled:opacity-50"
                    >
                      {isSettingsSaving ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
                      Save Preferences
                    </button>
                    {settingsSaveSuccess && (
                      <motion.div 
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-2 bg-emerald-50 dark:bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-100 dark:border-emerald-500/20"
                      >
                        <ShieldAlert size={14} />
                        Preferences synced to your cloud profile
                      </motion.div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <Chatbot projects={projects} team={team} forecasts={forecasts} onAddProject={handleChatbotAddProject} />
    </div>
  </div>
);
}
