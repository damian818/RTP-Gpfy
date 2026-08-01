import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { 
  ClipboardList, 
  Database, 
  Plus, 
  Filter, 
  Search, 
  Trash2, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Shield, 
  Users, 
  Globe, 
  History, 
  MessageSquare, 
  Send, 
  FileSpreadsheet, 
  Settings, 
  Mail, 
  MessageCircle, 
  RefreshCw, 
  Check, 
  X, 
  ArrowRight,
  Info,
  Layers,
  Sparkles,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { McpIntegrationTab } from './McpIntegrationTab';

interface ActionTrackerProps {
  currentUser: any;
}

// Global in-memory cache to make tab switches instant and snappy
let cachedActionTrackerData: {
  profile: any;
  dbEngine: { isSupabase: boolean; checked: boolean };
  statuses: any[];
  customers: any[];
  registeredUsers: any[];
  actions: any[];
  historyLogs: any[];
  notifications: any[];
  auditLogs: any[];
} | null = null;

export function ActionTracker({ currentUser }: ActionTrackerProps) {
  // Authentication context resolved from backend
  const [profile, setProfile] = useState<any>(cachedActionTrackerData?.profile || null);
  const [dbEngine, setDbEngine] = useState<{ isSupabase: boolean; checked: boolean }>(
    cachedActionTrackerData?.dbEngine || { isSupabase: false, checked: false }
  );

  // Core Entity States
  const [statuses, setStatuses] = useState<any[]>(cachedActionTrackerData?.statuses || []);
  const [customers, setCustomers] = useState<any[]>(cachedActionTrackerData?.customers || []);
  const [registeredUsers, setRegisteredUsers] = useState<any[]>(cachedActionTrackerData?.registeredUsers || []);
  const [actions, setActions] = useState<any[]>(cachedActionTrackerData?.actions || []);
  const [historyLogs, setHistoryLogs] = useState<any[]>(cachedActionTrackerData?.historyLogs || []);
  const [notifications, setNotifications] = useState<any[]>(cachedActionTrackerData?.notifications || []);
  const [auditLogs, setAuditLogs] = useState<any[]>(cachedActionTrackerData?.auditLogs || []);

  // Helper to filter Gappify staff assigned to the project and client users allowed for that tenant
  const getSelectableUsers = (customerId: string) => {
    if (!customerId) return registeredUsers;
    return registeredUsers.filter(u => {
      // 1. Customer/tenant user allowed for that tenant
      const isCustomerUser = u.customer_id === customerId || (u.accessibleProjects && Array.isArray(u.accessibleProjects) && u.accessibleProjects.includes(customerId));
      // 2. Gappify staff are always selectable for any tenant
      const isGappifyUser = (u.role === 'gappify_admin' || u.role === 'gappify_member');
      return isCustomerUser || isGappifyUser;
    });
  };

  // UI state
  const [selectedTenantFilter, setSelectedTenantFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  
  // Drawer / Detail states
  const [selectedAction, setSelectedAction] = useState<any | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newCommentText, setNewCommentText] = useState<string>('');
  const [isSubmittingComment, setIsSubmittingComment] = useState<boolean>(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  // Loading/Operation states
  const [loading, setLoading] = useState<boolean>(!cachedActionTrackerData);
  const [submittingTask, setSubmittingTask] = useState<boolean>(false);
  const [adminSection, setAdminSection] = useState<'users' | 'customers' | 'statuses' | 'audit' | 'import'>('import');
  
  // Create / Edit modal states
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [taskForm, setTaskForm] = useState({
    customer_id: '',
    title: '',
    description: '',
    status: 'not_started',
    priority: 'Medium',
    owner_name: '',
    owner_email: '',
    deadline: '',
    jira_link: ''
  });
  const [formError, setFormError] = useState<string | null>(null);

  // Edit action item
  const [editingAction, setEditingAction] = useState<any | null>(null);

  // Excel simulation states
  const [importRowsInput, setImportRowsInput] = useState<string>('');
  const [importStatus, setImportStatus] = useState<any | null>(null);
  const [importing, setImporting] = useState<boolean>(false);

  // Simulated notifications tab
  const [activeTab, setActiveTab] = useState<'dashboard' | 'admin' | 'notifications' | 'mcp'>('dashboard');

  // API Client with bearer token & identity header injection
  const apiFetch = async (url: string, options: RequestInit = {}) => {
    try {
      const sessionData = await supabase.auth.getSession();
      const token = sessionData.data.session?.access_token || '';
      const email = currentUser?.email || '';
      const name = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || email.split('@')[0] || '';
      
      const headers: any = {
        'Content-Type': 'application/json',
        ...options.headers,
        'x-user-email': email,
        'x-user-name': name
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      // Force no-cache buster for GET requests to completely bypass browser caching
      let finalUrl = url;
      if (!options.method || options.method.toUpperCase() === 'GET') {
        const separator = finalUrl.includes('?') ? '&' : '?';
        finalUrl = `${finalUrl}${separator}_t=${Date.now()}`;
      }

      const response = await fetch(finalUrl, { ...options, headers });
      
      if (response.status === 401) {
        throw new Error('401 Unauthorized: Session token is expired or missing credentials.');
      }
      
      const responseData = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(responseData.message || responseData.error || `HTTP Request error: ${response.status}`);
      }
      
      return responseData;
    } catch (e: any) {
      console.error(`API Fetch Error [${url}]:`, e.message);
      throw e;
    }
  };

  // Main data fetch sequence
  const fetchData = async (isSilent: boolean = false) => {
    if (!isSilent) {
      setLoading(true);
    }
    try {
      // 1. User profile and engine check
      const me = await apiFetch('/api/gappify/me');
      setProfile(me.user);

      // Default tenant filter to their own customer ID if not admin
      if (me.user.role !== 'gappify_admin' && me.user.role !== 'gappify_member') {
        setSelectedTenantFilter(me.user.customerId || 'all');
      }

      // 2. Load Core parameters
      const [statusesList, customersList, actionsList, historyList, notificationsList, usersList] = await Promise.all([
        apiFetch('/api/gappify/statuses'),
        apiFetch('/api/gappify/customers'),
        apiFetch('/api/gappify/actions'),
        apiFetch('/api/gappify/history'),
        apiFetch('/api/gappify/notifications'),
        apiFetch('/api/gappify/users')
      ]);

      setStatuses(statusesList);
      setCustomers(customersList);
      setActions(actionsList);
      setHistoryLogs(historyList);
      setNotifications(notificationsList);
      setRegisteredUsers(usersList);

      let auditList: any[] = [];
      // 3. Load admin directories
      if (me.user.role === 'gappify_admin') {
        auditList = await apiFetch('/api/gappify/audit-logs');
        setAuditLogs(auditList);
      }

      // Set DB engine state based on whether Supabase connection is running
      const engineState = { isSupabase: !!me.isSupabase, checked: true };
      setDbEngine(engineState);

      // Save to global cache for subsequent instant loads
      cachedActionTrackerData = {
        profile: me.user,
        dbEngine: engineState,
        statuses: statusesList,
        customers: customersList,
        registeredUsers: usersList,
        actions: actionsList,
        historyLogs: historyList,
        notifications: notificationsList,
        auditLogs: auditList
      };
    } catch (err: any) {
      console.error('Failed to load tracking records:', err.message);
    } finally {
      if (!isSilent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchData(!!cachedActionTrackerData);
  }, [currentUser]);

  // Load comments when an action item is inspected
  const loadComments = async (actionId: string) => {
    try {
      setCommentError(null);
      const commentsData = await apiFetch(`/api/gappify/comments?action_id=${actionId}`);
      setComments(commentsData);
    } catch (e: any) {
      setCommentError(e.message || 'Failed to load comments thread.');
    }
  };

  const handleInspectAction = (action: any) => {
    setSelectedAction(action);
    loadComments(action.id);
  };

  // Submit Comments
  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAction || !newCommentText.trim()) return;

    setIsSubmittingComment(true);
    setCommentError(null);
    try {
      const savedComment = await apiFetch('/api/gappify/comments', {
        method: 'POST',
        body: JSON.stringify({
          action_id: selectedAction.id,
          content: newCommentText.trim()
        })
      });
      setComments(prev => [...prev, savedComment]);
      setNewCommentText('');
    } catch (err: any) {
      setCommentError(err.message || 'Failed to submit comment.');
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Reset database back to seed configurations
  const handleBootstrapDb = async () => {
    if (!window.confirm('Are you sure you want to re-initialize and reset the tracker database to baseline blueprint configurations? All your custom action items, comments, and logs will be reset.')) return;
    setLoading(true);
    try {
      const res = await apiFetch('/api/gappify/bootstrap', { method: 'POST' });
      alert(res.message);
      cachedActionTrackerData = null;
      await fetchData();
    } catch (err: any) {
      alert(`Bootstrap failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  // Create action task handler
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmittingTask(true);
    try {
      const payload = { ...taskForm };
      
      // If customer admin/user, auto-assign their own customer_id
      if (profile?.role !== 'gappify_admin' && profile?.role !== 'gappify_member') {
        payload.customer_id = profile?.customerId || 'customer-acme';
      }

      if (!payload.customer_id || !payload.title || !payload.owner_name || !payload.owner_email || !payload.deadline) {
        throw new Error('Please fill in all mandatory fields.');
      }

      const savedTask = await apiFetch('/api/gappify/actions', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      // Optimistic update
      setActions(prev => [...prev, savedTask]);

      // Reload
      await fetchData(true);
      setShowCreateModal(false);
      // Reset form
      setTaskForm({
        customer_id: '',
        title: '',
        description: '',
        status: 'not_started',
        priority: 'Medium',
        owner_name: '',
        owner_email: '',
        deadline: '',
        jira_link: ''
      });
    } catch (err: any) {
      setFormError(err.message || 'Failed to record action task.');
    } finally {
      setSubmittingTask(false);
    }
  };

  // Modify action status quickly from row
  const handleQuickStatusChange = async (action: any, newStatus: string) => {
    try {
      // Optimistic update
      setActions(prev => prev.map(a => a.id === action.id ? { ...a, status: newStatus } : a));
      if (selectedAction && selectedAction.id === action.id) {
        setSelectedAction(prev => ({ ...prev, status: newStatus }));
      }

      await apiFetch(`/api/gappify/actions/${action.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus })
      });
      await fetchData(true);
      if (selectedAction && selectedAction.id === action.id) {
        loadComments(action.id);
      }
    } catch (err: any) {
      alert(`Status modification failed: ${err.message}`);
      await fetchData(true);
    }
  };

  // Save full edits for an action item
  const handleSaveFullEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAction) return;
    setFormError(null);
    setSubmittingTask(true);
    try {
      // Optimistic update
      setActions(prev => prev.map(a => a.id === editingAction.id ? { ...a, ...editingAction } : a));
      if (selectedAction && selectedAction.id === editingAction.id) {
        setSelectedAction(editingAction);
      }

      const saved = await apiFetch(`/api/gappify/actions/${editingAction.id}`, {
        method: 'PATCH',
        body: JSON.stringify(editingAction)
      });
      await fetchData(true);
      setEditingAction(null);
      if (selectedAction && selectedAction.id === editingAction.id) {
        setSelectedAction(saved);
        loadComments(editingAction.id);
      }
    } catch (err: any) {
      setFormError(err.message || 'Failed to update action task details.');
      await fetchData(true);
    } finally {
      setSubmittingTask(false);
    }
  };

  // Delete task
  const handleDeleteTask = async (id: string) => {
    if (!window.confirm(`Are you sure you want to permanently delete task ${id}? This will purge associated histories and comments.`)) return;
    try {
      // Optimistic update
      setActions(prev => prev.filter(a => a.id !== id));
      if (selectedAction && selectedAction.id === id) {
        setSelectedAction(null);
      }

      await apiFetch(`/api/gappify/actions/${id}`, { method: 'DELETE' });
      await fetchData(true);
    } catch (err: any) {
      alert(`Deletion rejected: ${err.message}`);
      await fetchData(true);
    }
  };

  // Run sheet bulk import simulation
  const handleRunBulkImport = async () => {
    if (!importRowsInput.trim()) {
      alert('Please select a template below or paste CSV/JSON rows to simulate bulk upsert.');
      return;
    }
    setImporting(true);
    setImportStatus(null);
    try {
      let parsedRows: any[] = [];
      try {
        parsedRows = JSON.parse(importRowsInput);
      } catch (e) {
        // Fallback: simple CSV comma parsing
        const lines = importRowsInput.split('\n').map(l => l.trim()).filter(Boolean);
        if (lines.length > 1) {
          const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
          parsedRows = lines.slice(1).map(line => {
            const values = line.split(',').map(v => v.trim().replace(/"/g, ''));
            const obj: any = {};
            headers.forEach((h, idx) => {
              obj[h] = values[idx] || '';
            });
            return obj;
          });
        } else {
          throw new Error('Provided input is not valid JSON or comma-separated list of rows.');
        }
      }

      const res = await apiFetch('/api/gappify/bulk-import', {
        method: 'POST',
        body: JSON.stringify(parsedRows)
      });

      setImportStatus(res);
      await fetchData(true);
    } catch (err: any) {
      alert(`Import error: ${err.message}`);
    } finally {
      setImporting(false);
    }
  };

  // Sample CSV Templates for simulation
  const loadImportTemplate = (type: 'baseline' | 'updates' | 'mixed') => {
    let rows: any[] = [];
    if (type === 'baseline') {
      rows = [
        {
          "Customer ID": "customer-acme",
          "Title": "Verify single sign-on user directories",
          "Status": "not_started",
          "Priority": "High",
          "Owner": "Alice Acme",
          "Email": "alice@acme.com",
          "Deadline": "2026-08-01",
          "Description": "Set up SAML mapping and register tenant identity paths.",
          "Jira Link": "PROJ-108"
        },
        {
          "Customer ID": "customer-globex",
          "Title": "Register initial database migration keys",
          "Status": "in_progress",
          "Priority": "Critical",
          "Owner": "Bob Globex",
          "Email": "bob@globex.com",
          "Deadline": "2026-07-10",
          "Description": "Compile schema structure scripts and check Postgres parameters.",
          "Jira Link": ""
        }
      ];
    } else if (type === 'updates') {
      rows = [
        {
          "ID": "GAP-101",
          "Customer ID": "customer-acme",
          "Title": "Configure ERP general ledger mappings [REVISED]",
          "Status": "completed",
          "Priority": "High",
          "Owner": "Alice Acme",
          "Email": "alice@acme.com",
          "Deadline": "2026-07-15",
          "Description": "GL accounts mapping reviewed and approved by finance committee.",
          "Jira Link": "PROJ-101"
        },
        {
          "ID": "GAP-102",
          "Customer ID": "customer-acme",
          "Title": "Complete onboarding API sandbox handshake",
          "Status": "blocked",
          "Priority": "Critical",
          "Owner": "Alice Acme",
          "Email": "alice@acme.com",
          "Deadline": "2026-07-22",
          "Description": "Sandbox block discovered due to CORS policy mismatch on server handshake.",
          "Jira Link": "PROJ-102"
        }
      ];
    } else {
      rows = [
        {
          "ID": "GAP-103",
          "Customer ID": "customer-globex",
          "Title": "Complete compliance security review",
          "Status": "completed",
          "Priority": "High",
          "Owner": "Bob Globex",
          "Email": "bob@globex.com",
          "Deadline": "2026-06-30",
          "Description": "Review and signature completed.",
          "Jira Link": "PROJ-103"
        },
        {
          "Customer ID": "customer-umbrella",
          "Title": "Conduct final integration acceptance runs",
          "Status": "not_started",
          "Priority": "Medium",
          "Owner": "Albert Umbrella",
          "Email": "albert@umbrella.com",
          "Deadline": "2026-08-15",
          "Description": "Deliver demo report metrics to the leadership board.",
          "Jira Link": ""
        }
      ];
    }
    setImportRowsInput(JSON.stringify(rows, null, 2));
  };

  // Filters computed
  const filteredActions = useMemo(() => {
    return actions.filter(a => {
      // 1. Tenant/Customer boundary check
      const matchesTenant = selectedTenantFilter === 'all' || a.customer_id === selectedTenantFilter;
      // 2. Status filter
      const matchesStatus = statusFilter === 'all' || a.status === statusFilter;
      // 3. Priority filter
      const matchesPriority = priorityFilter === 'all' || a.priority === priorityFilter;
      // 4. Search query
      const matchesSearch = searchQuery === '' || 
        String(a.id).toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(a.title).toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(a.owner_name).toLowerCase().includes(searchQuery.toLowerCase()) ||
        String(a.description).toLowerCase().includes(searchQuery.toLowerCase());

      return matchesTenant && matchesStatus && matchesPriority && matchesSearch;
    });
  }, [actions, selectedTenantFilter, statusFilter, priorityFilter, searchQuery]);

  // Statistics summaries
  const stats = useMemo(() => {
    const total = filteredActions.length;
    const notStarted = filteredActions.filter(a => a.status === 'not_started').length;
    const inProgress = filteredActions.filter(a => a.status === 'in_progress').length;
    const blocked = filteredActions.filter(a => a.status === 'blocked').length;
    const completed = filteredActions.filter(a => a.status === 'completed').length;
    const onHold = filteredActions.filter(a => a.status === 'on_hold').length;

    // Check overdue
    const nowStr = new Date().toISOString().split('T')[0];
    const overdue = filteredActions.filter(a => a.status !== 'completed' && a.deadline && a.deadline < nowStr).length;

    return { total, notStarted, inProgress, blocked, completed, onHold, overdue };
  }, [filteredActions]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <RefreshCw className="animate-spin text-cyan-500" size={36} />
        <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">Loading Implementation Tracker...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header and Engine State Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-slate-50 dark:bg-slate-900/40 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 gap-4">
        <div className="flex items-center gap-3">
          <div className="p-3 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl text-white shadow-md shadow-cyan-500/10">
            <ClipboardList size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white uppercase tracking-tight">Onboarding Action Log Tracker</h1>
            <p className="text-xs text-slate-500">
              Logged in as <span className="font-bold text-slate-700 dark:text-slate-300">{profile?.name} ({profile?.role})</span>
            </p>
          </div>
        </div>

        {/* Database Engine Indicator */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700">
            <Database className={dbEngine.isSupabase ? "text-emerald-500" : "text-cyan-500"} size={14} />
            <span className="text-[10px] font-black uppercase tracking-widest text-slate-600 dark:text-slate-300">
              Engine: {dbEngine.isSupabase ? 'PostgreSQL Supabase (Synced)' : 'Local File Fallback'}
            </span>
          </div>
          {profile?.role === 'gappify_admin' && (
            <button 
              onClick={handleBootstrapDb}
              title="Reset database data back to baseline initial setup"
              className="flex items-center gap-1 text-[10px] font-black bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 border border-rose-500/20 rounded-xl px-3 py-1.5 transition-colors uppercase tracking-widest cursor-pointer"
            >
              <RefreshCw size={12} /> Reset Data
            </button>
          )}
        </div>
      </div>

      {/* Tabs navigation */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
        <button 
          onClick={() => setActiveTab('dashboard')}
          className={`pb-3 text-sm font-black uppercase tracking-widest border-b-2 transition-all cursor-pointer ${activeTab === 'dashboard' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Checklist Dashboard
        </button>
        <button 
          onClick={() => setActiveTab('notifications')}
          className={`pb-3 text-sm font-black uppercase tracking-widest border-b-2 transition-all cursor-pointer ${activeTab === 'notifications' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          Communication Logs ({notifications.length})
        </button>
        <button 
          onClick={() => setActiveTab('mcp')}
          className={`pb-3 text-sm font-black uppercase tracking-widest border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === 'mcp' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
        >
          🤖 MCP & AI Agents
        </button>
        {profile?.role === 'gappify_admin' && (
          <button 
            onClick={() => setActiveTab('admin')}
            className={`pb-3 text-sm font-black uppercase tracking-widest border-b-2 transition-all cursor-pointer ${activeTab === 'admin' ? 'border-cyan-500 text-cyan-600 dark:text-cyan-400' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
          >
            ⚙️ Admin Panel
          </button>
        )}
      </div>

      {activeTab === 'mcp' && (
        <McpIntegrationTab apiFetch={apiFetch} />
      )}

      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* Dashboard KPIs Grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Total Action Items</p>
                <p className="text-2xl font-black text-slate-800 dark:text-white">{stats.total}</p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg text-slate-500">
                <ClipboardList size={20} />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">In Progress</p>
                <p className="text-2xl font-black text-cyan-600 dark:text-cyan-400">{stats.inProgress}</p>
              </div>
              <div className="p-3 bg-cyan-50 dark:bg-cyan-900/20 rounded-lg text-cyan-600">
                <Clock size={20} />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Blocked Items</p>
                <p className="text-2xl font-black text-rose-500">{stats.blocked}</p>
              </div>
              <div className="p-3 bg-rose-50 dark:bg-rose-900/20 rounded-lg text-rose-500">
                <AlertTriangle size={20} />
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl flex items-center justify-between">
              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Overdue Items</p>
                <p className={`text-2xl font-black ${stats.overdue > 0 ? 'text-amber-500 animate-pulse' : 'text-slate-500'}`}>{stats.overdue}</p>
              </div>
              <div className={`p-3 rounded-lg ${stats.overdue > 0 ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-500' : 'bg-slate-50 dark:bg-slate-800 text-slate-500'}`}>
                <AlertTriangle size={20} />
              </div>
            </div>
          </div>

          {/* Filtering Controls */}
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-xl">
            <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
              {/* Tenant restriction boundary dropdown */}
              <div className="flex items-center gap-2">
                <Globe size={14} className="text-slate-400" />
                <span className="text-xs font-bold text-slate-500">Tenant:</span>
                {(profile?.role === 'gappify_admin' || profile?.role === 'gappify_member') ? (
                  <select 
                    value={selectedTenantFilter}
                    onChange={e => setSelectedTenantFilter(e.target.value)}
                    className="bg-slate-100 dark:bg-slate-800 text-xs font-bold border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-slate-700 dark:text-slate-300"
                  >
                    <option value="all">All Tenants (Global)</option>
                    {customers.map(c => (
                      <option key={c.id} value={c.id}>{c.name} ({c.domain})</option>
                    ))}
                  </select>
                ) : (
                  <span className="text-xs font-black uppercase text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-900/30 px-2.5 py-1 rounded-lg border border-cyan-100 dark:border-cyan-800/30">
                    {customers.find(c => c.id === profile?.customerId)?.name || profile?.customerId || 'Your Tenant Only'}
                  </span>
                )}
              </div>

              {/* Status filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">Status:</span>
                <select 
                  value={statusFilter}
                  onChange={e => setStatusFilter(e.target.value)}
                  className="bg-slate-100 dark:bg-slate-800 text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300"
                >
                  <option value="all">All Statuses</option>
                  {statuses.map(s => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </div>

              {/* Priority filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-slate-500">Priority:</span>
                <select 
                  value={priorityFilter}
                  onChange={e => setPriorityFilter(e.target.value)}
                  className="bg-slate-100 dark:bg-slate-800 text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-slate-700 dark:text-slate-300"
                >
                  <option value="all">All Priorities</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Medium">Medium</option>
                  <option value="Low">Low</option>
                </select>
              </div>
            </div>

            {/* Search and creation button */}
            <div className="flex items-center gap-3 w-full lg:w-auto">
              <div className="relative flex-1 lg:flex-none">
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                <input 
                  type="text"
                  placeholder="Search checklist..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full lg:w-48 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-cyan-500"
                />
              </div>

              {profile?.role !== 'customer_user' && (
                <button 
                  onClick={() => setShowCreateModal(true)}
                  className="flex items-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-xs uppercase tracking-widest px-4 py-2 rounded-lg transition-all shadow-md shadow-cyan-600/10 cursor-pointer"
                >
                  <Plus size={14} /> New Action
                </button>
              )}
            </div>
          </div>

          {/* Action Tasks Listing Grid & Inspector split view */}
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            
            {/* Action Items List Table */}
            <div className="xl:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
                <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
                  <ClipboardList size={14} /> Implementation Action Log Checklists ({filteredActions.length})
                </h3>
                <span className="text-[10px] font-bold text-slate-400">Click row to inspect discussion & timelines</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                      <th className="px-4 py-3">Task Key</th>
                      <th className="px-4 py-3">Tenant</th>
                      <th className="px-4 py-3">Action Item Title</th>
                      <th className="px-4 py-3">Priority</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Owner</th>
                      <th className="px-4 py-3">Deadline</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredActions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-10 text-slate-400 text-sm">
                          No matching implementation action tasks found for the current filters.
                        </td>
                      </tr>
                    ) : (
                      filteredActions.map(action => {
                        const isSelected = selectedAction?.id === action.id;
                        const statusObj = statuses.find(s => s.id === action.status) || { label: action.status, color: '#64748B' };
                        const isOverdue = action.status !== 'completed' && action.deadline && action.deadline < new Date().toISOString().split('T')[0];

                        return (
                          <tr 
                            key={action.id}
                            onClick={() => handleInspectAction(action)}
                            className={`border-b border-slate-200 dark:border-slate-800 text-xs transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer ${isSelected ? 'bg-cyan-50/40 dark:bg-cyan-900/10' : ''}`}
                          >
                            <td className="px-4 py-3.5 font-black text-cyan-600 dark:text-cyan-400">
                              {action.id}
                            </td>
                            <td className="px-4 py-3.5 text-slate-500">
                              {customers.find(c => c.id === action.customer_id)?.name || action.customer_id}
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-slate-800 dark:text-slate-200 max-w-xs truncate" title={action.title}>
                              {action.title}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={`font-bold px-2 py-0.5 rounded text-[10px] uppercase ${
                                action.priority === 'Critical' ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400' :
                                action.priority === 'High' ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' :
                                action.priority === 'Medium' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' :
                                'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400'
                              }`}>
                                {action.priority}
                              </span>
                            </td>
                            <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}>
                              {/* Direct Status dropdown wrapper for quick workflows */}
                              <select 
                                value={action.status}
                                onChange={e => handleQuickStatusChange(action, e.target.value)}
                                className="text-[11px] font-bold border-0 bg-transparent rounded p-1 cursor-pointer focus:outline-none"
                                style={{ color: statusObj.color }}
                              >
                                {statuses.map(s => (
                                  <option key={s.id} value={s.id} className="text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900">{s.label}</option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3.5 text-slate-700 dark:text-slate-300">
                              <div className="truncate max-w-[120px]" title={`${action.owner_name} (${action.owner_email})`}>
                                <p className="font-semibold leading-none mb-0.5">{action.owner_name}</p>
                                <p className="text-[9px] text-slate-400">{action.owner_email}</p>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={`font-mono ${isOverdue ? 'text-rose-500 font-bold' : 'text-slate-500'}`}>
                                {action.deadline} {isOverdue && '⚠️'}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right" onClick={e => e.stopPropagation()}>
                              <div className="flex items-center justify-end gap-1">
                                {profile?.role !== 'customer_user' && (
                                  <button 
                                    onClick={() => setEditingAction({ ...action })}
                                    className="p-1 text-slate-400 hover:text-cyan-500 transition-colors"
                                    title="Edit Action"
                                  >
                                    <Settings size={13} />
                                  </button>
                                )}
                                {profile?.role === 'gappify_admin' && (
                                  <button 
                                    onClick={() => handleDeleteTask(action.id)}
                                    className="p-1 text-slate-400 hover:text-rose-500 transition-colors"
                                    title="Delete Action"
                                  >
                                    <Trash2 size={13} />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Split inspector panel: Timelines & Comments */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm h-max">
              {selectedAction ? (
                <div className="space-y-6">
                  {/* Item info header */}
                  <div className="border-b border-slate-200 dark:border-slate-800 pb-4 space-y-2">
                    <div className="flex justify-between items-start">
                      <span className="font-mono text-xs font-black text-cyan-500 uppercase">{selectedAction.id}</span>
                      <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded`} style={{ backgroundColor: (statuses.find(s => s.id === selectedAction.status)?.color || '#64748B') + '20', color: statuses.find(s => s.id === selectedAction.status)?.color }}>
                        {statuses.find(s => s.id === selectedAction.status)?.label || selectedAction.status}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white">{selectedAction.title}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/30 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                      {selectedAction.description || 'No detailed action log description is registered for this step.'}
                    </p>
                    {selectedAction.jira_link && (
                      <div className="flex items-center gap-1.5 text-xs text-slate-400 pt-1">
                        <ExternalLink size={12} className="text-slate-400" />
                        <span>Connected Jira ID:</span>
                        <span className="font-black text-slate-600 dark:text-slate-300 font-mono">{selectedAction.jira_link}</span>
                      </div>
                    )}
                  </div>

                  {/* Split Tabs for Timeline audit trail vs Comments */}
                  <div className="space-y-4">
                    <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2">
                      <MessageSquare size={14} className="text-cyan-500" />
                      <h4 className="text-xs font-black uppercase tracking-widest text-slate-500">Comments & Activity Thread</h4>
                    </div>

                    {/* Comments Thread */}
                    <div className="space-y-3 max-h-60 overflow-y-auto pr-1">
                      {comments.length === 0 ? (
                        <p className="text-xs text-slate-400 italic py-4 text-center">No comments or activity reviews posted yet. Write one below to sync!</p>
                      ) : (
                        comments.map(c => {
                          const initials = String(c.author_name || c.author_email || '?').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
                          return (
                            <div key={c.id} className="flex gap-2.5 items-start bg-slate-50/50 dark:bg-slate-800/20 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800">
                              <div className="w-6 h-6 rounded-full bg-cyan-600 text-white flex items-center justify-center font-bold text-[10px] uppercase shrink-0">
                                {initials}
                              </div>
                              <div className="flex-1 space-y-1 overflow-hidden">
                                <div className="flex justify-between items-center">
                                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 truncate max-w-[120px]" title={`${c.author_name} (${c.author_email})`}>
                                    {c.author_name || c.author_email.split('@')[0]}
                                  </span>
                                  <span className="text-[8px] text-slate-400 font-mono">{new Date(c.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">{c.content}</p>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Write comment */}
                    <form onSubmit={handleSubmitComment} className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <input 
                        type="text"
                        placeholder="Write comment (e.g. Santiago PM: 'Ready')..."
                        value={newCommentText}
                        onChange={e => setNewCommentText(e.target.value)}
                        className="flex-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-cyan-500"
                        disabled={isSubmittingComment}
                      />
                      <button 
                        type="submit"
                        disabled={isSubmittingComment || !newCommentText.trim()}
                        className="p-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white rounded-lg transition-all shadow shadow-cyan-600/10 cursor-pointer"
                      >
                        <Send size={14} />
                      </button>
                    </form>
                    {commentError && (
                      <p className="text-[10px] text-rose-500 mt-1 font-semibold">{commentError}</p>
                    )}
                  </div>

                  {/* Task specific audit history log */}
                  <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
                    <div className="flex items-center gap-2 pb-1.5">
                      <History size={14} className="text-slate-400" />
                      <h4 className="text-xs font-black uppercase tracking-widest text-slate-500">Field Change Timeline</h4>
                    </div>
                    
                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                      {historyLogs.filter(h => h.action_id === selectedAction.id).length === 0 ? (
                        <p className="text-[10px] text-slate-400 italic text-center py-2">No historical field updates have been logged for this task yet.</p>
                      ) : (
                        historyLogs.filter(h => h.action_id === selectedAction.id).map(log => (
                          <div key={log.id} className="text-[10px] border-l-2 border-cyan-500 pl-2.5 py-1 space-y-0.5">
                            <div className="flex justify-between items-center">
                              <span className="font-bold text-slate-700 dark:text-slate-300">{log.changed_by} ({log.changed_by_email})</span>
                              <span className="text-[8px] text-slate-400 font-mono">{new Date(log.timestamp).toLocaleDateString()}</span>
                            </div>
                            <p className="text-slate-500">
                              Modified <span className="font-mono font-semibold text-slate-600 dark:text-slate-400">{log.field}</span>:
                              <span className="text-rose-500 line-through mx-1">"{log.old_value || 'None'}"</span>
                              ➔
                              <span className="text-emerald-500 font-semibold ml-1">"{log.new_value}"</span>
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-16 text-center text-slate-400 space-y-3">
                  <ClipboardList size={36} className="text-slate-300" />
                  <div>
                    <h4 className="text-sm font-bold text-slate-600 dark:text-slate-300">Inspect Implementation Activity</h4>
                    <p className="text-xs mt-1 max-w-[200px]">Select any task item in the table to load its comments stream and historical timeline audits.</p>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* Communications simulation Logs tab */}
      {activeTab === 'notifications' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="text-sm font-black uppercase tracking-widest text-slate-500 flex items-center gap-2">
              <MessageCircle size={16} className="text-cyan-500" /> G Suite Simulated Communication Dispatches Queue ({notifications.length})
            </h3>
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-500 bg-emerald-500/10 px-2.5 py-1 rounded border border-emerald-500/20 flex items-center gap-1.5 animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Active Queue
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {notifications.length === 0 ? (
              <p className="text-sm text-slate-400 col-span-2 text-center py-10">
                No simulated email alerts or Google Chat webhook cards have been dispatched yet. Modify a task field to trigger dispatches!
              </p>
            ) : (
              notifications.map(notif => (
                <div 
                  key={notif.id}
                  className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                    notif.type === 'email' 
                      ? 'bg-blue-50/40 dark:bg-blue-950/10 border-blue-100 dark:border-blue-900/30' 
                      : 'bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-100 dark:border-emerald-900/20'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded flex items-center gap-1 bg-white dark:bg-slate-800">
                        {notif.type === 'email' ? <Mail size={10} className="text-blue-500" /> : <MessageCircle size={10} className="text-emerald-500" />}
                        {notif.type.toUpperCase()} DISPATCH
                      </span>
                      <span className="text-[9px] text-slate-400 font-mono">{new Date(notif.timestamp).toLocaleTimeString()}</span>
                    </div>
                    <p className="text-xs font-black text-slate-800 dark:text-slate-200">{notif.title}</p>
                    <p className="text-xs text-slate-500 font-mono bg-white dark:bg-slate-900/80 p-2.5 rounded border border-black/5 leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {notif.message}
                    </p>
                  </div>
                  
                  <div className="flex justify-between items-center text-[10px] border-t border-black/5 pt-2">
                    <span className="text-slate-400">Recipient: <span className="font-bold text-slate-700 dark:text-slate-300">{notif.recipient}</span></span>
                    <span className="font-black uppercase tracking-widest text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 size={11} /> Sent
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Admin Panel tab */}
      {activeTab === 'admin' && profile?.role === 'gappify_admin' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          
          {/* Admin Sidebar navigation */}
          <div className="bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 h-max flex flex-col gap-1.5">
            <h4 className="px-2 text-[10px] font-black uppercase tracking-widest text-slate-400 mb-2">Systems Configs</h4>
            <button 
              onClick={() => setAdminSection('import')}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-2 ${adminSection === 'import' ? 'bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400 border-l-4 border-cyan-500' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              <FileSpreadsheet size={14} /> Sheets Bulk Import
            </button>
            <button 
              onClick={() => setAdminSection('users')}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-2 ${adminSection === 'users' ? 'bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400 border-l-4 border-cyan-500' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              <Users size={14} /> User Directory RBAC
            </button>
            <button 
              onClick={() => setAdminSection('customers')}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-2 ${adminSection === 'customers' ? 'bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400 border-l-4 border-cyan-500' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              <Globe size={14} /> Customer Tenants
            </button>
            <button 
              onClick={() => setAdminSection('statuses')}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-2 ${adminSection === 'statuses' ? 'bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400 border-l-4 border-cyan-500' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              <Layers size={14} /> Master Statuses
            </button>
            <button 
              onClick={() => setAdminSection('audit')}
              className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold uppercase tracking-widest transition-colors flex items-center gap-2 ${adminSection === 'audit' ? 'bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 dark:text-cyan-400 border-l-4 border-cyan-500' : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
            >
              <History size={14} /> Platform Audit Trail
            </button>
          </div>

          {/* Admin Details Content */}
          <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm">
            
            {/* Sheets Bulk Import */}
            {adminSection === 'import' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-2 space-y-1">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider flex items-center gap-2">
                    <FileSpreadsheet size={16} className="text-cyan-500" /> Excel Spreadsheet Bulk Upsert Pipeline
                  </h3>
                  <p className="text-xs text-slate-500">Simulate bulk importing action rows. The system matches matching ID columns, checks for modifications, logs history changes, and assigns sequential implementation IDs automatically.</p>
                </div>

                <div className="flex flex-wrap gap-2 py-1">
                  <span className="text-xs font-bold text-slate-500 mt-1.5 mr-2">Sample Templates:</span>
                  <button 
                    onClick={() => loadImportTemplate('baseline')}
                    className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-cyan-500 hover:text-white transition-colors cursor-pointer"
                  >
                    Template 1: Baseline creations
                  </button>
                  <button 
                    onClick={() => loadImportTemplate('updates')}
                    className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-cyan-500 hover:text-white transition-colors cursor-pointer"
                  >
                    Template 2: Update Existing (GAP-101/GAP-102)
                  </button>
                  <button 
                    onClick={() => loadImportTemplate('mixed')}
                    className="text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-cyan-500 hover:text-white transition-colors cursor-pointer"
                  >
                    Template 3: Mixed (Upsert + Create)
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-600 dark:text-slate-400">Payload CSV or JSON Row items:</label>
                  <textarea 
                    rows={8}
                    value={importRowsInput}
                    onChange={e => setImportRowsInput(e.target.value)}
                    placeholder="Select a sample template above to pre-populate CSV fields, or paste standard spreadsheet row array configurations here..."
                    className="w-full bg-slate-50 dark:bg-slate-950 p-3 font-mono text-xs text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 rounded-xl focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <button 
                  onClick={handleRunBulkImport}
                  disabled={importing}
                  className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-widest px-5 py-2.5 rounded-xl transition-all shadow shadow-emerald-600/10 cursor-pointer"
                >
                  {importing ? <RefreshCw className="animate-spin" size={14} /> : <FileSpreadsheet size={14} />}
                  Run Bulk Import & Dispatch Webhooks
                </button>

                {importStatus && (
                  <div className="p-4 rounded-xl border border-emerald-500/20 bg-emerald-50/20 dark:bg-emerald-950/10 space-y-2 text-xs">
                    <p className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <Check size={16} /> {importStatus.message}
                    </p>
                    <div className="grid grid-cols-3 gap-2 py-1 max-w-sm text-center">
                      <div className="bg-white dark:bg-slate-900 border p-2 rounded-lg">
                        <p className="text-[10px] text-slate-400 font-bold uppercase">Created</p>
                        <p className="text-base font-black text-emerald-600">{importStatus.metrics?.created || 0}</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 border p-2 rounded-lg">
                        <p className="text-[10px] text-slate-400 font-bold uppercase">Updated</p>
                        <p className="text-base font-black text-cyan-500">{importStatus.metrics?.updated || 0}</p>
                      </div>
                      <div className="bg-white dark:bg-slate-900 border p-2 rounded-lg">
                        <p className="text-[10px] text-slate-400 font-bold uppercase">Skipped</p>
                        <p className="text-base font-black text-slate-400">{importStatus.metrics?.skipped || 0}</p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Users Directory management */}
            {adminSection === 'users' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-2 flex justify-between items-center">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">User Directory & RBAC Domain Mapping</h3>
                    <p className="text-xs text-slate-500">Manage login domains and restrict scope. If a user has a specific Customer ID assigned, they will have a locked scope to their own customer tenant.</p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                        <th className="px-3 py-2">User Name</th>
                        <th className="px-3 py-2">Email Address</th>
                        <th className="px-3 py-2">Role Code</th>
                        <th className="px-3 py-2">Customer Assignment</th>
                      </tr>
                    </thead>
                    <tbody>
                      {registeredUsers.map(u => (
                        <tr key={u.id} className="border-b border-slate-100 dark:border-slate-800">
                          <td className="px-3 py-2.5 font-bold">{u.name}</td>
                          <td className="px-3 py-2.5 font-mono text-slate-500">{u.email}</td>
                          <td className="px-3 py-2.5 font-bold uppercase tracking-wider text-cyan-600 dark:text-cyan-400">
                            {u.role}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 font-semibold">
                            {customers.find(c => c.id === u.customer_id)?.name || 'Global (All Projects)'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Customers Tenants Directory */}
            {adminSection === 'customers' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">Customer Onboarding Tenants</h3>
                  <p className="text-xs text-slate-500">Review email domain associations. When users log in from domains that match these domains, they are automatically placed into corresponding project scopes.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {customers.map(c => (
                    <div key={c.id} className="p-4 bg-slate-50 dark:bg-slate-800/20 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                      <span className="text-[10px] font-mono text-cyan-500 uppercase font-black">{c.id}</span>
                      <p className="font-bold text-slate-800 dark:text-white">{c.name}</p>
                      <p className="text-xs text-slate-500">Domain mapping: <span className="font-semibold text-slate-700 dark:text-slate-300">@{c.domain}</span></p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Master checklist Statuses Config */}
            {adminSection === 'statuses' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">Master Status Configurator</h3>
                  <p className="text-xs text-slate-500">Configure checklist statuses, labels, and theme color tags.</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {statuses.map(s => (
                    <div key={s.id} className="flex items-center justify-between p-3 border border-slate-200 dark:border-slate-800 rounded-xl">
                      <div className="flex items-center gap-2.5">
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: s.color }}></span>
                        <div>
                          <p className="font-bold text-xs text-slate-800 dark:text-white">{s.label}</p>
                          <p className="text-[10px] font-mono text-slate-400">ID: {s.id}</p>
                        </div>
                      </div>
                      <span className="font-mono text-[10px] font-bold text-slate-500">{s.color}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* High level Platform Audit logs */}
            {adminSection === 'audit' && (
              <div className="space-y-4">
                <div className="border-b border-slate-100 dark:border-slate-800 pb-2">
                  <h3 className="text-sm font-bold text-slate-800 dark:text-white uppercase tracking-wider">Platform Security Audit Log</h3>
                  <p className="text-xs text-slate-500">Real-time immutable trail tracking re-initializing, bulk sheet importing, and user mappings.</p>
                </div>

                <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                  {auditLogs.length === 0 ? (
                    <p className="text-xs text-slate-400 italic text-center py-6">No platform audits are logged yet.</p>
                  ) : (
                    auditLogs.map(log => (
                      <div key={log.id} className="text-xs p-3 bg-slate-50 dark:bg-slate-800/20 border border-slate-200 dark:border-slate-800 rounded-xl space-y-1">
                        <div className="flex justify-between items-center text-[10px]">
                          <span className="font-black text-cyan-600 dark:text-cyan-400 font-mono">[{log.action_type}]</span>
                          <span className="text-slate-400 font-mono">{new Date(log.timestamp).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300">{log.details}</p>
                        <p className="text-[10px] text-slate-400">Triggered by: <span className="font-bold">{log.user_email}</span></p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* CREATE MODAL */}
      <AnimatePresence>
        {showCreateModal && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setShowCreateModal(false)}
            />
            
            <motion.div 
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="relative max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-white flex items-center gap-2">
                  <Plus size={16} className="text-cyan-500" /> Record New Implementation Task
                </h3>
                <button onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleCreateTask} className="grid grid-cols-2 gap-4 text-xs">
                
                {/* Customer Tenant select */}
                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Customer Onboarding Tenant *</label>
                  {(profile?.role === 'gappify_admin' || profile?.role === 'gappify_member') ? (
                    <select 
                      value={taskForm.customer_id}
                      onChange={e => setTaskForm(prev => ({ ...prev, customer_id: e.target.value, owner_name: '', owner_email: '' }))}
                      className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5"
                    >
                      <option value="">-- Choose Tenant --</option>
                      {customers.map(c => (
                        <option key={c.id} value={c.id}>{c.name} ({c.domain})</option>
                      ))}
                    </select>
                  ) : (
                    <input 
                      type="text"
                      value={customers.find(c => c.id === profile?.customerId)?.name || profile?.customerId || ''}
                      disabled
                      className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-2.5 font-bold"
                    />
                  )}
                </div>

                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Action Item Title *</label>
                  <input 
                    type="text"
                    required
                    value={taskForm.title}
                    onChange={e => setTaskForm(prev => ({ ...prev, title: e.target.value }))}
                    placeholder="E.g., Map general ledger fields"
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Detailed Instructions Description</label>
                  <textarea 
                    rows={3}
                    value={taskForm.description}
                    onChange={e => setTaskForm(prev => ({ ...prev, description: e.target.value }))}
                    placeholder="Describe specific parameters, checklists, or handshake paths..."
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Checklist Status</label>
                  <select 
                    value={taskForm.status}
                    onChange={e => setTaskForm(prev => ({ ...prev, status: e.target.value }))}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5"
                  >
                    {statuses.map(s => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Workflow Priority</label>
                  <select 
                    value={taskForm.priority}
                    onChange={e => setTaskForm(prev => ({ ...prev, priority: e.target.value }))}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Select Assignee *</label>
                  <select 
                    required
                    value={taskForm.owner_email}
                    onChange={e => {
                      const selectedUser = registeredUsers.find(u => u.email === e.target.value);
                      if (selectedUser) {
                        setTaskForm(prev => ({ 
                          ...prev, 
                          owner_name: selectedUser.name, 
                          owner_email: selectedUser.email 
                        }));
                      } else {
                        setTaskForm(prev => ({ 
                          ...prev, 
                          owner_name: '', 
                          owner_email: '' 
                        }));
                      }
                    }}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 font-sans"
                  >
                    <option value="">-- Choose Assignee --</option>
                    {(() => {
                      const cid = (profile?.role === 'gappify_admin' || profile?.role === 'gappify_member') ? taskForm.customer_id : (profile?.customerId || '');
                      const displayUsers = cid ? getSelectableUsers(cid) : registeredUsers;
                      return displayUsers.map(u => (
                        <option key={u.id} value={u.email}>
                          {u.name} ({u.email}) — {u.role === 'gappify_admin' || u.role === 'gappify_member' ? 'Gappify Staff' : 'Client User'}
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Target Deadline *</label>
                  <input 
                    type="date"
                    required
                    value={taskForm.deadline}
                    onChange={e => setTaskForm(prev => ({ ...prev, deadline: e.target.value }))}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Connected Jira Key (Optional)</label>
                  <input 
                    type="text"
                    value={taskForm.jira_link}
                    onChange={e => setTaskForm(prev => ({ ...prev, jira_link: e.target.value }))}
                    placeholder="E.g. PROJ-108"
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                {formError && (
                  <p className="col-span-2 text-rose-500 font-bold text-center">{formError}</p>
                )}

                <div className="col-span-2 border-t border-slate-200 dark:border-slate-800 pt-3 flex justify-end gap-2">
                  <button 
                    type="button"
                    onClick={() => setShowCreateModal(false)}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    disabled={submittingTask}
                    className="bg-cyan-600 hover:bg-cyan-500 text-white font-black uppercase tracking-widest px-5 py-2 rounded-xl transition-all shadow shadow-cyan-600/10 cursor-pointer"
                  >
                    {submittingTask ? 'Submitting...' : 'Register Checklist'}
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* EDIT MODAL */}
      <AnimatePresence>
        {editingAction && (
          <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setEditingAction(null)}
            />
            
            <motion.div 
              initial={{ scale: 0.95, y: 15 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 15 }}
              className="relative max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-2xl space-y-4"
            >
              <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-3">
                <h3 className="text-sm font-black uppercase tracking-widest text-slate-800 dark:text-white flex items-center gap-2">
                  <Settings size={16} className="text-cyan-500" /> Edit Checklist Task details [{editingAction.id}]
                </h3>
                <button onClick={() => setEditingAction(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSaveFullEdit} className="grid grid-cols-2 gap-4 text-xs">
                
                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Action Item Title *</label>
                  <input 
                    type="text"
                    required
                    value={editingAction.title}
                    onChange={e => setEditingAction({ ...editingAction, title: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Detailed Instructions Description</label>
                  <textarea 
                    rows={3}
                    value={editingAction.description}
                    onChange={e => setEditingAction({ ...editingAction, description: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Checklist Status</label>
                  <select 
                    value={editingAction.status}
                    onChange={e => setEditingAction({ ...editingAction, status: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5"
                  >
                    {statuses.map(s => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Workflow Priority</label>
                  <select 
                    value={editingAction.priority}
                    onChange={e => setEditingAction({ ...editingAction, priority: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>

                <div className="col-span-2 flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Select Assignee *</label>
                  <select 
                    required
                    value={editingAction.owner_email}
                    onChange={e => {
                      const selectedUser = registeredUsers.find(u => u.email === e.target.value);
                      if (selectedUser) {
                        setEditingAction({ 
                          ...editingAction, 
                          owner_name: selectedUser.name, 
                          owner_email: selectedUser.email 
                        });
                      } else {
                        setEditingAction({ 
                          ...editingAction, 
                          owner_name: '', 
                          owner_email: '' 
                        });
                      }
                    }}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 font-sans"
                  >
                    <option value="">-- Choose Assignee --</option>
                    {(() => {
                      const cid = editingAction.customer_id;
                      const displayUsers = cid ? getSelectableUsers(cid) : registeredUsers;
                      return displayUsers.map(u => (
                        <option key={u.id} value={u.email}>
                          {u.name} ({u.email}) — {u.role === 'gappify_admin' || u.role === 'gappify_member' ? 'Gappify Staff' : 'Client User'}
                        </option>
                      ));
                    })()}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Target Deadline *</label>
                  <input 
                    type="date"
                    required
                    value={editingAction.deadline}
                    onChange={e => setEditingAction({ ...editingAction, deadline: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label className="font-bold text-slate-600 dark:text-slate-400">Connected Jira Key (Optional)</label>
                  <input 
                    type="text"
                    value={editingAction.jira_link || ''}
                    onChange={e => setEditingAction({ ...editingAction, jira_link: e.target.value })}
                    className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 focus:outline-none focus:border-cyan-500"
                  />
                </div>

                {formError && (
                  <p className="col-span-2 text-rose-500 font-bold text-center">{formError}</p>
                )}

                <div className="col-span-2 border-t border-slate-200 dark:border-slate-800 pt-3 flex justify-end gap-2">
                  <button 
                    type="button"
                    onClick={() => setEditingAction(null)}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold px-4 py-2 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit"
                    disabled={submittingTask}
                    className="bg-cyan-600 hover:bg-cyan-500 text-white font-black uppercase tracking-widest px-5 py-2 rounded-xl transition-all shadow shadow-cyan-600/10 cursor-pointer"
                  >
                    {submittingTask ? 'Saving...' : 'Update Checklist'}
                  </button>
                </div>

              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
