import React, { useState, useMemo, useEffect } from 'react';
import { TeamMember, Role, AdminRole, Project } from '../types';
import { Plus, Trash2, Save, AlertCircle, Loader2, Search, Upload, Download, ShieldCheck, User, Users, Settings, X, ExternalLink } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

import { supabase } from '../lib/supabase';

export function TeamManager({ teamMembers, onUpdateTeam, isSaving, projects = [] }: { teamMembers: TeamMember[], onUpdateTeam: (t: TeamMember[]) => void, isSaving?: boolean, projects?: Project[] }) {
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
  const [filterActive, setFilterActive] = useState<'active' | 'inactive' | 'all'>('active');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberGChatUserId, setNewMemberGChatUserId] = useState('');
  const [newMemberJiraName, setNewMemberJiraName] = useState('');
  const [newMemberRoles, setNewMemberRoles] = useState<Role[]>(['PM']);
  const [newMemberAdminRole, setNewMemberAdminRole] = useState<AdminRole>('System User');
  const [newMemberAccessibleProjects, setNewMemberAccessibleProjects] = useState<string[]>([]);

  const [googleClientId, setGoogleClientId] = useState(() => localStorage.getItem('googleClientId') || '');
  const [googleClientSecret, setGoogleClientSecret] = useState(() => localStorage.getItem('googleClientSecret') || '');
  const [isOAuthSetupOpen, setIsOAuthSetupOpen] = useState(false);
  const [pendingSpaceId, setPendingSpaceId] = useState('');

  const filteredAndSortedTeam = useMemo(() => {
    return localTeam
      .filter(t => {
        const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesRole = filterRole === 'All Roles' || t.roles.includes(filterRole as Role);
        const matchesStatus = filterActive === 'all' || 
                             (filterActive === 'active' && t.isActive !== false) || 
                             (filterActive === 'inactive' && t.isActive === false);
        return matchesSearch && matchesRole && matchesStatus;
      })
      .sort((a, b) => {
        const valA = a.name.toLowerCase();
        const valB = b.name.toLowerCase();
        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
  }, [localTeam, searchQuery, filterRole, sortDirection, filterActive]);

  // Sync with main state automatically (Debounced)
  useEffect(() => {
    // Skip the first render sync to avoid circular updates or early saves
    const timer = setTimeout(() => {
      // Basic validation check before committing to parent
      const isValid = localTeam.every(t => t.name && t.name.trim() !== '');
      if (isValid && JSON.stringify(localTeam) !== JSON.stringify(teamMembers)) {
        onUpdateTeam(localTeam);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [localTeam, onUpdateTeam, teamMembers]);

  const handleUpdate = (id: string, field: keyof TeamMember, value: string) => {
    setLocalTeam(prev => prev.map(t => t.id === id ? { ...t, [field]: value } : t));
    if (error) setError(null);
  };

  const toggleActive = (id: string) => {
    setLocalTeam(prev => prev.map(t => t.id === id ? { ...t, isActive: t.isActive === false ? true : false } : t));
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

  const handleAddMember = () => {
    if (!newMemberName.trim() || newMemberRoles.length === 0) return;

    const newMember: TeamMember = {
      id: `u${Math.random().toString(36).substr(2, 9)}`,
      name: newMemberName.trim(),
      email: newMemberEmail.trim(),
      gChatUserId: newMemberGChatUserId.trim() || newMemberEmail.trim(), // Auto-fill with email if empty
      jiraName: newMemberJiraName.trim() || newMemberName.trim(), // Auto-fill with name if empty
      roles: newMemberRoles,
      adminRole: newMemberAdminRole,
      isActive: true,
      accessibleProjects: newMemberRoles.includes('customer') ? newMemberAccessibleProjects : undefined
    };
    setLocalTeam([newMember, ...localTeam]);
    setNewMemberName('');
    setNewMemberEmail('');
    setNewMemberGChatUserId('');
    setNewMemberJiraName('');
    setNewMemberRoles(['PM']);
    setNewMemberAdminRole('System User');
    setNewMemberAccessibleProjects([]);
    setIsAddModalOpen(false);
    if (error) setError(null);
  };

  const [isSyncingGChat, setIsSyncingGChat] = useState(false);

  useEffect(() => {
    localStorage.setItem('googleClientId', googleClientId);
  }, [googleClientId]);

  useEffect(() => {
    localStorage.setItem('googleClientSecret', googleClientSecret);
  }, [googleClientSecret]);

  useEffect(() => {
    const handleMessage = async (event: MessageEvent) => {
      const origin = event.origin;
      if (origin !== window.location.origin && !origin.endsWith('.run.app') && !origin.endsWith('.vercel.app') && !origin.includes('localhost')) {
        return;
      }
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS' && event.data.code) {
        setIsSyncingGChat(true);
        try {
           const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
              method: 'POST',
              headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
              body: new URLSearchParams({
                 code: event.data.code,
                 client_id: googleClientId,
                 client_secret: googleClientSecret,
                 redirect_uri: `${window.location.origin}/oauth-callback.html`,
                 grant_type: 'authorization_code'
              })
           });
           const data = await tokenResponse.json();
           if (data.access_token) {
              await performSync(data.access_token, pendingSpaceId);
           } else {
             alert('Failed to get access token from Google.');
             setIsSyncingGChat(false);
           }
        } catch (e) {
           console.error('Failed to exchange token', e);
           alert('Error exchanging token. Check console.');
           setIsSyncingGChat(false);
        }
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [googleClientId, googleClientSecret, pendingSpaceId, localTeam]);

  const performSync = async (token: string, spaceIdToSync: string) => {
    let updatedCount = 0;
    
    try {
      let allMemberships: any[] = [];
      let pageToken: string | null = null;
      
      do {
        const url = new URL(`https://chat.googleapis.com/v1/${spaceIdToSync}/members`);
        url.searchParams.append('pageSize', '1000');
        if (pageToken) url.searchParams.append('pageToken', pageToken);
        
        const response = await fetch(url.toString(), {
          headers: {
            'Authorization': `Bearer ${token}`,
            'Accept': 'application/json'
          }
        });
        
        if (response.ok) {
          const data = await response.json();
          if (data.memberships) {
            allMemberships = allMemberships.concat(data.memberships);
          }
          pageToken = data.nextPageToken || null;
        } else {
          alert(`Failed to fetch memberships: ${response.statusText}`);
          console.error(await response.text());
          setIsSyncingGChat(false);
          return;
        }
      } while (pageToken);
      
      if (allMemberships.length > 0) {
        console.log("Fetched memberships from GChat:", allMemberships);

        // --- Fetch Organization Directory for enrichment ---
        let directoryMap: Record<string, { email: string, name: string }> = {};
        try {
          const { data: { session } } = await supabase.auth.getSession();
          const userEmail = session?.user?.email;
          const domain = userEmail?.split('@')[1];
          if (domain) {
            // Attempt to fetch domain users (Admin SDK)
            const dirRes = await fetch(`https://admin.googleapis.com/admin/directory/v1/users?domain=${domain}&maxResults=500&viewType=domain_public`, {
              headers: { 'Authorization': `Bearer ${token}` }
            });
            if (dirRes.ok) {
              const dirData = await dirRes.json();
              (dirData.users || []).forEach((u: any) => {
                directoryMap[u.id] = {
                  email: (u.primaryEmail || '').toLowerCase(),
                  name: (u.name?.fullName || '').toLowerCase()
                };
              });
              console.log(`Fetched organization directory: ${dirData.users?.length} users found. Map keys:`, Object.keys(directoryMap).slice(0, 5));
            }
          }
        } catch (e) {
          console.error("Failed to fetch full directory, will fallback to individual enrichment", e);
        }

        // Enrich memberships
        for (let i = 0; i < allMemberships.length; i++) {
          const m = allMemberships[i];
          if (m.member?.type !== 'HUMAN') continue;
          
          const numericId = m.member.name.replace('users/', '');
          
          if (directoryMap[numericId]) {
            m.member.email = directoryMap[numericId].email;
            m.member.displayName = directoryMap[numericId].name;
          } else if (!m.member.displayName || !m.member.email) {
            try {
              const uRes = await fetch(`https://people.googleapis.com/v1/people/${numericId}?personFields=names,emailAddresses`, {
                headers: { 'Authorization': `Bearer ${token}` }
              });
              if (uRes.ok) {
                const uData = await uRes.json();
                if (uData.names?.[0]?.displayName) m.member.displayName = uData.names[0].displayName;
                if (uData.emailAddresses?.[0]?.value) m.member.email = uData.emailAddresses[0].value;
              }
            } catch (e) { /* Ignore */ }
          }
        }

        console.log("Enriched memberships:", allMemberships.map(m => ({ 
          name: m.member?.name, 
          displayName: m.member?.displayName, 
          email: m.member?.email 
        })));

        const usedChatIds = new Set<string>();
        let updatedCount = 0;
        
        // Ensure we don't accidentally match the same ID to multiple people
        const workingTeam = localTeam.map(m => ({ ...m }));

        // Pass 1: Exact Email
        allMemberships.forEach((m: any) => {
          if (m.member?.type !== 'HUMAN') return;
          const numericId = m.member.name.replace('users/', '');
          const dEmail = (m.member.email || '').toLowerCase().trim();
          if (!dEmail) return;

          const teamMember = workingTeam.find(tm => (tm.email || '').toLowerCase().trim() === dEmail);
          if (teamMember && !usedChatIds.has(numericId)) {
            if (teamMember.gChatUserId !== numericId) {
              teamMember.gChatUserId = numericId;
              updatedCount++;
            }
            usedChatIds.add(numericId);
          }
        });

        setLocalTeam(workingTeam);
        
        if (updatedCount > 0) {
          alert(`Successfully matched ${updatedCount} team member(s) to Google Chat IDs. Click 'Save Changes' to persist.`);
        } else {
          const unmapped = allMemberships
            .filter(m => m.member?.type === 'HUMAN' && !usedChatIds.has(m.member.name.replace('users/', '')))
            .map(m => `- ${m.member.displayName || 'Unknown'} (${m.member.name.replace('users/', '')})`)
            .join('\n');
          alert(`Scan complete. No new matches found.\n\nMembers currently in Space:\n${unmapped}`);
        }
      } else {
        alert('No memberships found in the space.');
      }
    } catch (error) {
      console.error('Error fetching memberships:', error);
      alert('An error occurred while fetching memberships. Check console for details.');
    } finally {
      setIsSyncingGChat(false);
    }
  };

  const handleUpdateGChatIds = () => {
    if (!googleClientId || !googleClientSecret) {
      setIsOAuthSetupOpen(true);
      return;
    }

    const spaceId = window.prompt("Please enter the Space ID to sync members from (e.g., spaces/AAAAxxxxxxx):");
    if (!spaceId) return;
    
    const normalizedSpaceId = spaceId.startsWith('spaces/') ? spaceId : `spaces/${spaceId}`;
    setPendingSpaceId(normalizedSpaceId);

    const redirectUri = `${window.location.origin}/oauth-callback.html`;
    const params = new URLSearchParams({
      client_id: googleClientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'https://www.googleapis.com/auth/chat.memberships.readonly https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email https://www.googleapis.com/auth/admin.directory.user.readonly',
      access_type: 'offline',
      prompt: 'consent'
    });
    
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
    window.open(authUrl, 'oauth_popup', 'width=600,height=700');
  };

  const downloadTemplate = () => {
    const headers = ['Name', 'Email', 'GChat User ID', 'Role (PM or FA)'];
    const row = ['"John Doe"', '"john@example.com"', '"123456789"', '"PM"'];
    const csvContent = [headers.join(','), row.join(',')].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'team_roster_template.csv');
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        
        const parseCSV = (csvText: string) => {
          const rows = [];
          let currentRow = [];
          let currentCell = '';
          let inQuotes = false;
          for (let i = 0; i < csvText.length; i++) {
            const char = csvText[i];
            const nextChar = csvText[i + 1];
            if (char === '"') {
              if (inQuotes && nextChar === '"') { currentCell += '"'; i++; }
              else inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
              currentRow.push(currentCell.trim());
              currentCell = '';
            } else if ((char === '\n' || char === '\r') && !inQuotes) {
              if (currentCell !== '' || currentRow.length > 0) {
                currentRow.push(currentCell.trim());
                rows.push(currentRow);
                currentRow = [];
                currentCell = '';
              }
              if (char === '\r' && nextChar === '\n') i++;
            } else {
              currentCell += char;
            }
          }
          if (currentCell !== '' || currentRow.length > 0) {
            currentRow.push(currentCell.trim());
            rows.push(currentRow);
          }
          return rows;
        };

        const rows = parseCSV(text);
        if (rows.length <= 1) return;
        
        const headers = rows[0].map(h => h.toLowerCase().trim());
        const currentBatch = [...localTeam];

        for (let i = 1; i < rows.length; i++) {
          const vals = rows[i];
          const member: TeamMember = {
            id: `u${Math.random().toString(36).substr(2, 9)}`,
            name: 'New Member',
            email: '',
            roles: [],
            isActive: true
          };

          headers.forEach((h, idx) => {
            const val = vals[idx];
            if (!val) return;
            if (h === 'name') member.name = val.trim();
            if (h === 'email') member.email = val.trim();
            if (h === 'gchatuserid' || h === 'gchat user id' || h === 'gchat_user_id') member.gChatUserId = val.trim();
            if (h === 'role') {
              if (val.toUpperCase().includes('PM')) member.roles.push('PM');
              if (val.toUpperCase().includes('FA')) member.roles.push('FA');
            }
          });

          if (member.roles.length === 0) member.roles = ['PM'];
          currentBatch.push(member);
        }

        setLocalTeam(currentBatch);
        setError(null);
      } catch (err) {
        setError('Failed to parse CSV file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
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
    <div className="w-full text-sm">
      <div className="flex flex-col gap-3 mb-4">
        <div className="flex justify-between items-start">
          <div className="flex gap-2 items-center flex-wrap">
            <button 
              onClick={() => setIsAddModalOpen(true)} 
              className="flex items-center gap-1 text-xs bg-cyan-600 hover:bg-cyan-700 text-white px-3 py-1.5 rounded-lg font-bold shadow-sm transition-all hover:scale-105 active:scale-95"
            >
              <Plus size={14} /> New Member
            </button>
            <div className="flex items-center">
              <label className="flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-1 rounded-l hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer border-r-0">
                <Upload size={14} /> Import CSV
                <input type="file" accept=".csv" className="hidden" onChange={handleFileUpload} />
              </label>
              <button 
                onClick={downloadTemplate} 
                title="Download CSV Template"
                className="flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-1 rounded-r hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-cyan-600 transition-colors border-l"
              >
                <Download size={14} />
              </button>
            </div>
            <div className="flex items-center gap-1">
              <button 
                onClick={handleUpdateGChatIds}
                disabled={isSyncingGChat}
                className="flex items-center gap-1 text-xs bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-l-lg font-bold shadow-sm hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-all disabled:opacity-50 border-r-0"
              >
                {isSyncingGChat ? (
                  <><Loader2 size={14} className="animate-spin" /> Syncing IDs...</>
                ) : (
                  <><Users size={14} /> Update GChat IDs</>
                )}
              </button>
              <button 
                onClick={() => setIsOAuthSetupOpen(true)}
                title="Configure Google OAuth"
                className="flex items-center justify-center p-1.5 text-xs bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 rounded-r-lg hover:bg-emerald-100 dark:hover:bg-emerald-900/40 transition-all border-l shadow-sm"
              >
                <Settings size={14} />
              </button>
            </div>
            <div className="flex items-center gap-2 px-2 py-1 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {isSaving ? (
                <div className="flex items-center gap-1.5 text-cyan-600 dark:text-cyan-400 font-bold text-xs">
                  <Loader2 size={14} className="animate-spin" />
                  <span>Syncing...</span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-500 font-bold text-xs">
                  <Save size={14} />
                  <span>All Changes Saved</span>
                </div>
              )}
            </div>
            {saveSuccess && <span className="text-sm text-emerald-500 font-bold ml-2 animate-pulse">Changes Saved!</span>}
          </div>
          {error && (
            <div className="bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 px-3 py-1.5 rounded flex items-center gap-2 text-sm animate-pulse">
              <AlertCircle size={16} />
              {error}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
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
          <select value={filterActive} onChange={e => setFilterActive(e.target.value as any)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option value="active">Active Members</option>
            <option value="inactive">Inactive Members</option>
            <option value="all">Show All</option>
          </select>
        </div>
      </div>

      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md overflow-hidden"
            >
              <div className="p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-cyan-100 dark:bg-cyan-900/30 rounded-xl text-cyan-600 dark:text-cyan-400">
                    <Plus size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Add Team Member</h3>
                    <p className="text-xs text-slate-500">Create a new member profile for the resource pool.</p>
                  </div>
                </div>
                
                <div className="space-y-4">
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Full Name</label>
                    <input 
                      autoFocus
                      type="text" 
                      value={newMemberName}
                      onChange={e => setNewMemberName(e.target.value)}
                      placeholder="e.g. John Doe"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white mb-4"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Email Address</label>
                    <input 
                      type="email" 
                      value={newMemberEmail}
                      onChange={e => setNewMemberEmail(e.target.value)}
                      placeholder="e.g. john@gappify.com"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white mb-4"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Jira Name Mapping (Optional)</label>
                    <input 
                      type="text" 
                      value={newMemberJiraName}
                      onChange={e => setNewMemberJiraName(e.target.value)}
                      placeholder="e.g. John Doe (exactly as in Jira)"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white mb-4"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Google Chat numeric user ID (Optional)</label>
                    <input 
                      type="text" 
                      value={newMemberGChatUserId}
                      readOnly
                      placeholder="Synced automatically via GChat"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 outline-none opacity-70 cursor-not-allowed text-slate-900 dark:text-white"
                    />
                  </div>
                  
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Member Roles (Select all that apply)</label>
                    <div className="flex gap-3 mb-4">
                      {(['PM', 'FA', 'customer'] as Role[]).map(role => (
                        <button
                          key={role}
                          onClick={() => {
                            setNewMemberRoles(prev => 
                              prev.includes(role) 
                                ? prev.filter(r => r !== role)
                                : [...prev, role]
                            );
                          }}
                          className={cn(
                            "flex-1 py-3 px-4 rounded-xl text-sm font-bold border transition-all capitalize",
                            newMemberRoles.includes(role)
                              ? "bg-cyan-50 border-cyan-500 text-cyan-600 dark:bg-cyan-900/20 shadow-sm shadow-cyan-500/10"
                              : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
                          )}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  {newMemberRoles.includes('customer') && (
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 rounded-xl p-3 mb-4 space-y-2">
                      <label className="block text-[10px] uppercase font-bold text-slate-500">Accessible Onboarding Projects</label>
                      <p className="text-[11px] text-slate-400">Select which projects this external customer user is permitted to access.</p>
                      <div className="max-h-32 overflow-y-auto space-y-1.5 border border-slate-200 dark:border-slate-700/50 p-2 rounded bg-white dark:bg-slate-900">
                        {projects.length === 0 ? (
                          <div className="text-xs text-slate-400 italic">No projects available in the roster.</div>
                        ) : (
                          projects.map(p => {
                            const isChecked = newMemberAccessibleProjects.includes(p.id);
                            return (
                              <label key={p.id} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 p-1 rounded">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => {
                                    setNewMemberAccessibleProjects(prev =>
                                      isChecked
                                        ? prev.filter(id => id !== p.id)
                                        : [...prev, p.id]
                                    );
                                  }}
                                  className="accent-cyan-600 rounded"
                                />
                                <span>{p.name}</span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">System Permissions</label>
                    <div className="flex gap-3">
                      {(['System Manager', 'System User'] as AdminRole[]).map(role => (
                        <button
                          key={role}
                          onClick={() => setNewMemberAdminRole(role)}
                          className={cn(
                            "flex-1 py-3 px-4 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-2",
                            newMemberAdminRole === role
                              ? "bg-emerald-50 border-emerald-500 text-emerald-600 dark:bg-emerald-900/20 shadow-sm shadow-emerald-500/10"
                              : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-700"
                          )}
                        >
                          {role === 'System Manager' ? <ShieldCheck size={14}/> : <User size={14}/>}
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              
              <div className="p-4 bg-slate-50 dark:bg-slate-800/50 flex gap-3">
                <button 
                  onClick={() => setIsAddModalOpen(false)}
                  className="flex-1 px-4 py-2 text-sm font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleAddMember}
                  disabled={!newMemberName.trim() || newMemberRoles.length === 0}
                  className="flex-1 px-4 py-2 text-sm font-bold bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl shadow-lg shadow-cyan-500/20 disabled:opacity-50 disabled:shadow-none transition-all"
                >
                  Add Member
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-[600px] overflow-y-auto shadow-sm">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase tracking-widest font-bold border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10 shadow-sm">
            <tr>
              <th className="p-3 cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc')}>
                <div className="flex items-center gap-1">
                  Name {sortDirection === 'asc' ? '↑' : '↓'}
                </div>
              </th>
              <th className="p-3">Email</th>
              <th className="p-3">Jira Name Mapping</th>
              <th className="p-3">GChat User ID</th>
              <th className="p-3">Role</th>
              <th className="p-3">System Permissions</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-center w-12"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50 text-slate-800 dark:text-slate-100">
            {filteredAndSortedTeam.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-400 italic bg-white dark:bg-slate-900 flex flex-col items-center gap-2">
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
                  <input type="email" value={t.email || ''} onChange={e => handleUpdate(t.id, 'email', e.target.value)} placeholder="Email..." className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded px-2 py-1 outline-none text-slate-900 dark:text-slate-200" />
                </td>
                <td className="p-2">
                  <input type="text" value={t.jiraName || ''} onChange={e => handleUpdate(t.id, 'jiraName', e.target.value)} placeholder="Matches Jira (falls back to Name)..." className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded px-2 py-1 outline-none text-slate-900 dark:text-slate-200" />
                </td>
                <td className="p-2">
                  <input type="text" value={t.gChatUserId || ''} readOnly placeholder="ID..." className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-100 dark:border-transparent opacity-70 cursor-not-allowed rounded px-2 py-1 outline-none text-slate-900 dark:text-slate-200 font-mono text-xs" />
                </td>
                <td className="p-2">
                  <div className="flex flex-col gap-1">
                    <div className="flex gap-3">
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={t.roles.includes('PM')} onChange={e => handleRoleChange(t.id, 'PM', e.target.checked)} className="accent-cyan-600" />
                        <span className="text-slate-700 dark:text-slate-300">PM</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={t.roles.includes('FA')} onChange={e => handleRoleChange(t.id, 'FA', e.target.checked)} className="accent-cyan-600" />
                        <span className="text-slate-700 dark:text-slate-300">FA</span>
                      </label>
                      <label className="flex items-center gap-1 cursor-pointer">
                        <input type="checkbox" checked={t.roles.includes('customer')} onChange={e => handleRoleChange(t.id, 'customer', e.target.checked)} className="accent-cyan-600" />
                        <span className="text-slate-700 dark:text-slate-300">Customer</span>
                      </label>
                    </div>
                    {t.roles.includes('customer') && (
                      <div className="mt-1 text-[11px] text-slate-500">
                        <span className="font-semibold block mb-0.5 text-[9px] uppercase text-slate-400">Projects:</span>
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {projects.map(p => {
                            const isAllowed = t.accessibleProjects?.includes(p.id);
                            return (
                              <button
                                key={p.id}
                                title={isAllowed ? "Remove access" : "Grant access"}
                                onClick={() => {
                                  const currentAccessible = t.accessibleProjects || [];
                                  const nextAccessible = currentAccessible.includes(p.id)
                                    ? currentAccessible.filter(id => id !== p.id)
                                    : [...currentAccessible, p.id];
                                  setLocalTeam(prev => prev.map(member => member.id === t.id ? { ...member, accessibleProjects: nextAccessible } : member));
                                }}
                                className={cn(
                                  "px-1.5 py-0.5 rounded text-[10px] border transition-colors cursor-pointer",
                                  isAllowed
                                    ? "bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 border-cyan-200 dark:border-cyan-800 font-bold"
                                    : "bg-slate-50 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700"
                                )}
                              >
                                {p.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </td>
                <td className="p-2">
                  <select 
                    value={t.adminRole || 'System User'} 
                    onChange={e => handleUpdate(t.id, 'adminRole', e.target.value)}
                    className={cn(
                      "w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded px-2 py-1 outline-none text-xs font-bold",
                      t.adminRole === 'System Manager' ? "text-emerald-600 dark:text-emerald-400" : "text-slate-600 dark:text-slate-400"
                    )}
                  >
                    <option value="System User">System User</option>
                    <option value="System Manager">System Manager</option>
                  </select>
                </td>
                <td className="p-2">
                  <button 
                    onClick={() => toggleActive(t.id)}
                    className={cn(
                      "px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider transition-colors",
                      t.isActive !== false 
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                        : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-500 border border-slate-200 dark:border-slate-700"
                    )}
                  >
                    {t.isActive !== false ? 'Active' : 'Deactivated'}
                  </button>
                </td>
                <td className="p-2 text-center text-slate-400 dark:text-slate-500">
                  <button onClick={() => handleDelete(t.id)} className="hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-500/10 transition-colors"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {isOAuthSetupOpen && (
          <div className="fixed inset-0 bg-slate-900/60 dark:bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 w-full max-w-md border border-slate-200 dark:border-slate-800"
            >
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <Settings className="text-cyan-600" />
                  Google OAuth Setup
                </h3>
                <button onClick={() => setIsOAuthSetupOpen(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                  <X size={20} />
                </button>
              </div>

              <div className="space-y-4 mb-6">
                <div>
                  <label className="block text-xs uppercase font-bold text-slate-500 mb-1.5 ml-1">Client ID</label>
                  <input 
                    type="password" 
                    value={googleClientId}
                    onChange={e => setGoogleClientId(e.target.value)}
                    placeholder="Enter your Google OAuth Client ID"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs uppercase font-bold text-slate-500 mb-1.5 ml-1">Client Secret</label>
                  <input 
                    type="password" 
                    value={googleClientSecret}
                    onChange={e => setGoogleClientSecret(e.target.value)}
                    placeholder="Enter your Google OAuth Client Secret"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white"
                  />
                </div>
                <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-200 dark:border-yellow-700/50 p-3 rounded-lg text-xs text-yellow-800 dark:text-yellow-400">
                  <ul className="list-disc pl-4 space-y-1">
                    <li>Create OAuth 2.0 Credentials in GCP Console.</li>
                    <li>Add <strong>{window.location.origin}/oauth-callback.html</strong> to Authorized redirect URIs.</li>
                    <li>Add the following to Scopes: <strong>.../auth/chat.memberships.readonly</strong>, <strong>.../auth/userinfo.profile</strong>, <strong>.../auth/userinfo.email</strong>, and <strong>.../auth/admin.directory.user.readonly</strong>. Ensure Admin SDK API and Google People API are enabled in GCP.</li>
                    <li className="mt-2 text-red-600 dark:text-red-400 font-bold">Important: You MUST configure the "Google Chat API" in GCP Console by filling out the "Configuration" tab (App name, Avatar URL, etc.). Set "Interactive features" to OFF if not building a bot. Google requires this for ANY Chat API access.</li>
                  </ul>
                </div>
              </div>

              <div className="flex gap-3">
                <button 
                  onClick={() => setIsOAuthSetupOpen(false)}
                  className="flex-1 px-4 py-2 text-sm font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl transition-all"
                >
                  Cancel
                </button>
                <button 
                  onClick={() => setIsOAuthSetupOpen(false)}
                  className="flex-1 px-4 py-2 text-sm font-bold bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl shadow-lg shadow-cyan-500/20 transition-all"
                >
                  Save & Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
