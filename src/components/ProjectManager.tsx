import React, { useState, useMemo, useEffect } from 'react';
import { Project, StageName, ClientSize, IntegrationType, TeamMember, TeamMemberForecast, StageStandard, AssignmentChange, UserSettings, BackupPlan } from '../types';
import { format, parseISO, isValid, addWeeks, differenceInWeeks, differenceInDays, isWithinInterval } from 'date-fns';
import { Plus, Trash2, Save, AlertCircle, Upload, Loader2, Search, History, ChevronDown, ChevronRight, Clock, Download, Users, ZapOff, CheckCircle2, PauseCircle, BellRing, MessageSquare, Sparkles, Award, AlertTriangle, X, Send, RefreshCw, ArrowRight, Link2, Umbrella, Globe } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { generateProjectSummary } from '../services/geminiService';

import { getExpectedDuration } from '../lib/domain';

export function ProjectManager({ projects, teamMembers, forecasts, onUpdateProjects, matrix, isSaving, history, currentMemberId, isManager = false, globalIncludeInactive = true, globalFilterMyProjects = false, userSettings, backupPlans = [] }: { projects: Project[], teamMembers: TeamMember[], forecasts?: TeamMemberForecast[], onUpdateProjects: (p: Project[], c: AssignmentChange[]) => void, matrix: StageStandard[], isSaving?: boolean, history: AssignmentChange[], currentMemberId?: string, isManager?: boolean, globalIncludeInactive?: boolean, globalFilterMyProjects?: boolean, userSettings: UserSettings, backupPlans?: BackupPlan[] }) {
  const [localProjects, setLocalProjects] = useState<Project[]>(projects);
  const gChatWebhookUrl = userSettings.gChatWebhookUrl;

  const isUserBackupForProject = (projectId: string, memberId?: string): boolean => {
    if (!memberId) return false;
    const getLocalTodayString = (): string => {
      const d = new Date();
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };
    const todayStr = getLocalTodayString();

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

  const isAuthorizedToEdit = (p: Project): boolean => {
    if (isManager) return true;
    if (!currentMemberId) return false;
    if (p.pmId === currentMemberId || p.faId === currentMemberId) return true;
    return isUserBackupForProject(p.id, currentMemberId);
  };

  // Sync with props when coming from API
  useEffect(() => {
    setLocalProjects(projects);
  }, [projects]);
  const [error, setError] = useState<string | null>(null);
  const [jiraSuccessMsg, setJiraSuccessMsg] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Jira Integration States
  const [isSyncingJira, setIsSyncingJira] = useState<string | null>(null);
  const [showJiraHub, setShowJiraHub] = useState(false);
  const [isBulkSyncing, setIsBulkSyncing] = useState(false);

  // Jira Alignment & Mapping Utilities
  const compareStage = (localStage: string, jiraStatus: string): boolean => {
    const lLower = (localStage || '').toLowerCase().trim();
    const jLower = (jiraStatus || '').toLowerCase().trim();
    
    // Check matrix mapping first
    if (matrix && matrix.length > 0) {
      const matchInMatrix = matrix.find(
        stg => stg.stageName.toLowerCase().trim() === lLower && 
               stg.jiraStatus && 
               stg.jiraStatus.toLowerCase().trim() === jLower
      );
      if (matchInMatrix) {
        return true;
      }
    }

    if (lLower === jLower) return true;
    
    // Special stages mapping: Canceled in Jira = Churned in RTP
    if (lLower === 'churned' && (jLower === 'canceled' || jLower === 'cancelled')) {
      return true;
    }

    // On hold + anything = On hold in RTP
    if (lLower === 'on hold' && jLower.includes('on hold')) {
      return true;
    }

    // Initial/Kick-off mapping
    if ((lLower === 'initial' || lLower === 'kick-off' || lLower === 'requirements') && 
        (jLower === 'to do' || jLower === 'backlog' || jLower === 'open' || jLower === 'new')) {
      return true;
    }
    
    // In Progress mapping
    if ((lLower.includes('integration') || lLower === 'design') && 
        (jLower === 'in progress' || jLower === 'in development' || jLower === 'coding' || jLower === 'implementation')) {
      return true;
    }
    
    // Testing / Hypercare mapping
    if ((lLower === 'hypercare' || lLower === 'gpfy uat' || lLower === 'client uat') && 
        (jLower === 'review' || jLower === 'qa' || jLower === 'testing' || jLower === 'uat' || jLower === 'under review')) {
      return true;
    }
    
    // Hold mapping
    if (lLower === 'on hold' && (jLower === 'paused' || jLower === 'deferred' || jLower === 'blocked')) {
      return true;
    }
    
    // Done mapping
    if (lLower === 'done' && (jLower === 'done' || jLower === 'completed' || jLower === 'resolved' || jLower === 'closed')) {
      return true;
    }
    
    return false;
  };

  const resolveStage = (jiraStatus: string, currentStage: string): string => {
    const jLower = (jiraStatus || '').toLowerCase().trim();

    // Check matrix mapping first
    if (matrix && matrix.length > 0) {
      const matchedStg = matrix.find(
        stg => stg.jiraStatus && stg.jiraStatus.toLowerCase().trim() === jLower
      );
      if (matchedStg) {
        return matchedStg.stageName;
      }
    }

    if (jLower === 'to do' || jLower === 'backlog' || jLower === 'open' || jLower === 'new') return 'Initial';
    if (jLower === 'done' || jLower === 'completed' || jLower === 'resolved' || jLower === 'closed') return 'Done';
    if (jLower === 'canceled' || jLower === 'cancelled') return 'Churned';
    if (jLower.includes('on hold') || jLower === 'paused' || jLower === 'deferred') return 'On Hold';
    return currentStage;
  };

  const formatDistanceToNowCustom = (dateStr: string) => {
    try {
      const diffMs = Date.now() - new Date(dateStr).getTime();
      const diffSecs = Math.floor(diffMs / 1000);
      if (diffSecs < 60) return 'secs';
      const diffMins = Math.floor(diffSecs / 60);
      if (diffMins < 60) return `${diffMins}m`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `${diffHours}h`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d`;
    } catch (e) {
      return 'now';
    }
  };

  const handleSyncJiraTicket = async (projectId: string, jiraKey: string) => {
    if (!jiraKey || !jiraKey.trim()) return;
    setIsSyncingJira(projectId);
    try {
      const riskO = userSettings.jiraRiskFieldOverride ? encodeURIComponent(userSettings.jiraRiskFieldOverride) : '';
      const sizeO = userSettings.jiraSizeFieldOverride ? encodeURIComponent(userSettings.jiraSizeFieldOverride) : '';
      const query = `?riskO=${riskO}&sizeO=${sizeO}`;
      const res = await fetch(`/api/jira/issue/${encodeURIComponent(jiraKey.trim())}${query}`);
      if (res.ok) {
        const syncDetails = await res.json();
        setLocalProjects(prev => prev.map(proj => {
          if (proj.id === projectId) {
            return {
              ...proj,
              jiraKey: jiraKey.toUpperCase().trim(),
              jiraSyncDetails: syncDetails
            };
          }
          return proj;
        }));
      } else {
        setError(`Failed to sync with Jira Issue "${jiraKey}": Server returned ${res.status}`);
      }
    } catch (err: any) {
      setError(`Failed to connect to Jira network: ${err.message}`);
    } finally {
      setIsSyncingJira(null);
    }
  };

  const handlePushToJira = async (projectId: string, jiraKey: string, field: string, value: string) => {
    setIsSyncingJira(projectId);
    setJiraSuccessMsg(null);
    try {
      let payloadValue = value;
      if (field === 'stage' && matrix && matrix.length > 0) {
        const stageConfig = matrix.find(
          stg => stg.stageName.toLowerCase().trim() === value.toLowerCase().trim()
        );
        if (stageConfig && stageConfig.jiraStatus) {
           payloadValue = stageConfig.jiraStatus;
        }
      }

      const riskO = userSettings.jiraRiskFieldOverride ? encodeURIComponent(userSettings.jiraRiskFieldOverride) : '';
      const sizeO = userSettings.jiraSizeFieldOverride ? encodeURIComponent(userSettings.jiraSizeFieldOverride) : '';
      const query = `?riskO=${riskO}&sizeO=${sizeO}`;
      const res = await fetch(`/api/jira/issue/${encodeURIComponent(jiraKey.trim())}${query}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ field, value: payloadValue })
      });
      if (res.ok) {
        const data = await res.json();
        setJiraSuccessMsg(data.message || `Push to Jira successful for ${jiraKey}`);
        setTimeout(() => setJiraSuccessMsg(null), 5000);

        // Refresh Jira sync details after pushing
        const getRes = await fetch(`/api/jira/issue/${encodeURIComponent(jiraKey.trim())}${query}`);
        if (getRes.ok) {
          const syncDetails = await getRes.json();
          setLocalProjects(prev => prev.map(proj => {
            if (proj.id === projectId) {
              return { ...proj, jiraSyncDetails: syncDetails };
            }
            return proj;
          }));
        }
      } else {
        try {
           const errData = await res.json();
           setError(`Failed to push to Jira Issue "${jiraKey}": ${errData.message || res.statusText}`);
        } catch {
           setError(`Failed to push to Jira Issue "${jiraKey}" (Status: ${res.status})`);
        }
      }
    } catch (err: any) {
      setError(`Failed to process reverse sync: ${err.message}`);
    } finally {
      setIsSyncingJira(null);
    }
  };

  const handleBulkSyncAll = async () => {
    const projectsToSync = localProjects.filter(p => !!p.jiraKey);
    if (projectsToSync.length === 0) return;
    setIsBulkSyncing(true);
    let updatedProjects = [...localProjects];
    
    const riskO = userSettings.jiraRiskFieldOverride ? encodeURIComponent(userSettings.jiraRiskFieldOverride) : '';
    const sizeO = userSettings.jiraSizeFieldOverride ? encodeURIComponent(userSettings.jiraSizeFieldOverride) : '';
    const query = `?riskO=${riskO}&sizeO=${sizeO}`;

    for (const p of projectsToSync) {
      try {
        const res = await fetch(`/api/jira/issue/${encodeURIComponent(p.jiraKey!)}${query}`);
        if (res.ok) {
          const syncDetails = await res.json();
          updatedProjects = updatedProjects.map(proj => {
            if (proj.id === p.id) {
              return {
                ...proj,
                jiraSyncDetails: syncDetails
              };
            }
            return proj;
          });
        }
      } catch (err) {
        console.error(`Bulk sync failed for project ${p.name}:`, err);
      }
    }
    
    setLocalProjects(updatedProjects);
    setIsBulkSyncing(false);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const discrepancies = useMemo(() => {
    const list: { id: string; project: Project; field: string; local: string; jira: string; pullAction: () => void; pushAction: () => void }[] = [];
    localProjects.forEach(p => {
      if (p.jiraKey && p.jiraSyncDetails) {
        // Stage mismatch
        const isStageAligned = compareStage(p.stage, p.jiraSyncDetails.status);
        if (!isStageAligned) {
          list.push({
            id: `${p.id}-stage`,
            project: p,
            field: 'Project Stage',
            local: p.stage,
            jira: p.jiraSyncDetails.status,
            pullAction: () => handleUpdate(p.id, 'stage', resolveStage(p.jiraSyncDetails!.status, p.stage) as any),
            pushAction: () => handlePushToJira(p.id, p.jiraKey!, 'stage', p.stage)
          });
        }
        // PM Assignee mismatch
        const pmMember = teamMembers.find(t => t.id === p.pmId);
        const pmName = pmMember?.name || 'None';
        const pmJiraName = pmMember?.jiraName || pmName;
        const jiraPm = p.jiraSyncDetails.projectManager || p.jiraSyncDetails.assigneeName || '';
        const isPmAligned = jiraPm ? pmJiraName.toLowerCase().trim() === jiraPm.toLowerCase().trim() : true;
        if (!isPmAligned && jiraPm) {
          const matchedMember = teamMembers.find(t => 
            t.name.toLowerCase().trim() === jiraPm.toLowerCase().trim() ||
            (t.jiraName && t.jiraName.toLowerCase().trim() === jiraPm.toLowerCase().trim())
          );
          if (matchedMember) {
            list.push({
              id: `${p.id}-pm`,
              project: p,
              field: 'Owner (PM)',
              local: pmName,
              jira: jiraPm,
              pullAction: () => handleUpdate(p.id, 'pmId', matchedMember.id),
              pushAction: () => handlePushToJira(p.id, p.jiraKey!, 'projectManager', pmJiraName)
            });
          }
        }

        // FA Assignee mismatch
        const faMember = teamMembers.find(t => t.id === p.faId);
        const faName = faMember?.name || 'None';
        const faJiraName = faMember?.jiraName || faName;
        const jiraFa = p.jiraSyncDetails.functionalAnalyst || '';
        const isFaAligned = jiraFa ? faJiraName.toLowerCase().trim() === jiraFa.toLowerCase().trim() : true;
        if (!isFaAligned && jiraFa) {
          const matchedMember = teamMembers.find(t => 
            t.name.toLowerCase().trim() === jiraFa.toLowerCase().trim() ||
            (t.jiraName && t.jiraName.toLowerCase().trim() === jiraFa.toLowerCase().trim())
          );
          if (matchedMember) {
            list.push({
              id: `${p.id}-fa`,
              project: p,
              field: 'Functional Analyst (FA)',
              local: faName,
              jira: jiraFa,
              pullAction: () => handleUpdate(p.id, 'faId', matchedMember.id),
              pushAction: () => handlePushToJira(p.id, p.jiraKey!, 'functionalAnalyst', faJiraName)
            });
          }
        }

        // Risk Mismatch
        const localRisk = p.riskLevel || 'Low';
        const jiraRiskSource = p.jiraSyncDetails.risk ? p.jiraSyncDetails.risk : (p.jiraSyncDetails.priority || 'Medium');
        
        const mappedJiraRisk = (priority: string): 'Low' | 'Medium' | 'High' => {
          const pLower = (priority || '').toLowerCase().trim();
          if (pLower.includes('low') || pLower.includes('lowest') || pLower.includes('p1')) {
            return 'Low';
          }
          if (pLower.includes('high') || pLower.includes('highest') || pLower.includes('p3') || pLower.includes('critical')) {
            return 'High';
          }
          return 'Medium';
        };

        const expectedRisk = mappedJiraRisk(jiraRiskSource);
        const isRiskAligned = localRisk === expectedRisk;
        if (!isRiskAligned) {
          list.push({
            id: `${p.id}-risk`,
            project: p,
            field: 'Risk Level',
            local: localRisk,
            jira: expectedRisk + ` (from ${jiraRiskSource})`,
            pullAction: () => handleUpdate(p.id, 'riskLevel', expectedRisk as any),
            pushAction: () => handlePushToJira(p.id, p.jiraKey!, 'riskLevel', localRisk)
          });
        }
        
        // Client Size (Market Segment) Mismatch
        const localSize = p.clientSize;
        const jiraSegment = p.jiraSyncDetails.marketSegment || 'Mid-Market';
        const mappedSegment = jiraSegment.toLowerCase().includes('enterprise') ? 'Enterprise' : 'Mid-Market';
        const isSizeAligned = localSize === mappedSegment;
        
        if (!isSizeAligned) {
          list.push({
            id: `${p.id}-size`,
            project: p,
            field: 'Client Size',
            local: localSize,
            jira: mappedSegment + ` (from ${jiraSegment})`,
            pullAction: () => handleUpdate(p.id, 'clientSize', mappedSegment as any),
            pushAction: () => handlePushToJira(p.id, p.jiraKey!, 'marketSegment', localSize)
          });
        }

        // Project Start Date
        const localStart = p.projectStartDate;
        const jiraCreated = p.jiraSyncDetails.created ? p.jiraSyncDetails.created.substring(0, 10) : '';
        const isStartAligned = !jiraCreated || localStart === jiraCreated;

        if (!isStartAligned && jiraCreated) {
          list.push({
            id: `${p.id}-startdate`,
            project: p,
            field: 'Project Start Date',
            local: localStart || 'None',
            jira: jiraCreated,
            pullAction: () => handleUpdate(p.id, 'projectStartDate', jiraCreated),
            pushAction: () => handlePushToJira(p.id, p.jiraKey!, 'created', localStart)
          });
        }
      }
    });
    return list;
  }, [localProjects, teamMembers]);
  
  const hasAutoSynced = React.useRef(false);
  useEffect(() => {
    if (userSettings.jiraAutoSyncOnLoad && !hasAutoSynced.current) {
      hasAutoSynced.current = true;
      handleBulkSyncAll();
    }
  }, [userSettings.jiraAutoSyncOnLoad]);

  // Sync with main state automatically (Debounced)
  useEffect(() => {
    const timer = setTimeout(() => {
      // Basic validation
      const isValidData = localProjects.every(p => 
        p.name && p.name.trim() !== '' &&
        p.pmId && p.faId &&
        p.stageStartDate && isValid(new Date(p.stageStartDate))
      );

      if (isValidData && JSON.stringify(localProjects) !== JSON.stringify(projects)) {
        // Compute changes for audit trail
        const changes: AssignmentChange[] = [];
        localProjects.forEach(lp => {
          const op = projects.find(p => p.id === lp.id);
          if (op) {
            const fields: ('pmId' | 'faId' | 'stage')[] = ['pmId', 'faId', 'stage'];
            fields.forEach(f => {
              if (lp[f] !== op[f]) {
                changes.push({
                  id: `ac${Math.random().toString(36).substr(2, 9)}`,
                  projectId: lp.id,
                  field: f,
                  oldValue: op[f] || 'None',
                  newValue: lp[f] || 'None',
                  updatedAt: new Date().toISOString(),
                  updatedBy: 'User' 
                });
              }
            });
          }
        });
        onUpdateProjects(localProjects, changes);
      }
    }, 800);
    return () => clearTimeout(timer);
  }, [localProjects, onUpdateProjects, projects]);

  // Filtering & Sorting State
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStage, setFilterStage] = useState<string>('All Stages');
  const [filterSize, setFilterSize] = useState<string>('All Sizes');
  const [filterQP, setFilterQP] = useState<string>('All');
  const [filterPM, setFilterPM] = useState<string>('All PMs');
  const [filterFA, setFilterFA] = useState<string>('All FAs');
  const [filterDelay, setFilterDelay] = useState<string>('All Statuses');
  const [filterRisk, setFilterRisk] = useState<string>('All Risks');
  const [showChurned, setShowChurned] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const [showOnHold, setShowOnHold] = useState(false);
  const [filterMyOnly, setFilterMyOnly] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [showGChatModal, setShowGChatModal] = useState(false);
  const [isSendingGChat, setIsSendingGChat] = useState(false);
  const [gChatStatus, setGChatStatus] = useState<'' | 'success' | 'error'>('');
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectJiraKey, setNewProjectJiraKey] = useState('');
  const [isPullingNewProjectJira, setIsPullingNewProjectJira] = useState(false);
  const [newProjectIsQP, setNewProjectIsQP] = useState(false);
  const [newProjectPM, setNewProjectPM] = useState('');
  const [newProjectFA, setNewProjectFA] = useState('');
  const [newProjectSize, setNewProjectSize] = useState<ClientSize>('Mid-Market');
  const [newProjectType, setNewProjectType] = useState<IntegrationType>('Mixed Integration');
  const [newProjectStage, setNewProjectStage] = useState<StageName>('Initial' as StageName);
  const [newProjectStartDate, setNewProjectStartDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [newProjectInitialDate, setNewProjectInitialDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [newProjectDomains, setNewProjectDomains] = useState('');
  const [sortField, setSortField] = useState<keyof Project | 'pmName' | 'faName' | 'delay'>('name');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [isSavingLocal, setIsSavingLocal] = useState(false);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [notifyingProjectId, setNotifyingProjectId] = useState<string | null>(null);

  const [notificationReview, setNotificationReview] = useState<{
    project: Project;
    text: string;
    webhook: string;
    type: 'Churn' | 'Victory';
  } | null>(null);
  const [isGeneratingNotification, setIsGeneratingNotification] = useState<string | null>(null);

  // Risk Level Change Modal State
  const [riskModalProject, setRiskModalProject] = useState<Project | null>(null);
  const [pendingRiskLevel, setPendingRiskLevel] = useState<import('../types').RiskLevel | null>(null);
  const [riskChangeReason, setRiskChangeReason] = useState('');

  const handleRiskChangeIntended = (projectId: string, newRisk: import('../types').RiskLevel) => {
    const proj = localProjects.find(p => p.id === projectId);
    if (proj && proj.riskLevel !== newRisk) {
      setRiskModalProject(proj);
      setPendingRiskLevel(newRisk);
      setRiskChangeReason('');
    }
  };

  const commitRiskChange = () => {
    if (riskModalProject && pendingRiskLevel !== null) {
      const currentMemberName = teamMembers.find(m => m.id === currentMemberId)?.name || 'System';
      setLocalProjects(prev => prev.map(p => {
        if (p.id === riskModalProject.id) {
          const logs = [...(p.logs || [])];
          logs.push({
            type: 'RiskLevel',
            oldValue: p.riskLevel || 'None',
            newValue: pendingRiskLevel,
            reason: riskChangeReason || 'No reason provided',
            updatedAt: new Date().toISOString(),
            updatedBy: currentMemberName
          });
          return { ...p, riskLevel: pendingRiskLevel, logs };
        }
        return p;
      }));
    }
    setRiskModalProject(null);
    setPendingRiskLevel(null);
  };

  const cancelRiskChange = () => {
    setRiskModalProject(null);
    setPendingRiskLevel(null);
  };

  const handleCurrentSituationBlur = (projectId: string, oldVal: string | undefined, newVal: string) => {
    const cleanOld = oldVal || '';
    const cleanNew = newVal.trim();
    if (cleanOld !== cleanNew) {
      const currentMemberName = teamMembers.find(m => m.id === currentMemberId)?.name || 'System';
      setLocalProjects(prev => prev.map(p => {
        if (p.id === projectId) {
          const logs = [...(p.logs || [])];
          logs.push({
            type: 'CurrentSituation',
            oldValue: cleanOld || 'None',
            newValue: cleanNew,
            updatedAt: new Date().toISOString(),
            updatedBy: currentMemberName
          });
          return { ...p, currentSituation: cleanNew, logs };
        }
        return p;
      }));
    }
  };

  const toggleExpand = (id: string) => {
    const next = new Set(expandedProjects);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedProjects(next);
  };

  const replaceVariables = (template: string, p: Project, aiMagic?: string) => {
    const pmObj = teamMembers.find(t => t.id === p.pmId);
    const faObj = teamMembers.find(t => t.id === p.faId);
    
    const pmTag = pmObj?.gChatUserId ? `<users/${pmObj.gChatUserId}>` : (pmObj?.name || 'PM');
    const faTag = faObj?.gChatUserId ? `<users/${faObj.gChatUserId}>` : (faObj?.name || 'FA');
    
    // Duration calculation for current stage or total
    const startDate = p.stageStartDate ? new Date(p.stageStartDate) : null;
    const currentDurationWeeks = (startDate && isValid(startDate)) ? differenceInWeeks(new Date(), startDate) : 0;

    // Efficiency logic
    let efficiencyMsg = "No duration data";
    if (p.history && p.history.length > 0) {
      let actualTotal = 0;
      let standardTotal = 0;
      p.history.forEach(h => {
        if (h.startedAt && h.completedAt) {
          const actual = differenceInWeeks(new Date(h.completedAt), new Date(h.startedAt));
          actualTotal += actual;
          const std = getExpectedDuration(p, h.stage.trim(), matrix);
          standardTotal += std;
        }
      });
      if (standardTotal > 0) {
        const diff = standardTotal - actualTotal;
        if (diff > 0) efficiencyMsg = `🚀 *Ahead of schedule!* (Completed ${diff} weeks faster than standard)`;
        else if (diff < 0) efficiencyMsg = `⚠️ *Delayed.* (Took ${Math.abs(diff)} weeks longer than standard)`;
        else efficiencyMsg = "✅ *On track.* (Completed exactly as per standard)";
      }
    }

    return template
      .replace(/{{ProjectName}}/g, p.name)
      .replace(/{{AssignedPM}}/g, pmTag)
      .replace(/{{AssignedFA}}/g, faTag)
      .replace(/{{Stage}}/g, p.stage)
      .replace(/{{Duration}}/g, `${currentDurationWeeks} weeks`)
      .replace(/{{Efficiency}}/g, efficiencyMsg)
      .replace(/{{AIMagic}}/g, aiMagic || 'AI summary unavailable')
      .replace(/{{AppURL}}/g, window.location.origin)
      .replace(/{{StaleCount}}/g, '0') // Fallbacks for massive variables just in case
      .replace(/{{StaleDays}}/g, '0')
      .replace(/{{StaleList}}/g, '');
  };

  const sendGChat = async () => {
    if (!gChatWebhookUrl || !gChatWebhookUrl.trim()) return;
    setIsSendingGChat(true);
    setGChatStatus('');

    try {
      const activeProjects = localProjects.filter(p => p.stage !== 'Done' && p.stage !== 'On Hold' && p.isChurned !== true && p.isCompleted !== true && p.isOnHold !== true);
      
      const staleProjects = activeProjects.filter(p => {
        let lastUpdateDate = p.stageStartDate ? new Date(p.stageStartDate) : null;
        if (p.logs && p.logs.length > 0) {
          const latestLog = p.logs.reduce((latest, log) => {
            const logDate = new Date(log.updatedAt);
            return logDate > latest ? logDate : latest;
          }, new Date(0));
          if (latestLog > (lastUpdateDate || new Date(0))) {
            lastUpdateDate = latestLog;
          }
        }
        const daysSinceLastUpdate = lastUpdateDate && isValid(lastUpdateDate) ? differenceInDays(new Date(), lastUpdateDate) : 0;
        return daysSinceLastUpdate >= (userSettings.staleDays || 7);
      });

      if (staleProjects.length === 0) {
        throw new Error('No stale projects found'); 
      }

      const template = userSettings.massiveNudgeTemplate || "*Daily Project Summary*\nThere are {{StaleCount}} stale projects that haven't been updated in {{StaleDays}}+ days:\n\n{{StaleList}}\n\n<{{AppURL}}|View in App>";

      const staleList = staleProjects.map(p => {
        const pmObj = teamMembers.find(t => t.id === p.pmId);
        const faObj = teamMembers.find(t => t.id === p.faId);
        const pm = pmObj ? (pmObj.gChatUserId ? `<users/${pmObj.gChatUserId}>` : pmObj.name) : 'Needs assignment';
        const fa = faObj ? (faObj.gChatUserId ? `<users/${faObj.gChatUserId}>` : faObj.name) : 'Needs assignment';
        return `• *${p.name}* (${pm} / ${fa})\n  Stage: _${p.stage}_`;
      }).join('\n\n');

      const text = template
        .replace(/{{StaleCount}}/g, staleProjects.length.toString())
        .replace(/{{StaleDays}}/g, (userSettings.staleDays || 7).toString())
        .replace(/{{StaleList}}/g, staleList)
        .replace(/{{AppURL}}/g, window.location.origin);

      const webhook = userSettings.massiveNudgeWebhookUrl || gChatWebhookUrl;
      if (!webhook) throw new Error('Webhook not configured');

      const response = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) throw new Error('Failed to send to G Chat');

      setGChatStatus('success');
      setTimeout(() => {
        setShowGChatModal(false);
        setGChatStatus('');
      }, 2000);
    } catch (error) {
      console.error(error);
      setGChatStatus('error');
    } finally {
      setIsSendingGChat(false);
    }
  };

  const handleNotifyProject = async (p: Project) => {
    const webhook = userSettings.nudgeWebhookUrl || userSettings.gChatWebhookUrl;
    if (!webhook || notifyingProjectId) return;
    setNotifyingProjectId(p.id);
    try {
      const defaultTemplate = "*Project Update Request*\nAttention {{AssignedPM}} & {{AssignedFA}}: Please provide an update for project *{{ProjectName}}*.\nStage: _{{Stage}}_\n<{{AppURL}}|View in Resource Manager>";
      const template = userSettings.nudgeTemplate || defaultTemplate;
      
      const text = replaceVariables(template, p);

      const response = await fetch(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });

      if (!response.ok) throw new Error('Failed to send notification');
    } catch (error) {
      console.error('Individual notification error:', error);
      setError('Failed to send individual notification.');
      setTimeout(() => setError(null), 3000);
    } finally {
      setNotifyingProjectId(null);
    }
  };

  const STAGES = useMemo(() => {
    // Collect stages from matrix in their original order
    const matrixStages = matrix.map(m => m.stageName.trim());
    const uniqueMatrixStages = Array.from(new Set(matrixStages));
    
    // Supplement with system stages and actual project stages
    // We keep 'Initial' as it's a common starting active stage
    const projectStages = projects.map(p => (p.stage || '').trim());
    
    // We include all stages, even terminal ones, so the user can filter by them directly from the dropdown
    const allStages = Array.from(new Set([...uniqueMatrixStages, 'Initial', 'On Hold', 'Done', 'Churned', ...projectStages]))
      .filter(s => s !== '');

    // Sort: Matrix order first, then others alphabetically
    return allStages.sort((a, b) => {
      const idxA = uniqueMatrixStages.indexOf(a);
      const idxB = uniqueMatrixStages.indexOf(b);
      
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      
      return a.localeCompare(b);
    });
  }, [matrix, projects]);

  const SIZES: ClientSize[] = ['Enterprise', 'Mid-Market'];
  const TYPES: IntegrationType[] = ['GPFY Integration', 'Customer Integration', 'Mixed Integration'];

  const filteredAndSortedProjects = useMemo(() => {
    return localProjects
      .map(p => {
        const startDate = p.stageStartDate ? parseISO(p.stageStartDate) : null;
        const avgWeeks = getExpectedDuration(p, p.stage, matrix);
        const weeksIn = (startDate && isValid(startDate)) ? differenceInWeeks(new Date(), startDate) : 0;
        const delayVal = avgWeeks > 0 ? weeksIn - avgWeeks : 0;
        return { ...p, calculatedDelay: delayVal };
      })
      .filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
        
        // Robust stage matching
        const currentStage = (p.stage || '').trim();
        const preChurnStage = (p.preChurnStage || '').trim();
        const targetStage = filterStage.trim();
        
        // If viewing churned, we allow matching either the current 'Churned' stage OR the stage it was in before churning
        let matchesStage = filterStage === 'All Stages' || currentStage === targetStage;
        if (showChurned && !matchesStage) {
          matchesStage = preChurnStage === targetStage;
        }
        if (showOnHold && !matchesStage) {
          matchesStage = (p.preHoldStage || '').trim() === targetStage;
        }
        if (showCompleted && !matchesStage) {
          matchesStage = (p.preCompleteStage || '').trim() === targetStage;
        }

        const matchesSize = filterSize === 'All Sizes' || p.clientSize === filterSize;

        // QP Filter matching
        const isQP = p.isQuickProject || p.name.toUpperCase().includes('(QP)');
        const matchesQP = filterQP === 'All' || (filterQP === 'QP' && isQP) || (filterQP === 'Standard' && !isQP);

        const matchesPM = filterPM === 'All PMs' || p.pmId === filterPM;
        const matchesFA = filterFA === 'All FAs' || p.faId === filterFA;
        
        let matchesDelay = true;
        if (filterDelay === 'Delayed') matchesDelay = p.calculatedDelay > 0 && p.stage !== 'Done' && p.stage !== 'On Hold';
        if (filterDelay === 'On Track') matchesDelay = p.calculatedDelay <= 0 || p.stage === 'Done' || p.stage === 'On Hold';
        
        const excludeChurned = !showChurned && !globalIncludeInactive;
        const matchesChurn = showChurned ? p.isChurned === true : (excludeChurned ? p.isChurned !== true : true);
        
        const excludeCompleted = !showCompleted && !globalIncludeInactive;
        const matchesCompleted = showCompleted ? p.isCompleted === true : (excludeCompleted ? p.isCompleted !== true : true);
        
        const excludeOnHold = !showOnHold && !globalIncludeInactive;
        const matchesOnHold = showOnHold ? p.isOnHold === true : (excludeOnHold ? p.isOnHold !== true : true);
        
        const effectiveFilterMyOnly = filterMyOnly || globalFilterMyProjects;
        const matchesMyOnly = effectiveFilterMyOnly && currentMemberId ? (p.pmId === currentMemberId || p.faId === currentMemberId || isUserBackupForProject(p.id, currentMemberId)) : true;
        
        const matchesRisk = filterRisk === 'All Risks' || (p.riskLevel || 'Low') === filterRisk;

        return matchesSearch && matchesStage && matchesSize && matchesQP && matchesPM && matchesFA && matchesDelay && matchesChurn && matchesCompleted && matchesOnHold && matchesMyOnly && matchesRisk;
      })
      .sort((a, b) => {
        let valA: any = a[sortField as keyof Project] || '';
        let valB: any = b[sortField as keyof Project] || '';
        
        if (sortField === 'pmName') {
          valA = teamMembers.find(t => t.id === a.pmId)?.name || '';
          valB = teamMembers.find(t => t.id === b.pmId)?.name || '';
        } else if (sortField === 'faName') {
          valA = teamMembers.find(t => t.id === a.faId)?.name || '';
          valB = teamMembers.find(t => t.id === b.faId)?.name || '';
        } else if (sortField === 'stageStartDate') {
          valA = a.stageStartDate ? new Date(a.stageStartDate).getTime() : 0;
          valB = b.stageStartDate ? new Date(b.stageStartDate).getTime() : 0;
        } else if (sortField === 'delay') {
          valA = a.calculatedDelay;
          valB = b.calculatedDelay;
        } else if (sortField === 'riskLevel') {
          const riskWeight = (r: any) => r === 'High' ? 4 : r === 'Medium' ? 3 : r === 'Low' ? 2 : 1;
          valA = riskWeight(a.riskLevel || 'Low');
          valB = riskWeight(b.riskLevel || 'Low');
        } else if (sortField === 'stage') {
          valA = STAGES.indexOf(valA);
          valB = STAGES.indexOf(valB);
          if (valA === -1) valA = 999;
          if (valB === -1) valB = 999;
        }

        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
  }, [localProjects, searchQuery, filterStage, filterSize, filterQP, filterPM, filterFA, filterDelay, filterRisk, showChurned, showCompleted, showOnHold, filterMyOnly, currentMemberId, sortField, sortDirection, teamMembers, matrix, globalIncludeInactive, globalFilterMyProjects, STAGES]);

  const toggleSort = (field: keyof Project | 'pmName' | 'faName' | 'delay') => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleUpdate = (id: string, field: keyof Project, value: any) => {
    if (field === 'name') {
      const isDuplicate = localProjects.some(lp => lp.id !== id && lp.name.trim().toLowerCase() === String(value).trim().toLowerCase());
      if (isDuplicate) {
        setError(`A project named "${value}" already exists.`);
        return;
      }
    }

    setLocalProjects(prev => prev.map(p => {
      if (p.id === id) {
        let history = p.history || [];
        const now = new Date().toISOString();
        const currentMemberName = teamMembers.find(m => m.id === currentMemberId)?.name || 'System';

        if (field === 'stageStartDate') {
          if (!p.projectStartDate) {
            setError(`Please set the "Project Started" date in the history panel before modifying the current stage start date.`);
            return p;
          }

          let updatedValue = value;
          const valDate = value ? new Date(value) : null;
          let newProjectStartDate = p.projectStartDate;

          let history = p.history ? [...p.history] : [];
          const currentStageIdx = history.findIndex(h => h.stage === p.stage && !h.completedAt);
          
          if (valDate) {
            if (currentStageIdx > 0) {
              const prevStage = history[currentStageIdx - 1];
              if (prevStage.completedAt && new Date(prevStage.completedAt) > valDate) {
                history[currentStageIdx - 1] = { ...prevStage, completedAt: updatedValue, updatedBy: currentMemberName };
              }
            }
            if (new Date(p.projectStartDate) > valDate) {
              setError(`Stage Start Date cannot be earlier than the Project Start Date.`);
              return p;
            }
          }
          
          if (currentStageIdx > -1 && updatedValue) {
             history[currentStageIdx] = { ...history[currentStageIdx], startedAt: updatedValue, updatedBy: currentMemberName };
          }
          
          return { ...p, stageStartDate: updatedValue, history, projectStartDate: newProjectStartDate };
        }

        if (field === 'stage' && p.stage !== value) {
          // Close current stage in history
          const lastHistoryIdx = history.findIndex(h => h.stage === p.stage && !h.completedAt);
          if (lastHistoryIdx > -1) {
            history = history.map((h, i) => i === lastHistoryIdx ? { ...h, completedAt: now, updatedBy: currentMemberName } : h);
          } else {
            // If not found (maybe initial load), add it closed
            history = [...history, { stage: p.stage, startedAt: p.stageStartDate, completedAt: now, updatedBy: currentMemberName }];
          }
          // Add new stage
          let newHistoryItem: { stage: StageName, startedAt: string, completedAt?: string, updatedBy?: string } = { stage: value, startedAt: now, updatedBy: currentMemberName };
          if (value === 'Done') {
            newHistoryItem.completedAt = now;
          }
          history = [...history, newHistoryItem];

          return { 
            ...p, 
            [field]: value, 
            stageStartDate: now, 
            history,
            isCompleted: value === 'Done',
            isChurned: value === 'Churned',
            isOnHold: value === 'On Hold'
          };
        }
        return { ...p, [field]: value };
      }
      return p;
    }));
    if (error) setError(null);
  };

  const getSuggestedMember = (proj: Partial<Project>, role: 'PM' | 'FA') => {
    const roleMembers = teamMembers.filter(t => t.roles.includes(role));
    if (roleMembers.length === 0) return '';
    if (!forecasts || forecasts.length === 0) return roleMembers[0]?.id || '';
    
    let bestMember = roleMembers[0]?.id || '';
    let minLoad = Infinity;

    for (const member of roleMembers) {
      const f = forecasts.find(fm => fm.id === member.id);
      if (!f) {
        if (minLoad > 0) {
          minLoad = 0;
          bestMember = member.id;
        }
        continue;
      }
      
      const weeklyTotals: number[] = [];
      f.projects.forEach(p => {
        if (p.id !== proj.id) {
          p.forecast.forEach((wk, idx) => {
            weeklyTotals[idx] = (weeklyTotals[idx] || 0) + wk.hours;
          });
        }
      });
      const maxH = weeklyTotals.length > 0 ? Math.max(...weeklyTotals) : 0;
      
      const enterpriseCount = f.projects.filter(p => p.clientSize === 'Enterprise' && p.id !== proj.id).length;
      let score = maxH;
      if (proj.clientSize === 'Enterprise') {
         score += enterpriseCount * 2;
      }

      if (score < minLoad) {
        minLoad = score;
        bestMember = f.id;
      }
    }
    return bestMember;
  };

  const handlePullNewProjectJira = async () => {
    if (!newProjectJiraKey.trim()) return;
    setIsPullingNewProjectJira(true);
    
    try {
      const riskO = userSettings.jiraRiskFieldOverride ? encodeURIComponent(userSettings.jiraRiskFieldOverride) : '';
      const sizeO = userSettings.jiraSizeFieldOverride ? encodeURIComponent(userSettings.jiraSizeFieldOverride) : '';
      const query = `?riskO=${riskO}&sizeO=${sizeO}`;
      
      const res = await fetch(`/api/jira/issue/${encodeURIComponent(newProjectJiraKey.trim())}${query}`);
      if (res.ok) {
        const syncDetails = await res.json();
        if (syncDetails.summary) {
          setNewProjectName(syncDetails.summary);
        }
        
        let foundStage = resolveStage(syncDetails.status, 'Initial');
        setNewProjectStage(foundStage as StageName);
        
        if (syncDetails.created) {
          setNewProjectStartDate(syncDetails.created.substring(0, 10));
          setNewProjectInitialDate(syncDetails.created.substring(0, 10));
        }

        const pmName = syncDetails.projectManager || syncDetails.assigneeName || '';
        if (pmName) {
           const teamPM = teamMembers.find(t => (t.jiraName && t.jiraName.toLowerCase() === pmName.toLowerCase()) || t.name.toLowerCase() === pmName.toLowerCase());
           if (teamPM) setNewProjectPM(teamPM.id);
        }

        const faName = syncDetails.functionalAnalyst || '';
        if (faName) {
           const teamFA = teamMembers.find(t => (t.jiraName && t.jiraName.toLowerCase() === faName.toLowerCase()) || t.name.toLowerCase() === faName.toLowerCase());
           if (teamFA) setNewProjectFA(teamFA.id);
        }
        
        const jiraSegment = syncDetails.marketSegment || 'Mid-Market';
        const mappedSegment = jiraSegment.toLowerCase().includes('enterprise') ? 'Enterprise' : 'Mid-Market';
        setNewProjectSize(mappedSegment as ClientSize);

      } else {
        setError(`Failed to fetch Jira Issue "${newProjectJiraKey}": ${res.status}`);
      }
    } catch (err: any) {
      setError(`Failed to connect to Jira network: ${err.message}`);
    } finally {
      setIsPullingNewProjectJira(false);
    }
  };

  const handleAddProject = () => {
    if (!newProjectName.trim()) return;

    if (localProjects.some(lp => lp.name.trim().toLowerCase() === newProjectName.trim().toLowerCase())) {
       setError(`A project named "${newProjectName.trim()}" already exists.`);
       return;
    }

    let initialDate = newProjectStage !== 'Initial' ? new Date(newProjectInitialDate).toISOString() : new Date(newProjectStartDate).toISOString();

    const newProj: Project = {
      id: `p${Math.random().toString(36).substr(2, 9)}`,
      name: newProjectName.trim(),
      jiraKey: newProjectJiraKey ? newProjectJiraKey.toUpperCase().trim() : undefined,
      isQuickProject: newProjectIsQP,
      pmId: newProjectPM || getSuggestedMember({ clientSize: newProjectSize }, 'PM'),
      faId: newProjectFA || getSuggestedMember({ clientSize: newProjectSize }, 'FA'),
      clientSize: newProjectSize,
      stage: newProjectStage,
      projectStartDate: initialDate,
      stageStartDate: new Date(newProjectStartDate).toISOString(),
      integrationType: newProjectType,
      history: [{ stage: newProjectStage, startedAt: new Date(newProjectStartDate).toISOString(), updatedBy: teamMembers.find(m => m.id === currentMemberId)?.name || 'System' }],
      domains: newProjectDomains.trim()
    };
    
    setLocalProjects([newProj, ...localProjects]);
    setNewProjectName('');
    setNewProjectJiraKey('');
    setNewProjectIsQP(false);
    setNewProjectPM('');
    setNewProjectFA('');
    setNewProjectStartDate(format(new Date(), 'yyyy-MM-dd'));
    setNewProjectInitialDate(format(new Date(), 'yyyy-MM-dd'));
    setNewProjectDomains('');
    setIsAddModalOpen(false);
    if (error) setError(null);
  };

  const downloadTemplate = () => {
    const headers = ['Project Name', 'PM Name', 'FA Name', 'Client Size', 'Stage', 'Integration Type', 'Stage Start Date'];
    const row = ['"Example Project"', '"John Doe"', '"Jane Smith"', '"Mid-Market"', '"Initial"', '"Mixed Integration"', format(new Date(), 'yyyy-MM-dd')];
    const csvContent = [headers.join(','), row.join(',')].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', 'project_roster_template.csv');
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
        
        // Robust CSV Parser (handles quotes and commas in values)
        const parseCSV = (csvText: string) => {
          const rows = [];
          let currentRow = [];
          let currentCell = '';
          let inQuotes = false;
          
          for (let i = 0; i < csvText.length; i++) {
            const char = csvText[i];
            const nextChar = csvText[i + 1];
            
            if (char === '"') {
              if (inQuotes && nextChar === '"') {
                currentCell += '"';
                i++;
              } else {
                inQuotes = !inQuotes;
              }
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
        const currentBatch = [...localProjects];

        for (let i = 1; i < rows.length; i++) {
          const vals = rows[i];
          const proj: any = {
             id: `p${Math.random().toString(36).substr(2, 9)}`,
             name: 'Imported Project',
             clientSize: 'Mid-Market',
             stage: 'Initial',
             integrationType: 'Mixed Integration',
             stageStartDate: new Date().toISOString()
          };

          headers.forEach((h, idx) => {
            const val = vals[idx];
            if (!val) return;

            // Prioritize specific fields to avoid name collisions
            if (h === 'pm name' || h === 'pm') {
               const tm = teamMembers.find(t => t.name.toLowerCase().trim() === val.toLowerCase().trim());
               if (tm) proj.pmId = tm.id;
            } else if (h === 'fa name' || h === 'fa') {
               const tm = teamMembers.find(t => t.name.toLowerCase().trim() === val.toLowerCase().trim());
               if (tm) proj.faId = tm.id;
            } else if (h === 'project name' || h === 'name') {
               proj.name = val;
            } else if (h.includes('size')) {
               if (SIZES.includes(val as any)) proj.clientSize = val;
            } else if (h === 'stage' || h === 'status') {
               const stageVal = val === 'Canceled' ? 'Churned' : val;
               if (STAGES.includes(stageVal as any) || stageVal === 'Churned' || stageVal === 'Done' || stageVal === 'On Hold') {
                 proj.stage = stageVal;
                 if (stageVal === 'Churned') proj.isChurned = true;
                 if (stageVal === 'Done') proj.isCompleted = true;
                 if (stageVal === 'On Hold') proj.isOnHold = true;
               }
            } else if (h.includes('integration') || h.includes('type')) {
               if (TYPES.includes(val as any)) proj.integrationType = val;
            } else if (h.includes('date') || h.includes('start')) {
               const d = new Date(val);
               if (isValid(d)) proj.stageStartDate = d.toISOString();
            } else if (h.includes('risk level') || h === 'risk') {
               const riskMap: Record<string, import('../types').RiskLevel> = {
                  'Low': 'Low', 'Medium': 'Medium', 'High': 'High', 'N/A': 'N/A', 'n/a': 'N/A', 'none': 'N/A'
               };
               if (riskMap[val]) {
                  proj.riskLevel = riskMap[val];
               }
            } else if (h.includes('description of status') || h.includes('situation')) {
               proj.currentSituation = val;
            }
          });

          if (!proj.pmId) proj.pmId = getSuggestedMember(proj, 'PM');
          if (!proj.faId) proj.faId = getSuggestedMember(proj, 'FA');
          
          if (!currentBatch.some(lp => lp.name.trim().toLowerCase() === proj.name.trim().toLowerCase())) {
            currentBatch.push(proj as Project);
          }
        }

        setLocalProjects(currentBatch);
        setError(null);
      } catch (err) {
        console.error('CSV Import Error:', err);
        setError('Failed to parse CSV file. Please ensure it follows the template.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDelete = (id: string) => {
    setLocalProjects(prev => prev.filter(p => p.id !== id));
    if (error) setError(null);
  };

  const handleChurn = async (id: string) => {
    const p = localProjects.find(lp => lp.id === id);
    if (!p) return;

    const isChurning = !p.isChurned;
    
    setLocalProjects(prev => prev.map(lp => {
      if (lp.id === id) {
        let targetStage: StageName = lp.stage;
        let preChurnStage = lp.preChurnStage;

        if (isChurning) {
          preChurnStage = lp.stage;
          targetStage = 'Churned' as any;
        } else {
          if (lp.preChurnStage && lp.preChurnStage !== 'Churned') {
            targetStage = lp.preChurnStage;
          } else {
            const lastActive = lp.history?.slice().reverse().find(h => h.stage !== 'Churned' && h.stage !== 'Done' && h.stage !== 'On Hold');
            targetStage = lastActive ? lastActive.stage : 'Initial' as any;
          }
        }

        return { 
          ...lp, 
          isChurned: isChurning,
          isCompleted: false,
          isOnHold: false,
          preChurnStage,
          stage: targetStage,
          stageStartDate: new Date().toISOString()
        };
      }
      return lp;
    }));

    if (isChurning && (userSettings.churnWebhookUrl || gChatWebhookUrl) && userSettings.churnTemplate) {
      try {
        setIsGeneratingNotification(p.id);
        const webhook = userSettings.churnWebhookUrl || gChatWebhookUrl;
        const aiMagic = await generateProjectSummary(p.name, 'Churn', undefined, p.logs);
        const text = replaceVariables(userSettings.churnTemplate, { ...p, isChurned: true, stage: 'Churned' as any }, aiMagic);
        
        setNotificationReview({
          project: p,
          text,
          webhook: webhook!,
          type: 'Churn'
        });
      } catch (err) {
        console.error('Churn notification generation failed:', err);
      } finally {
        setIsGeneratingNotification(null);
      }
    }
    if (error) setError(null);
  };

  const handleComplete = async (id: string) => {
    const p = localProjects.find(lp => lp.id === id);
    if (!p) return;

    const isCompleting = !p.isCompleted;

    setLocalProjects(prev => prev.map(lp => {
      if (lp.id === id) {
        let targetStage: StageName = lp.stage;
        let preCompleteStage = lp.preCompleteStage;
        
        let history = lp.history ? [...lp.history] : [];
        const now = new Date().toISOString();
        const currentMemberName = teamMembers.find(m => m.id === currentMemberId)?.name || 'System';

        if (isCompleting) {
          preCompleteStage = lp.stage;
          targetStage = 'Done' as any;
          
          const lastHistoryIdx = history.findIndex(h => h.stage === lp.stage && !h.completedAt);
          if (lastHistoryIdx > -1) {
            history = history.map((h, i) => i === lastHistoryIdx ? { ...h, completedAt: now, updatedBy: currentMemberName } : h);
          } else {
            history = [...history, { stage: lp.stage, startedAt: lp.stageStartDate, completedAt: now, updatedBy: currentMemberName }];
          }
          
          history = [...history, { stage: 'Done', startedAt: now, completedAt: now, updatedBy: currentMemberName }];
        } else {
          if (lp.preCompleteStage && lp.preCompleteStage !== 'Done') {
            targetStage = lp.preCompleteStage;
          } else {
            targetStage = 'Initial' as any;
          }
          history = [...history, { stage: targetStage, startedAt: now, updatedBy: currentMemberName }];
        }

        return { 
          ...lp, 
          isCompleted: isCompleting,
          isChurned: false,
          isOnHold: false,
          preCompleteStage,
          stage: targetStage,
          stageStartDate: now,
          history
        };
      }
      return lp;
    }));

    if (isCompleting && (userSettings.victoryWebhookUrl || gChatWebhookUrl) && userSettings.victoryTemplate) {
      try {
        setIsGeneratingNotification(p.id);
        const webhook = userSettings.victoryWebhookUrl || gChatWebhookUrl;
        const totalWeeks = p.history?.reduce((acc: number, h: any) => {
          if (h.startedAt && h.completedAt) {
            return acc + differenceInWeeks(new Date(h.completedAt), new Date(h.startedAt));
          }
          return acc;
        }, 0) || 0;
        const aiMagic = await generateProjectSummary(p.name, 'Victory', totalWeeks, p.logs);
        const text = replaceVariables(userSettings.victoryTemplate, { ...p, isCompleted: true, stage: 'Done' as any }, aiMagic);

        setNotificationReview({
          project: p,
          text,
          webhook: webhook!,
          type: 'Victory'
        });
      } catch (err) {
        console.error('Victory notification generation failed:', err);
      } finally {
        setIsGeneratingNotification(null);
      }
    }
    if (error) setError(null);
  };

  const handleOnHold = (id: string) => {
    setLocalProjects(prev => prev.map(p => {
      if (p.id === id) {
        const isHolding = !p.isOnHold;
        
        let targetStage: StageName = p.stage;
        let preHoldStage = p.preHoldStage;

        if (isHolding) {
          preHoldStage = p.stage;
          targetStage = 'On Hold' as any;
        } else {
          if (p.preHoldStage && p.preHoldStage !== 'On Hold') {
            targetStage = p.preHoldStage;
          } else {
             targetStage = 'Initial' as any;
          }
        }

        return { 
          ...p, 
          isOnHold: isHolding,
          isChurned: false, 
          isCompleted: false,
          preHoldStage,
          stage: targetStage,
          stageStartDate: new Date().toISOString()
        };
      }
      return p;
    }));
    if (error) setError(null);
  };

  const handleSave = () => {
    for (let i = 0; i < localProjects.length; i++) {
      const p = localProjects[i];
      if (!p.name || p.name.trim() === '') {
        setError(`Row ${i + 1}: Project Name is required.`);
        return;
      }
      if (!p.pmId) {
        setError(`Row ${i + 1}: PM is required for project "${p.name}".`);
        return;
      }
      if (!p.faId) {
        setError(`Row ${i + 1}: FA is required for project "${p.name}".`);
        return;
      }
      if (!p.stageStartDate) {
        setError(`Row ${i + 1}: Stage Start Date is required for project "${p.name}".`);
        return;
      }
      const parsedDate = new Date(p.stageStartDate);
      if (!isValid(parsedDate)) {
        setError(`Row ${i + 1}: Invalid Stage Start Date for project "${p.name}".`);
        return;
      }
    }
    setError(null);
    onUpdateProjects(localProjects, []);
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const sendNotification = async () => {
    if (!notificationReview) return;
    try {
      await fetch(notificationReview.webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: notificationReview.text }),
      });
    } catch (err) {
      console.error(`Send ${notificationReview.type} notification failed:`, err);
    }
    setNotificationReview(null);
  };

  return (
    <div className="w-full text-sm">
      <div className="flex flex-col gap-3 mb-4">
        <div className="flex justify-between items-start">
          <div className="flex gap-2 items-center flex-wrap">
            {isManager && (
              <button 
                onClick={() => setIsAddModalOpen(true)} 
                className="flex items-center gap-1 text-xs bg-cyan-600 hover:bg-cyan-700 text-white px-3 py-1.5 rounded-lg font-bold shadow-sm transition-all hover:scale-105 active:scale-95"
              >
                <Plus size={14} /> New Project
              </button>
            )}
            <button 
              onClick={() => setShowJiraHub(true)} 
              className="flex items-center gap-1 text-xs bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg font-bold shadow-sm transition-all hover:scale-105 active:scale-95 cursor-pointer"
            >
              <div className="w-3.5 h-3.5 rounded bg-white text-blue-600 flex items-center justify-center font-black text-[9px] select-none shadow-sm pb-px">J</div>
              Jira Status Hub
            </button>
            {isManager && (
              <div className="flex items-center">
                <button 
                  onClick={() => setShowGChatModal(true)} 
                  title="Send Daily Summary to G Chat"
                  className="flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-1 rounded-l hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors border-r-0"
                >
                  <MessageSquare size={14} className="text-emerald-500" /> Notify
                </button>
                <label className="flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 px-2 py-1 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition-colors cursor-pointer border-r-0 border-l">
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
            )}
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
          {jiraSuccessMsg && (
            <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 px-3 py-1.5 rounded flex items-center gap-2 text-sm animate-pulse">
              <CheckCircle2 size={16} />
              {jiraSuccessMsg}
            </div>
          )}
        </div>

        {/* Search and Filters Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-8 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
            <input 
              type="text" 
              placeholder="Search project..." 
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs outline-none focus:border-cyan-500"
            />
          </div>
          <select value={filterStage} onChange={e => setFilterStage(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option>All Stages</option>
            {STAGES.map(s => <option key={s}>{s}</option>)}
          </select>
          <select value={filterSize} onChange={e => setFilterSize(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option>All Sizes</option>
            {SIZES.map(s => <option key={s}>{s}</option>)}
          </select>
          <select value={filterQP} onChange={e => setFilterQP(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option value="All">All Types</option>
            <option value="QP">QP Only</option>
            <option value="Standard">Standard Only</option>
          </select>
          <select value={filterDelay} onChange={e => setFilterDelay(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option>All Statuses</option>
            <option>Delayed</option>
            <option>On Track</option>
          </select>
          <select value={filterRisk} onChange={e => setFilterRisk(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option>All Risks</option>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
            <option>N/A</option>
          </select>
          <select value={filterPM} onChange={e => setFilterPM(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option value="All PMs">All PMs</option>
            {teamMembers.filter(t => t.roles.includes('PM')).map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
          </select>
          <select value={filterFA} onChange={e => setFilterFA(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs outline-none">
            <option value="All FAs">All FAs</option>
            {teamMembers.filter(t => t.roles.includes('FA')).map(tm => <option key={tm.id} value={tm.id}>{tm.name}</option>)}
          </select>
          <button 
            onClick={() => {
              setShowChurned(!showChurned);
              if (!showChurned) {
                setShowCompleted(false);
                setShowOnHold(false);
              }
            }}
            className={cn(
              "flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all",
              showChurned 
                ? "bg-amber-100 dark:bg-amber-900/30 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-400" 
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
            )}
          >
            <ZapOff size={14} />
            {showChurned ? 'Show Active Only' : 'Show Churned'}
          </button>
          <button 
            onClick={() => {
              setShowCompleted(!showCompleted);
              if (!showCompleted) {
                setShowChurned(false);
                setShowOnHold(false);
              }
            }}
            className={cn(
              "flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all",
              showCompleted 
                ? "bg-emerald-100 dark:bg-emerald-900/30 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-400" 
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
            )}
          >
            <CheckCircle2 size={14} />
            {showCompleted ? 'Show Active Only' : 'Show Completed'}
          </button>
          <button 
            onClick={() => {
              setShowOnHold(!showOnHold);
              if (!showOnHold) {
                setShowChurned(false);
                setShowCompleted(false);
              }
            }}
            className={cn(
              "flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all",
              showOnHold 
                ? "bg-blue-100 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-blue-700 dark:text-blue-400" 
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
            )}
          >
            <PauseCircle size={14} />
            {showOnHold ? 'Show Active Only' : 'Show On Hold'}
          </button>
          {currentMemberId && (
            <button 
              onClick={() => setFilterMyOnly(!filterMyOnly)}
              className={cn(
                "flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-all",
                filterMyOnly 
                  ? "bg-cyan-100 dark:bg-cyan-900/30 border-cyan-300 dark:border-cyan-700 text-cyan-700 dark:text-cyan-400" 
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50"
              )}
            >
              <Users size={14} />
              {filterMyOnly ? 'Show All Projects' : 'My Projects'}
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {isAddModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-xl overflow-hidden"
            >
              <div className="p-6">
                <div className="flex items-center gap-3 mb-6">
                  <div className="p-3 bg-cyan-100 dark:bg-cyan-900/30 rounded-xl text-cyan-600 dark:text-cyan-400">
                    <Plus size={24} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create New Project</h3>
                    <p className="text-xs text-slate-500">Configure the complete project profile to initialize tracking.</p>
                  </div>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="md:col-span-2">
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Jira Ticket (Optional)</label>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        value={newProjectJiraKey}
                        onChange={e => setNewProjectJiraKey(e.target.value.toUpperCase())}
                        onKeyDown={e => { if (e.key === 'Enter') handlePullNewProjectJira(); }}
                        placeholder="e.g. PROJ-123"
                        className="flex-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white text-sm uppercase"
                      />
                      <button
                        onClick={handlePullNewProjectJira}
                        disabled={!newProjectJiraKey.trim() || isPullingNewProjectJira}
                        className="bg-blue-100 hover:bg-blue-200 text-blue-700 dark:bg-blue-900/30 dark:hover:bg-blue-900/50 dark:text-blue-400 font-bold text-xs px-4 rounded-xl transition-colors disabled:opacity-50 flex items-center justify-center min-w-[70px]"
                        title="Pull details from Jira"
                      >
                        {isPullingNewProjectJira ? <Loader2 size={14} className="animate-spin" /> : 'Connect'}
                      </button>
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <div className="flex justify-between items-end mb-1.5 ml-1">
                      <label className="block text-[10px] uppercase font-bold text-slate-400">Project Name</label>
                      <label className="flex items-center gap-1.5 text-[10px] uppercase font-bold text-cyan-600 dark:text-cyan-400 cursor-pointer hover:opacity-80 transition-opacity">
                        <input 
                          type="checkbox"
                          checked={newProjectIsQP}
                          onChange={e => setNewProjectIsQP(e.target.checked)}
                          className="rounded border-cyan-300 dark:border-cyan-700 text-cyan-500 focus:ring-cyan-500/20 bg-transparent"
                        />
                        Quick Project (QP)
                      </label>
                    </div>
                    <input 
                      autoFocus
                      type="text" 
                      value={newProjectName}
                      onChange={e => setNewProjectName(e.target.value)}
                      placeholder="e.g. Q4 Integration Hub"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Client Size</label>
                    <select 
                      value={newProjectSize}
                      onChange={e => setNewProjectSize(e.target.value as ClientSize)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-sm"
                    >
                      {SIZES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Integration Type</label>
                    <select 
                      value={newProjectType}
                      onChange={e => setNewProjectType(e.target.value as IntegrationType)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-sm"
                    >
                      {TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Initial Stage</label>
                    <select 
                      value={newProjectStage}
                      onChange={e => setNewProjectStage(e.target.value as StageName)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-sm"
                    >
                      {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>

                  <div className={cn(newProjectStage !== 'Initial' ? 'md:col-span-1' : 'md:col-span-2')}>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">{newProjectStage !== 'Initial' ? 'Stage Start Date' : 'Project Start Date'}</label>
                    <input 
                      type="date"
                      value={newProjectStartDate}
                      max={newProjectStage !== 'Initial' ? format(new Date(), 'yyyy-MM-dd') : undefined}
                      onChange={e => setNewProjectStartDate(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-slate-900 dark:text-white text-sm"
                    />
                  </div>

                  {newProjectStage !== 'Initial' && (
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Project Initial Date</label>
                    <input 
                      type="date"
                      value={newProjectInitialDate}
                      max={format(new Date(), 'yyyy-MM-dd')}
                      onChange={e => setNewProjectInitialDate(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 text-slate-900 dark:text-white text-sm border-dashed"
                    />
                  </div>
                  )}

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Assign PM</label>
                    <select 
                      value={newProjectPM}
                      onChange={e => setNewProjectPM(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-sm"
                    >
                      <option value="">Auto-Assign Best Load</option>
                      {teamMembers.filter(t => t.roles.includes('PM') && t.isActive !== false).map(tm => (
                        <option key={tm.id} value={tm.id}>{tm.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Assign FA</label>
                    <select 
                      value={newProjectFA}
                      onChange={e => setNewProjectFA(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 text-sm"
                    >
                      <option value="">Auto-Assign Best Load</option>
                      {teamMembers.filter(t => t.roles.includes('FA') && t.isActive !== false).map(tm => (
                        <option key={tm.id} value={tm.id}>{tm.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1.5 ml-1">Customer Email Domains (Optional)</label>
                    <input 
                      type="text" 
                      value={newProjectDomains}
                      onChange={e => setNewProjectDomains(e.target.value)}
                      placeholder="e.g. acme.com, partner.com, external.com (comma-separated)"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all text-slate-900 dark:text-white text-sm"
                    />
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
                  onClick={handleAddProject}
                  disabled={!newProjectName.trim()}
                  className="flex-1 px-4 py-2 text-sm font-bold bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl shadow-lg shadow-cyan-500/20 disabled:opacity-50 disabled:shadow-none transition-all"
                >
                  Create Project
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-[600px] overflow-y-auto shadow-sm">
        <table className="w-full text-xs text-left relative table-auto">
          <thead className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase tracking-widest font-bold border-b border-slate-200 dark:border-slate-700 sticky top-0 z-10 shadow-sm text-[10px]">
            <tr>
              <th className="p-1 px-1.5 w-[220px] min-w-[170px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('name')}>
                <div className="flex items-center gap-1 text-[9px]">
                  Project Name {sortField === 'name' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[80px] min-w-[70px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('pmName')}>
                <div className="flex items-center gap-1 text-[9px]">
                  PM {sortField === 'pmName' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[80px] min-w-[70px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('faName')}>
                <div className="flex items-center gap-1 text-[9px]">
                  FA {sortField === 'faName' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[70px] min-w-[65px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('clientSize')}>
                <div className="flex items-center gap-1 text-[9px]">
                  Size {sortField === 'clientSize' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[100px] min-w-[90px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('stage')}>
                <div className="flex items-center gap-1 text-[9px]">
                  Stage {sortField === 'stage' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[100px] min-w-[90px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('integrationType')}>
                <div className="flex items-center gap-1 text-[9px]">
                  Integration {sortField === 'integrationType' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[60px] min-w-[55px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('riskLevel' as any)}>
                <div className="flex items-center gap-1 text-[9px]">
                  Risk {sortField === 'riskLevel' as any && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[110px] min-w-[80px] text-[9px]">Current Situation</th>
              <th className="p-1 px-1.5 w-[95px] min-w-[85px] cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('stageStartDate')}>
                <div className="flex items-center gap-1 text-[9px]">
                  Start Date {sortField === 'stageStartDate' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 w-[45px] min-w-[40px] text-center cursor-pointer hover:text-cyan-600 transition-colors" onClick={() => toggleSort('delay')}>
                <div className="flex items-center gap-1 justify-center text-[9px]">
                  Delay {sortField === 'delay' && (sortDirection === 'asc' ? '↑' : '↓')}
                </div>
              </th>
              <th className="p-1 px-1.5 text-center w-[75px] min-w-[65px]"></th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 dark:divide-slate-800/50 text-slate-800 dark:text-slate-100">
            {filteredAndSortedProjects.length === 0 ? (
              <tr>
                <td colSpan={11} className="p-8 text-center text-slate-400 italic bg-white dark:bg-slate-900 flex flex-col items-center gap-2">
                  <Search size={32} className="opacity-20 mb-2" />
                  No projects match your current filters.
                </td>
              </tr>
            ) : filteredAndSortedProjects.map(p => {
              // Safely extract the date portion for the input value
              let dateValue = '';
              const startDate = p.stageStartDate ? new Date(p.stageStartDate) : null;
              if (startDate && isValid(startDate)) {
                dateValue = startDate.toISOString().split('T')[0];
              }
              
              const avgWeeks = getExpectedDuration(p, p.stage, matrix);
              const expectedCompletion = (startDate && isValid(startDate)) ? addWeeks(startDate, avgWeeks) : null;
              
              const weeksIn = (startDate && isValid(startDate)) ? differenceInWeeks(new Date(), startDate) : 0;
              const delay = avgWeeks > 0 ? weeksIn - avgWeeks : 0;
              const isDelayed = delay > 0 && p.stage !== 'Done' && p.stage !== 'On Hold';
              
              const suggestedPM = getSuggestedMember(p, 'PM');
              const suggestedFA = getSuggestedMember(p, 'FA');
              const isExpanded = expandedProjects.has(p.id);

              let lastUpdateDate = startDate;
              if (p.logs && p.logs.length > 0) {
                const latestLog = p.logs.reduce((latest, log) => {
                  const logDate = new Date(log.updatedAt);
                  return logDate > latest ? logDate : latest;
                }, new Date(0));
                if (latestLog > (lastUpdateDate || new Date(0))) {
                  lastUpdateDate = latestLog;
                }
              }
              const daysSinceLastUpdate = lastUpdateDate && isValid(lastUpdateDate) ? differenceInDays(new Date(), lastUpdateDate) : 0;
              const isStale = daysSinceLastUpdate >= (userSettings.staleDays || 7) && p.stage !== 'Done' && p.stage !== 'On Hold' && p.isChurned !== true && p.isCompleted !== true && p.isOnHold !== true;

              const today = new Date();
              const activeBackup = backupPlans?.find(bp => {
                try {
                  const start = parseISO(bp.startDate);
                  const end = parseISO(bp.endDate);
                  if (!isValid(start) || !isValid(end)) return false;
                  return isWithinInterval(today, { start, end }) && bp.coverages.some(c => c.projectId === p.id);
                } catch {
                  return false;
                }
              });
              const coverage = activeBackup?.coverages.find(c => c.projectId === p.id);
              const backupPm = coverage?.backupPmId ? teamMembers.find(t => t.id === coverage.backupPmId) : null;
              const backupFa = coverage?.backupFaId ? teamMembers.find(t => t.id === coverage.backupFaId) : null;

              return (
                <React.Fragment key={p.id}>
                  <tr className={cn(
                    "hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors",
                    activeBackup ? "bg-cyan-50/60 dark:bg-cyan-900/20" : "bg-white dark:bg-slate-900/10",
                    isDelayed && "bg-rose-50/50 dark:bg-rose-500/5 group",
                    (isStale && !isDelayed) && "bg-amber-50/30 dark:bg-amber-500/5"
                  )}>
                    <td className="p-1 px-2 border-l-4 border-l-transparent relative">
                      {isStale && (
                        <div className="absolute left-0 top-1/2 -translate-y-1/2 flex h-full w-1 overflow-hidden" title={`No updates in ${daysSinceLastUpdate} days`}>
                          <div className="w-full bg-amber-400"></div>
                        </div>
                      )}
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => toggleExpand(p.id)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 shrink-0">
                          {isExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                        </button>
                        <input 
                          type="text" 
                          value={p.name} 
                          onChange={e => handleUpdate(p.id, 'name', e.target.value)} 
                          disabled={!isAuthorizedToEdit(p)}
                          className="flex-1 min-w-0 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded px-1.5 py-0.5 outline-none text-slate-900 dark:text-slate-200 font-medium text-[11px] shadow-sm disabled:cursor-not-allowed transition-colors" 
                        />
                        {activeBackup && (
                          <div className="text-cyan-500 shrink-0" title="Active backup coverage">
                            <Umbrella size={14} />
                          </div>
                        )}
                        {p.jiraKey ? (
                          <div className="flex items-center gap-1 shrink-0">
                            <div 
                              onClick={(e) => {
                                e.stopPropagation();
                                if (!isExpanded) toggleExpand(p.id);
                              }}
                              title={p.jiraSyncDetails ? `Jira Status: "${p.jiraSyncDetails.status}". Click project to inspect.` : "Linked: Click project to configure alignment."}
                              className={cn(
                                "flex items-center gap-0.5 cursor-pointer text-[9px] font-bold px-1 py-0.25 rounded border transition-all hover:scale-105 active:scale-95",
                                p.jiraSyncDetails 
                                  ? compareStage(p.stage, p.jiraSyncDetails.status)
                                    ? "bg-blue-50 text-blue-600 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-800"
                                    : "bg-rose-50 text-rose-600 border-rose-300 dark:bg-rose-950/25 dark:text-rose-400 dark:border-rose-900 animate-pulse font-extrabold"
                                  : "bg-slate-100 text-slate-500 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700 font-mono"
                              )}
                            >
                              <Link2 size={8} className="shrink-0" />
                              <span>{p.jiraKey}</span>
                              {p.jiraSyncDetails && !compareStage(p.stage, p.jiraSyncDetails.status) && (
                                <span className="text-[8px] font-bold text-rose-600 dark:text-rose-400 animate-bounce">⚡</span>
                              )}
                            </div>
                            <a
                              href={p.jiraSyncDetails?.url || `https://gappify.atlassian.net/browse/${p.jiraKey}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="p-1 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors cursor-pointer"
                              title="Open Jira Issue"
                            >
                              <Link2 size={10} className="stroke-[2.5]" />
                            </a>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!isExpanded) toggleExpand(p.id);
                            }}
                            title="Connect Jira Issue"
                            className="shrink-0 flex items-center justify-center p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-300 dark:text-slate-600 hover:text-blue-500 transition-all font-bold text-[10px]"
                          >
                            <Link2 size={11} />
                          </button>
                        )}
                        <label 
                          title="Quick Project"
                          className={cn(
                            "flex items-center justify-center shrink-0 w-6 h-5 rounded cursor-pointer transition-colors border",
                            p.isQuickProject || p.name.toUpperCase().includes('(QP)')
                              ? "bg-cyan-100 dark:bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800"
                              : "bg-slate-50 dark:bg-slate-800/50 text-slate-400 border-slate-200 dark:border-slate-700 hover:text-slate-500 dark:hover:text-slate-300"
                          )}
                        >
                          <input 
                            type="checkbox"
                            checked={!!(p.isQuickProject || p.name.toUpperCase().includes('(QP)'))}
                            onChange={e => handleUpdate(p.id, 'isQuickProject', e.target.checked)}
                            className="hidden"
                          />
                          <span className="text-[9px] font-bold">QP</span>
                        </label>
                        <button 
                          onClick={(e) => {
                            e.stopPropagation();
                            handleNotifyProject(p);
                          }}
                          disabled={!(userSettings.nudgeWebhookUrl?.trim() || userSettings.gChatWebhookUrl?.trim()) || notifyingProjectId === p.id}
                          title={isStale ? `Stale: No updates in ${daysSinceLastUpdate} days. Click to notify assigned members.` : "Send status update nudge to assigned members."}
                          className={cn(
                            "shrink-0 flex items-center p-1 rounded transition-all",
                            isStale 
                              ? "text-amber-500 hover:bg-amber-100 dark:hover:bg-amber-900/30" 
                              : "text-slate-300 dark:text-slate-600 hover:text-cyan-500 hover:bg-cyan-50 dark:hover:bg-cyan-900/20",
                            (!gChatWebhookUrl || notifyingProjectId === p.id) && "opacity-50 cursor-not-allowed"
                          )}
                        >
                          {notifyingProjectId === p.id ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            <BellRing size={14} className={cn(isStale && "animate-bounce")} />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="p-1 px-1.5 align-top">
                       <select 
                         value={p.pmId} 
                         onChange={e => handleUpdate(p.id, 'pmId', e.target.value)} 
                         disabled={!isAuthorizedToEdit(p)}
                         className={cn("w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded pl-1 pr-1 py-0.5 outline-none text-slate-900 dark:text-slate-200 text-[10px] disabled:opacity-50 disabled:cursor-not-allowed transition-colors", backupPm && "line-through text-slate-400 dark:text-slate-500")}
                       >
                         {p.pmId === '' && <option value="">PM</option>}
                         {teamMembers.filter(t => t.roles.includes('PM') && (t.isActive !== false || t.id === p.pmId)).map(tm => (
                           <option key={tm.id} value={tm.id}>
                             {tm.name} {tm.id === suggestedPM ? ' (Suggested)' : ''} {tm.isActive === false ? ' (Inactive)' : ''}
                           </option>
                         ))}
                       </select>
                       {backupPm && (
                         <div className="text-[10px] text-cyan-600 dark:text-cyan-400 italic font-bold mt-1 flex items-center gap-1 leading-tight flex-wrap" title={`Backup: ${coverage?.actionRequired || ''}`}>
                            <Umbrella size={10} className="shrink-0" />
                            {backupPm.name}
                         </div>
                       )}
                     </td>
                     <td className="p-1 px-1.5 align-top">
                       <select 
                         value={p.faId} 
                         onChange={e => handleUpdate(p.id, 'faId', e.target.value)} 
                         disabled={!isAuthorizedToEdit(p)}
                         className={cn("w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded pl-1 pr-1 py-0.5 outline-none text-slate-900 dark:text-slate-200 text-[10px] disabled:opacity-50 disabled:cursor-not-allowed transition-colors", backupFa && "line-through text-slate-400 dark:text-slate-500")}
                       >
                         {p.faId === '' && <option value="">FA</option>}
                         {teamMembers.filter(t => t.roles.includes('FA') && (t.isActive !== false || t.id === p.faId)).map(tm => (
                           <option key={tm.id} value={tm.id}>
                             {tm.name} {tm.id === suggestedFA ? ' (Suggested)' : ''} {tm.isActive === false ? ' (Inactive)' : ''}
                           </option>
                         ))}
                       </select>
                       {backupFa && (
                         <div className="text-[10px] text-cyan-600 dark:text-cyan-400 italic font-bold mt-1 flex items-center gap-1 leading-tight flex-wrap" title={`Backup: ${coverage?.actionRequired || ''}`}>
                            <Umbrella size={10} className="shrink-0" />
                            {backupFa.name}
                         </div>
                       )}
                     </td>
                     <td className="p-1 px-1.5">
                       <select 
                         value={p.clientSize} 
                         onChange={e => handleUpdate(p.id, 'clientSize', e.target.value as ClientSize)} 
                         disabled={!isAuthorizedToEdit(p)}
                         className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded pl-1 pr-1 py-0.5 outline-none text-slate-900 dark:text-slate-200 font-bold text-[10px] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                       >
                         {SIZES.map(s => <option key={s} value={s}>{s}</option>)}
                       </select>
                     </td>
                     <td className="p-1 px-1.5">
                       <div className="flex flex-col">
                         <select 
                           value={p.stage} 
                           onChange={e => handleUpdate(p.id, 'stage', e.target.value as StageName)} 
                           disabled={!isAuthorizedToEdit(p)}
                           className={cn(
                             "w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded pl-1 pr-1 py-0.5 outline-none text-slate-900 dark:text-slate-200 text-[10px] disabled:opacity-50 disabled:cursor-not-allowed transition-colors",
                             isDelayed && "text-rose-600 dark:text-rose-400 font-bold"
                           )}
                         >
                           <option value="">Stage</option>
                           {STAGES.map(s => <option key={s} value={s}>{s}</option>)}
                         </select>
                         {expectedCompletion && (
                           <span className={cn(
                             "text-[8px] font-bold px-0.5 mt-0.5",
                             isDelayed ? "text-rose-500" : "text-slate-400"
                           )}>
                             Exp: {format(expectedCompletion, 'MMM d')}
                           </span>
                         )}
                       </div>
                     </td>
                     <td className="p-1 px-1.5">
                       <select 
                         value={p.integrationType} 
                         onChange={e => handleUpdate(p.id, 'integrationType', e.target.value as IntegrationType)} 
                         disabled={!isAuthorizedToEdit(p)}
                         className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded pl-1 pr-1 py-0.5 outline-none text-slate-900 dark:text-slate-200 text-[10px] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                       >
                         {TYPES.map(s => <option key={s} value={s}>{s}</option>)}
                       </select>
                     </td>
                     <td className="p-1 px-1.5">
                       <select 
                         value={p.riskLevel || 'Low'} 
                         onChange={e => handleRiskChangeIntended(p.id, e.target.value as import('../types').RiskLevel)} 
                         disabled={!isAuthorizedToEdit(p)}
                         className={cn(
                           "w-full border border-slate-200 dark:border-transparent rounded pl-1 pr-1 py-0.5 outline-none text-[10px] font-bold disabled:opacity-50 disabled:cursor-not-allowed transition-colors",
                           (!p.riskLevel || p.riskLevel === 'Low') && "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:border-slate-700",
                           p.riskLevel === 'Medium' && "bg-yellow-50 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400 dark:hover:border-slate-700",
                           p.riskLevel === 'High' && "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400 dark:hover:border-slate-700",
                           p.riskLevel === 'N/A' && "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-slate-700"
                         )}
                       >
                         <option value="Low">Low</option>
                         <option value="Medium">Medium</option>
                         <option value="High">High</option>
                         <option value="N/A">N/A</option>
                       </select>
                     </td>
                     <td className="p-1 px-1.5">
                       <input 
                         key={`${p.id}_${p.currentSituation || ''}`}
                         type="text" 
                         defaultValue={p.currentSituation || ''} 
                         onBlur={e => handleCurrentSituationBlur(p.id, p.currentSituation, e.target.value)} 
                         disabled={!isAuthorizedToEdit(p)}
                         placeholder="Current Situation..."
                         className="w-full min-w-[70px] bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded px-1.5 py-0.5 outline-none text-slate-900 dark:text-slate-200 text-[10px] disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                       />
                     </td>
                     <td className="p-1 px-1.5">
                       <div className="flex flex-col">
                         <input 
                           type="date" 
                           value={dateValue} 
                           max={p.stage !== 'Initial' ? format(new Date(), 'yyyy-MM-dd') : undefined}
                           onChange={e => {
                             const val = e.target.value;
                             if (val) {
                               handleUpdate(p.id, 'stageStartDate', new Date(val).toISOString());
                             } else {
                               handleUpdate(p.id, 'stageStartDate', '');
                             }
                           }} 
                           disabled={!isAuthorizedToEdit(p)}
                           className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-transparent hover:border-slate-300 dark:hover:border-slate-700 focus:border-cyan-500 rounded px-1 py-0.5 outline-none text-slate-900 dark:text-slate-200 text-[10px] disabled:opacity-50 disabled:cursor-not-allowed transition-colors" style={{ colorScheme: 'auto' }} 
                         />
                       </div>
                     </td>
                     <td className="p-1 px-1.5 text-center">
                      {isDelayed ? (
                        <div className="flex flex-col items-center">
                          <span className="text-[10px] font-black text-rose-600 dark:text-rose-400">+{delay}w</span>
                          <Clock size={10} className="text-rose-400" />
                        </div>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-500">On Track</span>
                      )}
                    </td>
                    <td className="p-1 px-1.5 text-center text-slate-400 dark:text-slate-500">
                      <div className="flex items-center justify-center gap-1">
                        {isAuthorizedToEdit(p) && (
                          <>
                            <button 
                              onClick={() => handleComplete(p.id)} 
                              title={p.isCompleted ? "Reopen Project" : "Mark as Done"}
                              disabled={isGeneratingNotification === p.id}
                              className={cn(
                                "p-1 rounded transition-colors",
                                p.isCompleted 
                                  ? "text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/10" 
                                  : "hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-500/10",
                                isGeneratingNotification === p.id && "opacity-50 cursor-not-allowed animate-pulse"
                              )}
                            >
                              {isGeneratingNotification === p.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                            </button>
                            <button 
                              onClick={() => handleOnHold(p.id)} 
                              title={p.isOnHold ? "Resume Project" : "Place On Hold"}
                              className={cn(
                                "p-1 rounded transition-colors",
                                p.isOnHold 
                                  ? "text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/10" 
                                  : "hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-500/10"
                              )}
                            >
                              <PauseCircle size={14} />
                            </button>
                            <button 
                              onClick={() => handleChurn(p.id)} 
                              title={p.isChurned ? "Unchurn Project" : "Churn Project (Move to History)"}
                              disabled={isGeneratingNotification === p.id}
                              className={cn(
                                "p-1 rounded transition-colors",
                                p.isChurned 
                                  ? "text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/10" 
                                  : "hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-500/10",
                                isGeneratingNotification === p.id && "opacity-50 cursor-not-allowed animate-pulse"
                              )}
                            >
                              {isGeneratingNotification === p.id ? <Loader2 size={14} className="animate-spin" /> : <ZapOff size={14} />}
                            </button>
                          </>
                        )}
                        {isAuthorizedToEdit(p) ? (
                          <button onClick={() => handleDelete(p.id)} title="Delete Project" className="hover:text-rose-600 dark:hover:text-rose-400 p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-500/10 transition-colors">
                            <Trash2 size={14} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                  {isExpanded && (
                    <tr className="bg-slate-50 dark:bg-slate-800/20">
                      <td colSpan={10} className="p-4">
                        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-inner">
                          <div className="flex items-center justify-between gap-2 mb-3 text-slate-600 dark:text-slate-400">
                            <div className="flex items-center gap-2">
                              <History size={16} />
                              <h4 className="text-xs font-bold uppercase tracking-widest">Project Stage History & Timeline</h4>
                            </div>
                            <div className="flex items-center gap-2">
                              <label className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Project Started:</label>
                              <input 
                                type="date" 
                                max={format(new Date(), 'yyyy-MM-dd')}
                                value={p.projectStartDate ? new Date(p.projectStartDate).toISOString().split('T')[0] : ''} 
                                onChange={(e) => {
                                  const val = e.target.value;
                                  if (val) {
                                    handleUpdate(p.id, 'projectStartDate', new Date(val).toISOString());
                                  }
                                }} 
                                disabled={!isAuthorizedToEdit(p)}
                                className="bg-transparent border border-slate-200 dark:border-slate-700 rounded px-2 py-1 outline-none text-xs text-slate-700 dark:text-slate-300 disabled:opacity-50"
                              />
                            </div>
                          </div>
                          
                          {(() => {
                            const allStandards = matrix.filter(m => m.clientSize === p.clientSize);
                            const currentStageIdx = allStandards.findIndex(s => s.stageName === p.stage);
                            
                            // Identify integration stages
                            const integrationStagesList = ['GPFY Integration', 'Customer Integration', 'Mixed Integration'];
                            
                            const filteredStandards = allStandards.filter(s => {
                              if (integrationStagesList.includes(s.stageName)) {
                                return s.stageName === p.integrationType;
                              }
                              return true;
                            });

                            let runningEndDate: Date | null = null;
                            let projectTotalWeeks = 0;

                            const stageCardsData = filteredStandards.map((mStd, mIdx) => {
                              const matchingHistory = (p.history || []).filter(h => h.stage === mStd.stageName);
                              const historyEntry = matchingHistory[matchingHistory.length - 1];
                              const isActive = p.stage === mStd.stageName;
                              const isFuture = currentStageIdx !== -1 && allStandards.findIndex(s => s.stageName === mStd.stageName) > currentStageIdx;
                              const isPast = currentStageIdx !== -1 && allStandards.findIndex(s => s.stageName === mStd.stageName) < currentStageIdx;

                              let statusText: 'Pending' | 'In Progress' | 'Completed' = 'Pending';
                              if (historyEntry?.completedAt || isPast) {
                                statusText = 'Completed';
                              } else if (isActive) {
                                statusText = 'In Progress';
                              }

                              let startAtDate: Date | null = null;
                              let endAtDate: Date | null = null;
                              let expectedEndDate: Date | null = null;
                              let durationWeeks: number | null = null;

                              if (historyEntry?.startedAt) {
                                startAtDate = new Date(historyEntry.startedAt);
                              } else if (isActive) {
                                startAtDate = new Date(p.stageStartDate);
                              } else if (isFuture && runningEndDate) {
                                startAtDate = runningEndDate;
                              }

                              const hAvg = getExpectedDuration(p, mStd.stageName, matrix);
                              if (historyEntry?.completedAt) {
                                endAtDate = new Date(historyEntry.completedAt);
                              } else if (isActive && startAtDate) {
                                const weeksPassed = differenceInWeeks(new Date(), startAtDate);
                                const dur = Math.max(hAvg, weeksPassed);
                                endAtDate = addWeeks(startAtDate, dur);
                              } else if (isFuture && startAtDate) {
                                endAtDate = addWeeks(startAtDate, hAvg);
                              }

                              if (startAtDate) {
                                expectedEndDate = addWeeks(startAtDate, hAvg);
                              }

                              if (historyEntry?.completedAt && startAtDate) {
                                durationWeeks = differenceInWeeks(new Date(historyEntry.completedAt), startAtDate);
                              } else if (isActive && startAtDate) {
                                durationWeeks = differenceInWeeks(new Date(), startAtDate);
                              }

                              const hDelay = (durationWeeks !== null && hAvg > 0) ? durationWeeks - hAvg : 0;

                              if (endAtDate) runningEndDate = endAtDate;

                              if (durationWeeks !== null) projectTotalWeeks += durationWeeks;
                              else if (isActive || isFuture) projectTotalWeeks += hAvg;

                              return {
                                stageName: mStd.stageName,
                                statusText,
                                startAtDate,
                                endAtDate,
                                expectedEndDate,
                                durationWeeks,
                                hDelay,
                                hAvg,
                                historyEntry,
                                isActive,
                                isPast,
                                isFuture
                              };
                            });

                            return (
                              <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                                  {stageCardsData.map((card, idx) => (
                                    <div 
                                      key={idx} 
                                      className={cn(
                                        "relative border rounded-xl p-3 flex flex-col justify-between transition-all duration-300",
                                        card.isActive 
                                          ? "bg-cyan-50/50 dark:bg-cyan-950/20 border-cyan-500/40 shadow-sm ring-1 ring-cyan-500/10" 
                                          : card.statusText === 'Completed'
                                            ? "bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-500/20"
                                            : "bg-slate-50/50 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800/80 opacity-90"
                                      )}
                                    >
                                      {/* Card Header */}
                                      <div className="flex items-start justify-between gap-1.5 mb-2">
                                        <h5 className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate pr-1" title={card.stageName}>
                                          {card.stageName}
                                        </h5>
                                        {card.statusText === 'Completed' ? (
                                          <span className="shrink-0 flex items-center gap-0.5 text-[8px] font-black uppercase text-emerald-600 dark:text-emerald-400 bg-emerald-100 dark:bg-emerald-900/30 px-1.5 py-0.5 rounded-sm">
                                            ✓ Done
                                          </span>
                                        ) : card.statusText === 'In Progress' ? (
                                          <span className="shrink-0 flex items-center gap-0.5 text-[8px] font-black uppercase text-cyan-600 dark:text-cyan-400 bg-cyan-100 dark:bg-cyan-900/30 px-1.5 py-0.5 rounded-sm animate-pulse">
                                            ● Active
                                          </span>
                                        ) : (
                                          <span className="shrink-0 text-[8px] font-black uppercase text-slate-400 dark:text-slate-500 bg-slate-100 dark:bg-slate-800/60 px-1.5 py-0.5 rounded-sm">
                                            Pending
                                          </span>
                                        )}
                                      </div>

                                      {/* Dates Breakdown */}
                                      <div className="space-y-1 mb-3 text-[10px] text-slate-500 dark:text-slate-400 font-medium">
                                        <div className="flex justify-between">
                                          <span>Started:</span>
                                          <span className="font-mono text-slate-700 dark:text-slate-300">
                                            {card.startAtDate && isValid(card.startAtDate) ? format(card.startAtDate, 'MMM d, yyyy') : '-'}
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span>Ended / Est:</span>
                                          <span className="font-mono text-slate-700 dark:text-slate-300">
                                            {card.historyEntry?.completedAt ? (
                                              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                                {format(new Date(card.historyEntry.completedAt), 'MMM d, yyyy')}
                                              </span>
                                            ) : card.endAtDate && isValid(card.endAtDate) ? (
                                              <span className="text-cyan-600 dark:text-cyan-400 font-bold italic">
                                                Est: {format(card.endAtDate, 'MMM d, yy')}
                                              </span>
                                            ) : (
                                              '-'
                                            )}
                                          </span>
                                        </div>
                                      </div>

                                      {/* Duration / Delay footer */}
                                      <div className="flex items-center justify-between pt-2.5 border-t border-slate-100 dark:border-slate-800/60 text-[10px]">
                                        <div className="flex flex-col">
                                          <span className="text-[8px] uppercase font-bold text-slate-400">Duration</span>
                                          <span className="font-mono font-bold text-slate-700 dark:text-slate-300">
                                            {card.durationWeeks !== null ? `${card.durationWeeks}w` : (card.isPast ? '-' : `${card.hAvg}w est`)}
                                          </span>
                                        </div>

                                        {card.hDelay > 0 ? (
                                          <span className="font-mono font-bold text-rose-500 bg-rose-500/10 px-1.5 py-0.5 rounded text-[8px] shrink-0">
                                            +{card.hDelay}w Delay
                                          </span>
                                        ) : card.hDelay < 0 ? (
                                          <span className="font-mono font-bold text-emerald-500 bg-emerald-500/10 px-1.5 py-0.5 rounded text-[8px] shrink-0">
                                            {card.hDelay}w Early
                                          </span>
                                        ) : (
                                          <span className="text-slate-400 font-mono text-[9px]">-</span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                {/* Dynamic Summary Card */}
                                <div className="flex flex-col md:flex-row md:items-center md:justify-between bg-slate-50 dark:bg-slate-900/50 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 mt-2 gap-4">
                                  <div className="flex items-center gap-3">
                                    <div className={cn("p-2 rounded-lg", p.isCompleted ? "bg-emerald-500/10 text-emerald-500" : "bg-cyan-500/10 text-cyan-500")}>
                                      <CheckCircle2 size={18} />
                                    </div>
                                    <div>
                                      <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                                        {p.isCompleted ? 'Project Completed' : 'Est. Project Completion'}
                                      </h5>
                                      <p className={cn("text-xs font-mono font-bold", p.isCompleted ? "text-emerald-600 dark:text-emerald-400" : "text-cyan-600 dark:text-cyan-400")}>
                                        {p.isCompleted && p.history?.filter(h => h.stage === 'Done').pop()?.completedAt
                                          ? format(new Date(p.history.filter(h => h.stage === 'Done').pop()!.completedAt as string), 'MMM d, yyyy')
                                          : (runningEndDate && isValid(runningEndDate) ? format(runningEndDate, 'MMM d, yyyy') : 'TBD')}
                                      </p>
                                    </div>
                                  </div>
                                  
                                  <div className="flex items-center gap-6 border-t md:border-t-0 pt-3 md:pt-0 border-slate-100 dark:border-slate-800/80">
                                    <div className="grid grid-cols-2 gap-4 md:flex md:items-center md:gap-8">
                                      <div>
                                        <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Total Lifecycle</h5>
                                        <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">{projectTotalWeeks} weeks</p>
                                      </div>
                                      <div>
                                        <h5 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Standard Duration</h5>
                                        <p className="text-xs font-mono font-bold text-slate-800 dark:text-slate-200">
                                          {filteredStandards.reduce((sum, s) => sum + getExpectedDuration(p, s.stageName, matrix), 0)} weeks
                                        </p>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })()}

                          {/* CUSTOMER EMAIL DOMAINS SECTION */}
                          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 text-left">
                              <div className="flex items-center gap-2.5">
                                <div className="p-1.5 bg-cyan-100 dark:bg-cyan-950/40 text-cyan-700 dark:text-cyan-400 rounded-lg">
                                  <Globe size={16} />
                                </div>
                                <div>
                                  <h4 className="text-xs font-bold uppercase tracking-widest text-slate-800 dark:text-slate-200">Customer Email Domains</h4>
                                  <p className="text-[10px] text-slate-500">Define email domains that map users to this tenant. Supports multiple domains separated by commas.</p>
                                </div>
                              </div>
                              <div className="flex-1 max-w-md w-full">
                                <input 
                                  type="text"
                                  placeholder="e.g. customer.com, partner.com, external-dev.com"
                                  value={p.domains || ''}
                                  onChange={e => handleUpdate(p.id, 'domains', e.target.value)}
                                  disabled={!isAuthorizedToEdit(p)}
                                  className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-1.5 outline-none text-slate-900 dark:text-slate-100 text-xs focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition-all"
                                />
                              </div>
                            </div>
                          </div>

                          {/* JIRA ENTERPRISE SYNC HUB */}
                          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4 text-left">
                              <div className="flex items-center gap-2">
                                <div className="w-5 h-5 rounded bg-blue-600 text-white flex items-center justify-center font-bold text-[10px] tracking-tight">J</div>
                                <div>
                                  <h4 className="text-xs font-bold uppercase tracking-widest text-slate-800 dark:text-slate-200">Jira Enterprise Sync</h4>
                                  <p className="text-[10px] text-slate-400">Validate team allocation, phase alignment, and priority levels directly with external Jira tickets.</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <label className="text-[10px] font-bold text-slate-400 uppercase">Jira Ticket Key:</label>
                                <div className="flex items-center gap-1 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-700 px-1.5 py-0.5">
                                  <input 
                                    type="text"
                                    placeholder="e.g. PROJ-101"
                                    value={p.jiraKey || ''}
                                    onChange={e => handleUpdate(p.id, 'jiraKey', e.target.value.toUpperCase().trim())}
                                    className="w-20 bg-transparent text-slate-800 dark:text-slate-100 font-mono text-[11px] font-bold outline-none uppercase"
                                  />
                                </div>
                                {p.jiraKey && (
                                  <button 
                                    type="button" 
                                    onClick={() => handleSyncJiraTicket(p.id, p.jiraKey!)}
                                    disabled={isSyncingJira === p.id}
                                    className="flex items-center gap-1 bg-blue-50 hover:bg-blue-100 text-blue-600 dark:bg-blue-900/20 dark:hover:bg-blue-900/40 dark:text-blue-400 px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider transition-colors disabled:opacity-50 cursor-pointer"
                                  >
                                    {isSyncingJira === p.id ? <Loader2 size={10} className="animate-spin" /> : <RefreshCw size={10} />}
                                    {p.jiraSyncDetails ? 'Sync' : 'Connect'}
                                  </button>
                                )}
                              </div>
                            </div>

                            {p.jiraKey && p.jiraSyncDetails ? (
                              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 mt-3 text-left">
                                {/* Jira Details Card */}
                                <div className="lg:col-span-4 bg-slate-50/50 dark:bg-slate-900/40 rounded-xl border border-slate-200/50 dark:border-slate-800 p-3 flex flex-col justify-between">
                                  <div>
                                    <div className="flex justify-between items-center mb-1">
                                      <a 
                                        href={p.jiraSyncDetails.url || `https://gappify.atlassian.net/browse/${p.jiraKey}`} 
                                        target="_blank" 
                                        rel="noopener noreferrer"
                                        className="text-[9px] font-bold bg-blue-600/10 text-blue-600 hover:bg-blue-600/20 rounded px-1.5 py-0.5 font-mono flex items-center gap-0.5 transition-colors cursor-pointer"
                                        title="Open in Jira"
                                      >
                                        <span>{p.jiraSyncDetails.key}</span>
                                        <Link2 size={8} className="shrink-0" />
                                      </a>
                                      <span className="text-[9px] text-slate-400">Synced {formatDistanceToNowCustom(p.jiraSyncDetails.lastSyncedAt)} ago</span>
                                    </div>
                                    <h5 className="text-[11px] font-bold text-slate-800 dark:text-slate-100 line-clamp-2 mt-1">{p.jiraSyncDetails.summary || 'No Title Available'}</h5>
                                    <div className="text-[9px] text-slate-400 flex items-center gap-1 mt-1">
                                      <span>Instance:</span>
                                      <span className="text-blue-500 hover:underline cursor-pointer">
                                        enterprise.atlassian.net
                                      </span>
                                    </div>
                                  </div>
                                  
                                  {p.jiraSyncDetails.isMocked && (
                                    <div className="mt-3 text-[9px] bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-1 text-slate-500 italic">
                                      ⚡ Running in **Simulated Mode**. Real connection credentials can be appended to your workspace environment.
                                    </div>
                                  )}
                                </div>

                                {/* Sync Comparison Engine */}
                                <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-3">
                                  <h5 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Live Alignment Tracker</h5>
                                  <div className="space-y-2 text-[11px]">
                                    {/* NAME/SUMMARY ALIGNMENT */}
                                    {(() => {
                                      const isAligned = p.jiraSyncDetails?.summary ? p.name.toLowerCase().trim() === p.jiraSyncDetails.summary.toLowerCase().trim() : true;
                                      return (
                                        <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-800 pb-1.5">
                                          <span className="text-slate-500">Project Name</span>
                                          <div className="flex items-center gap-4">
                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded truncate max-w-[150px]">{p.name}</span>
                                            <ArrowRight size={10} className="text-slate-300 shrink-0" />
                                            <span className={cn(
                                              "font-bold px-1.5 py-0.5 rounded truncate max-w-[150px]",
                                              isAligned ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400"
                                            )}>
                                              {p.jiraSyncDetails?.summary || 'Unknown'}
                                            </span>
                                            {!isAligned && p.jiraSyncDetails?.summary && (
                                              <div className="flex gap-1.5">
                                                <button 
                                                  onClick={() => handleUpdate(p.id, 'name', p.jiraSyncDetails!.summary!)}
                                                  className="text-[9px] bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Pull from Jira"
                                                >
                                                  Adopt Name
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* STAGE/STATUS ALIGNMENT */}
                                    {(() => {
                                      const isAligned = compareStage(p.stage, p.jiraSyncDetails?.status || '');
                                      return (
                                        <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-800 pb-1.5">
                                          <span className="text-slate-500">Project Stage</span>
                                          <div className="flex items-center gap-4">
                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">{p.stage}</span>
                                            <ArrowRight size={10} className="text-slate-300" />
                                            <span className={cn(
                                              "font-bold px-1.5 py-0.5 rounded",
                                              isAligned ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400"
                                            )}>
                                              {p.jiraSyncDetails?.status || 'Unknown'} (Jira)
                                            </span>
                                            {!isAligned && p.jiraSyncDetails && (
                                              <div className="flex gap-1.5">
                                                <button 
                                                  onClick={() => handleUpdate(p.id, 'stage', resolveStage(p.jiraSyncDetails?.status || '', p.stage) as any)}
                                                  className="text-[9px] bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Pull from Jira"
                                                >
                                                  Adopt Stage
                                                </button>
                                                <button 
                                                  onClick={() => handlePushToJira(p.id, p.jiraKey!, 'stage', p.stage)}
                                                  className="text-[9px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Push to Jira"
                                                >
                                                  Push Stage
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* PM/ASSIGNEE ALIGNMENT */}
                                    {(() => {
                                      const pmMember = teamMembers.find(t => t.id === p.pmId);
                                      const pmName = pmMember?.name || 'None';
                                      const pmJiraName = pmMember?.jiraName || pmName;
                                      const jiraPm = p.jiraSyncDetails?.projectManager || p.jiraSyncDetails?.assigneeName || '';
                                      const isAligned = jiraPm ? pmJiraName.toLowerCase().trim() === jiraPm.toLowerCase().trim() : true;
                                      const matchedMember = jiraPm ? teamMembers.find(t => 
                                        t.name.toLowerCase().trim() === jiraPm.toLowerCase().trim() ||
                                        (t.jiraName && t.jiraName.toLowerCase().trim() === jiraPm.toLowerCase().trim())
                                      ) : null;
                                      return (
                                        <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-800 pb-1.5">
                                          <span className="text-slate-500">Project Owner (PM)</span>
                                          <div className="flex items-center gap-4">
                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">{pmName}</span>
                                            <ArrowRight size={10} className="text-slate-300" />
                                            <span className={cn(
                                              "font-bold px-1.5 py-0.5 rounded",
                                              isAligned ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400"
                                            )}>
                                              {jiraPm || 'Unassigned'} (Jira PM)
                                            </span>
                                            {!isAligned && (
                                              <div className="flex gap-1.5">
                                                {matchedMember && (
                                                  <button 
                                                    onClick={() => handleUpdate(p.id, 'pmId', matchedMember.id)}
                                                    className="text-[9px] bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                    title="Pull from Jira"
                                                  >
                                                    Adopt PM
                                                  </button>
                                                )}
                                                <button 
                                                  onClick={() => handlePushToJira(p.id, p.jiraKey!, 'projectManager', pmJiraName)}
                                                  className="text-[9px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Push to Jira"
                                                >
                                                  Push PM
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* FA ALIGNMENT */}
                                    {(() => {
                                      const faMember = teamMembers.find(t => t.id === p.faId);
                                      const faName = faMember?.name || 'None';
                                      const faJiraName = faMember?.jiraName || faName;
                                      const jiraFa = p.jiraSyncDetails?.functionalAnalyst || '';
                                      const isAligned = jiraFa ? faJiraName.toLowerCase().trim() === jiraFa.toLowerCase().trim() : true;
                                      const matchedMember = jiraFa ? teamMembers.find(t => 
                                        t.name.toLowerCase().trim() === jiraFa.toLowerCase().trim() ||
                                        (t.jiraName && t.jiraName.toLowerCase().trim() === jiraFa.toLowerCase().trim())
                                      ) : null;
                                      return (
                                        <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-800 pb-1.5">
                                          <span className="text-slate-500">Functional Analyst (FA)</span>
                                          <div className="flex items-center gap-4">
                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">{faName}</span>
                                            <ArrowRight size={10} className="text-slate-300" />
                                            <span className={cn(
                                              "font-bold px-1.5 py-0.5 rounded",
                                              isAligned ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400"
                                            )}>
                                              {jiraFa || 'Unassigned'} (Jira FA)
                                            </span>
                                            {!isAligned && (
                                              <div className="flex gap-1.5">
                                                {matchedMember && (
                                                  <button 
                                                    onClick={() => handleUpdate(p.id, 'faId', matchedMember.id)}
                                                    className="text-[9px] bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                    title="Pull from Jira"
                                                  >
                                                    Adopt FA
                                                  </button>
                                                )}
                                                <button 
                                                  onClick={() => handlePushToJira(p.id, p.jiraKey!, 'functionalAnalyst', faJiraName)}
                                                  className="text-[9px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Push to Jira"
                                                >
                                                  Push FA
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* RISK ALIGNMENT */}
                                    {(() => {
                                      const localRisk = p.riskLevel || 'Low';
                                      const jiraRiskSource = p.jiraSyncDetails?.risk ? p.jiraSyncDetails.risk : (p.jiraSyncDetails?.priority || 'Medium');
                                      
                                      const mappedJiraRisk = (priority: string): 'Low' | 'Medium' | 'High' => {
                                        const pLower = (priority || '').toLowerCase().trim();
                                        if (pLower.includes('low') || pLower.includes('lowest') || pLower.includes('p1')) {
                                          return 'Low';
                                        }
                                        if (pLower.includes('high') || pLower.includes('highest') || pLower.includes('p3') || pLower.includes('critical')) {
                                          return 'High';
                                        }
                                        return 'Medium';
                                      };

                                      const expectedRisk = mappedJiraRisk(jiraRiskSource);
                                      const isAligned = localRisk === expectedRisk;
                                      
                                      return (
                                        <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-800 pb-1.5">
                                          <span className="text-slate-500">Risk Level</span>
                                          <div className="flex items-center gap-4">
                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">{localRisk}</span>
                                            <ArrowRight size={10} className="text-slate-300" />
                                            <span className={cn(
                                              "font-bold px-1.5 py-0.5 rounded",
                                              isAligned ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400"
                                            )}>
                                              {expectedRisk} (Jira)
                                            </span>
                                            {!isAligned && (
                                              <div className="flex gap-1.5">
                                                <button 
                                                  onClick={() => handleUpdate(p.id, 'riskLevel', expectedRisk as any)}
                                                  className="text-[9px] bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Pull from Jira"
                                                >
                                                  Adopt Risk
                                                </button>
                                                <button 
                                                  onClick={() => handlePushToJira(p.id, p.jiraKey!, 'riskLevel', localRisk)}
                                                  className="text-[9px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Push to Jira"
                                                >
                                                  Push Risk
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* SIZE / MARKET SEGMENT */}
                                    {(() => {
                                      const localSize = p.clientSize;
                                      const jiraSegment = p.jiraSyncDetails?.marketSegment || 'Mid-Market';
                                      const mappedSegment = jiraSegment.toLowerCase().includes('enterprise') ? 'Enterprise' : 'Mid-Market';
                                      const isAligned = localSize === mappedSegment;
                                      
                                      return (
                                        <div className="flex items-center justify-between border-b border-slate-50 dark:border-slate-800 pb-1.5 pt-1.5">
                                          <span className="text-slate-500">Client Size</span>
                                          <div className="flex items-center gap-4">
                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">{localSize}</span>
                                            <ArrowRight size={10} className="text-slate-300" />
                                            <span className={cn(
                                              "font-bold px-1.5 py-0.5 rounded",
                                              isAligned ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400"
                                            )}>
                                              {mappedSegment} (Jira)
                                            </span>
                                            {!isAligned && (
                                              <div className="flex gap-1.5">
                                                <button 
                                                  onClick={() => handleUpdate(p.id, 'clientSize', mappedSegment as any)}
                                                  className="text-[9px] bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Pull from Jira"
                                                >
                                                  Adopt Size
                                                </button>
                                                <button 
                                                  onClick={() => handlePushToJira(p.id, p.jiraKey!, 'marketSegment', localSize)}
                                                  className="text-[9px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Push to Jira"
                                                >
                                                  Push Size
                                                </button>
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}

                                    {/* START DATE ALIGNMENT */}
                                    {(() => {
                                      const localStart = p.projectStartDate;
                                      const jiraCreated = p.jiraSyncDetails?.created ? p.jiraSyncDetails.created.substring(0, 10) : '';
                                      const isAligned = !jiraCreated || localStart === jiraCreated;
                                      
                                      return (
                                        <div className="flex items-center justify-between pb-1 pt-1.5">
                                          <span className="text-slate-500">Project Start Date</span>
                                          <div className="flex items-center gap-4">
                                            <span className="font-bold text-slate-800 dark:text-slate-200 px-1.5 py-0.5 bg-slate-100 dark:bg-slate-800 rounded">{localStart || 'None'}</span>
                                            <ArrowRight size={10} className="text-slate-300" />
                                            <span className={cn(
                                              "font-bold px-1.5 py-0.5 rounded",
                                              isAligned ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/20 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950/20 dark:text-rose-400"
                                            )}>
                                              {jiraCreated || 'No Date'} (Jira)
                                            </span>
                                            {!isAligned && jiraCreated && (
                                              <div className="flex gap-1.5">
                                                <button 
                                                  onClick={() => handleUpdate(p.id, 'projectStartDate', jiraCreated)}
                                                  className="text-[9px] bg-cyan-600 hover:bg-cyan-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                  title="Pull from Jira"
                                                >
                                                  Adopt Date
                                                </button>
                                                {localStart && (
                                                  <button 
                                                    onClick={() => handlePushToJira(p.id, p.jiraKey!, 'created', localStart)}
                                                    className="text-[9px] bg-blue-600 hover:bg-blue-700 text-white font-bold px-1.5 py-0.5 rounded transition-transform active:scale-95 shadow-sm cursor-pointer whitespace-nowrap"
                                                    title="Push to Jira"
                                                  >
                                                    Push Date
                                                  </button>
                                                )}
                                              </div>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </div>
                                </div>
                              </div>
                            ) : p.jiraKey ? (
                              <div className="mt-2 text-[10px] text-slate-400 italic bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-2 rounded flex items-center justify-between text-left">
                                <span>Click <strong>Connect</strong> above to sync live metadata from Atlassian for JIRA reference.</span>
                              </div>
                            ) : (
                              <div className="mt-2 text-[10px] text-slate-400 italic bg-amber-500/5 border border-amber-500/10 p-2 rounded text-left">
                                No active Jira issue is linked to this project. Enter a Jira ticket key (e.g. <strong>PROJ-101</strong>) above to connect and monitor alignment.
                              </div>
                            )}
                          </div>

                          <div className="mt-8">
                            <div className="flex items-center gap-2 mb-3 text-slate-600 dark:text-slate-400">
                              <Users size={16} />
                              <h4 className="text-xs font-bold uppercase tracking-widest">Assignment Audit Trail</h4>
                            </div>
                            <div className="max-h-48 overflow-y-auto space-y-2 pr-2 mb-6">
                              {history.filter(h => h.projectId === p.id).length === 0 ? (
                                <p className="text-[10px] text-slate-400 italic">No assignment changes recorded yet.</p>
                              ) : (
                                history.filter(h => h.projectId === p.id).map(change => {
                                  let oldLabel = change.oldValue;
                                  let newLabel = change.newValue;

                                  if (change.field === 'pmId' || change.field === 'faId') {
                                    oldLabel = teamMembers.find(t => t.id === change.oldValue)?.name || change.oldValue;
                                    newLabel = teamMembers.find(t => t.id === change.newValue)?.name || change.newValue;
                                  }

                                  return (
                                    <div key={change.id} className="text-[10px] bg-slate-50 dark:bg-slate-800/40 p-2 rounded flex justify-between items-center border border-slate-100 dark:border-slate-800">
                                      <div className="flex flex-col">
                                        <div className="flex items-center gap-1.5 mb-1">
                                          <span className="font-bold text-slate-500 uppercase px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded-sm">
                                            {change.field.replace('Id', '').toUpperCase()}
                                          </span>
                                          <span className="text-slate-400">Change</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <span className="text-slate-500 dark:text-slate-400 line-through decoration-slate-300 dark:decoration-slate-700">{oldLabel}</span>
                                          <ChevronRight size={10} className="text-cyan-500" />
                                          <span className="text-slate-900 dark:text-white font-bold">{newLabel}</span>
                                        </div>
                                      </div>
                                      <div className="text-right">
                                        <div className="text-slate-400">{format(new Date(change.updatedAt), 'MMM d, h:mm a')}</div>
                                        <div className="text-slate-500 font-medium">by {change.updatedBy}</div>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>

                            <div className="flex items-center gap-2 mb-3 text-slate-600 dark:text-slate-400">
                              <AlertCircle size={16} />
                              <h4 className="text-xs font-bold uppercase tracking-widest">Project Info Log</h4>
                            </div>
                            <div className="max-h-48 overflow-y-auto space-y-2 pr-2">
                              {!(p.logs && p.logs.length > 0) ? (
                                <p className="text-[10px] text-slate-400 italic">No project info changes logged yet.</p>
                              ) : (
                                [...p.logs].reverse().map((logItem, idx) => (
                                  <div key={idx} className="text-[10px] bg-slate-50 dark:bg-slate-800/40 p-2 rounded flex flex-col gap-1 border border-slate-100 dark:border-slate-800">
                                    <div className="flex justify-between items-start">
                                      <div className="flex items-center gap-1.5">
                                        <span className={cn(
                                          "font-bold text-slate-500 uppercase px-1.5 py-0.5 bg-slate-200 dark:bg-slate-700 rounded-sm",
                                          logItem.type === 'RiskLevel' && "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400"
                                        )}>
                                          {logItem.type === 'RiskLevel' ? 'Risk Level' : 'Current Situation'}
                                        </span>
                                      </div>
                                      <div className="text-right">
                                        <div className="text-slate-400">{format(new Date(logItem.updatedAt), 'MMM d, h:mm a')}</div>
                                      </div>
                                    </div>
                                    <div className="flex items-start flex-col gap-1">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-slate-500 dark:text-slate-400 line-through decoration-slate-300 dark:decoration-slate-700">{logItem.oldValue || 'None'}</span>
                                        <ChevronRight size={10} className="text-cyan-500" />
                                        <span className="text-slate-900 dark:text-white font-bold">{logItem.newValue || 'None'}</span>
                                      </div>
                                      {logItem.reason && (
                                        <div className="text-slate-600 dark:text-slate-300 italic mt-1 pb-1 border-t border-slate-200 dark:border-slate-700 w-full pt-1">
                                          "{logItem.reason}"
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      <AnimatePresence>
        {showJiraHub && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 30 }}
              className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-4xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[85vh]"
            >
              <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/40 shrink-0">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-sm pb-px">J</div>
                  <div className="text-left">
                    <h3 className="font-bold text-slate-800 dark:text-slate-200 text-sm">Jira Enterprise Portfolio Alignment</h3>
                    <p className="text-[10px] text-slate-400">Review status discrepancies, verify assignees, and pull batch updates from external Jira tickets.</p>
                  </div>
                </div>
                <button onClick={() => setShowJiraHub(false)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 font-bold p-1 bg-slate-200/50 dark:bg-slate-800 rounded-full h-6 w-6 flex items-center justify-center text-xs transition-colors hover:scale-105 active:scale-95 cursor-pointer">✕</button>
              </div>

              <div className="p-6 space-y-6 overflow-y-auto flex-1">
                {/* Stats Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="bg-slate-50 dark:bg-slate-800/20 p-4 rounded-2xl border border-slate-200/40 dark:border-slate-800 flex flex-col justify-between text-left">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Active Projects</span>
                    <span className="text-2xl font-black text-slate-800 dark:text-slate-200 font-mono mt-1">
                      {localProjects.length}
                    </span>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/20 p-4 rounded-2xl border border-slate-200/40 dark:border-slate-800 flex flex-col justify-between text-left">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Connected Jira Tickets</span>
                    <span className="text-2xl font-black text-blue-600 dark:text-blue-400 font-mono mt-1">
                      {localProjects.filter(p => !!p.jiraKey).length}
                    </span>
                  </div>
                  <div className="bg-slate-50 dark:bg-slate-800/20 p-4 rounded-2xl border border-slate-200/40 dark:border-slate-800 flex flex-col justify-between text-left">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Active Alignment Discrepancies</span>
                    <span className={cn(
                      "text-2xl font-black font-mono mt-1",
                      discrepancies.length > 0 ? "text-rose-600 dark:text-rose-400 animate-pulse" : "text-emerald-600 dark:text-emerald-400"
                    )}>
                      {discrepancies.length}
                    </span>
                  </div>
                </div>

                {/* Batch Sync action Bar */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 bg-blue-50/50 dark:bg-blue-950/10 border border-blue-100 dark:border-blue-900 rounded-2xl text-left">
                  <div>
                    <h4 className="text-xs font-bold text-blue-800 dark:text-blue-400">Jira Integration Workspace</h4>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 max-w-xl">Synchronize all linked project keys sequentially. Local edits retain higher priority - nothing is overwritten without user confirmation.</p>
                  </div>
                  <button
                    onClick={handleBulkSyncAll}
                    disabled={isBulkSyncing || localProjects.filter(p => !!p.jiraKey).length === 0}
                    className="shrink-0 flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-xl shadow-sm transition-all active:scale-95 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isBulkSyncing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
                    {isBulkSyncing ? 'Batch Syncing...' : 'Sync All Jira Tickets'}
                  </button>
                </div>

                {/* Discrepancies Comparison Engine */}
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-widest text-slate-500 dark:text-slate-400 mb-3 text-left">Live Alignment Ledger</h4>
                  
                  {discrepancies.length === 0 ? (
                    <div className="bg-emerald-500/5 border border-emerald-500/10 rounded-2xl p-6 text-center">
                      <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600 dark:text-emerald-400 mx-auto mb-3">✓</div>
                      <h5 className="font-bold text-slate-800 dark:text-slate-200 text-sm font-sans">Perfect Portfolio Alignment</h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">No stage, priority or project manager mismatches found between local records and the connected Jira tickets.</p>
                    </div>
                  ) : (
                    <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-inner max-h-[350px] overflow-y-auto">
                      <table className="w-full text-left text-xs text-slate-600 dark:text-slate-300">
                        <thead className="bg-slate-50 dark:bg-slate-800/40 text-[10px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-200 dark:border-slate-800">
                          <tr>
                            <th className="p-3">Project / Ticket</th>
                            <th className="p-3">Field</th>
                            <th className="p-3">Local App Value</th>
                            <th className="p-3">Jira Core Value</th>
                            <th className="p-3 text-right">Alignment Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-transparent">
                          {discrepancies.map(disp => (
                            <tr key={disp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors">
                              <td className="p-3">
                                <div className="font-bold text-slate-800 dark:text-slate-200">{disp.project.name}</div>
                                <div className="text-[10px] font-mono text-blue-600 dark:text-blue-400 font-bold">{disp.project.jiraKey}</div>
                              </td>
                              <td className="p-3 font-semibold text-slate-500 dark:text-slate-400 text-left">
                                {disp.field}
                              </td>
                              <td className="p-3 text-left">
                                <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-300 rounded font-semibold text-[11px] border border-slate-200/50 dark:border-slate-700">
                                  {disp.local}
                                </span>
                              </td>
                              <td className="p-3 text-left">
                                <span className="px-2 py-0.5 bg-blue-50/50 text-blue-600 border border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-900 rounded font-bold text-[11px]">
                                  {disp.jira}
                                </span>
                              </td>
                              <td className="p-3 text-right">
                                <div className="flex gap-2 justify-end">
                                  <button
                                    onClick={() => disp.pushAction()}
                                    disabled={isSyncingJira === disp.project.id}
                                    className="bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[10px] px-2.5 py-1 rounded-lg transition-transform active:scale-95 shadow-sm cursor-pointer disabled:opacity-50"
                                  >
                                    Push to Jira
                                  </button>
                                  <button
                                    onClick={() => disp.pullAction()}
                                    className="bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-[10px] px-2.5 py-1 rounded-lg transition-transform active:scale-95 shadow-sm cursor-pointer"
                                  >
                                    Pull Jira Value
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setShowJiraHub(false)}
                  className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs px-4 py-2 rounded-xl transition-colors cursor-pointer border border-slate-200 dark:border-slate-700"
                >
                  Close Hub
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {riskModalProject && pendingRiskLevel && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/40">
                <h3 className="font-bold text-slate-800 dark:text-slate-200">Change Risk Level</h3>
                <button onClick={cancelRiskChange} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">✕</button>
              </div>
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Project</label>
                  <div className="text-sm font-medium">{riskModalProject.name}</div>
                </div>
                <div className="flex gap-4">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">From</label>
                    <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 rounded font-bold text-sm">
                      {riskModalProject.riskLevel || 'Low'}
                    </div>
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">To</label>
                    <div className={cn(
                      "px-3 py-1.5 rounded font-bold text-sm",
                      pendingRiskLevel === 'Low' && "bg-emerald-100 text-emerald-700",
                      pendingRiskLevel === 'Medium' && "bg-amber-100 text-amber-700",
                      pendingRiskLevel === 'High' && "bg-rose-100 text-rose-700",
                      pendingRiskLevel === 'N/A' && "bg-slate-100 text-slate-600"
                    )}>
                      {pendingRiskLevel}
                    </div>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Reason for Change</label>
                  <textarea
                    autoFocus
                    value={riskChangeReason}
                    onChange={e => setRiskChangeReason(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg p-3 text-sm focus:border-cyan-500 outline-none"
                    rows={3}
                    placeholder="Briefly explain why the risk level is changing..."
                  />
                </div>
              </div>
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 bg-slate-50 dark:bg-slate-800/40">
                <button
                  onClick={cancelRiskChange}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={commitRiskChange}
                  disabled={!riskChangeReason.trim()}
                  className="px-4 py-2 text-sm font-bold bg-cyan-600 hover:bg-cyan-700 text-white rounded-lg transition-colors shadow-sm shadow-cyan-600/20 disabled:opacity-50"
                >
                  Confirm Change
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {notificationReview && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-lg border border-slate-200 dark:border-slate-800 overflow-hidden"
            >
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/40">
                <div className="flex items-center gap-2">
                  <div className={cn(
                    "w-8 h-8 rounded-full flex items-center justify-center",
                    notificationReview.type === 'Victory' ? "bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400" : "bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400"
                  )}>
                    {notificationReview.type === 'Victory' ? <Award size={16} /> : <AlertTriangle size={16} />}
                  </div>
                  <h3 className="font-bold text-slate-800 dark:text-slate-200">
                    {notificationReview.type === 'Victory' ? 'Post Victory Message' : 'Post Churn Message'}
                  </h3>
                </div>
                <button onClick={() => setNotificationReview(null)} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300">
                  <X size={18} />
                </button>
              </div>
              <div className="p-5">
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-4">
                  Review the message before posting to the {notificationReview.type} group chat:
                </p>
                <textarea
                  value={notificationReview.text}
                  onChange={e => setNotificationReview(prev => prev ? { ...prev, text: e.target.value } : null)}
                  className="w-full h-48 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-4 text-sm focus:border-cyan-500 outline-none resize-none font-mono text-xs"
                />
              </div>
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-3 bg-slate-50 dark:bg-slate-800/40">
                <button
                  onClick={() => setNotificationReview(null)}
                  className="px-4 py-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
                >
                  Skip
                </button>
                <button
                  onClick={sendNotification}
                  disabled={!notificationReview.text.trim()}
                  className={cn(
                    "px-6 py-2 text-sm font-bold text-white rounded-lg transition-colors shadow-sm disabled:opacity-50 flex items-center gap-2",
                    notificationReview.type === 'Victory' ? "bg-amber-500 hover:bg-amber-600 shadow-amber-500/20" : "bg-rose-600 hover:bg-rose-700 shadow-rose-600/20"
                  )}
                >
                  <Send size={16} /> Post Message
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {showGChatModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/40 backdrop-blur-sm">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-200 dark:border-slate-800"
            >
              <div className="p-4 border-b border-slate-100 dark:border-slate-800 bg-emerald-50 dark:bg-emerald-900/10 flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center text-emerald-600">
                  <MessageSquare size={16} />
                </div>
                <div>
                  <h3 className="font-bold text-slate-800 dark:text-white">Google Chat Summary</h3>
                  <p className="text-[10px] text-slate-500 font-medium">Send daily stale project alerts</p>
                </div>
              </div>
              
              <div className="p-6 space-y-4">
                {gChatStatus === 'success' && (
                  <div className="bg-emerald-50 dark:bg-emerald-900/10 border border-emerald-200 dark:border-emerald-800 text-emerald-600 text-xs p-3 rounded-lg flex items-center gap-2 font-medium">
                    <CheckCircle2 size={16} /> Successfully sent to Google Chat!
                  </div>
                )}
                {gChatStatus === 'error' && (
                  <div className="bg-rose-50 dark:bg-rose-900/10 border border-rose-200 dark:border-rose-800 text-rose-600 text-xs p-3 rounded-lg flex items-center gap-2 font-medium">
                    <AlertCircle size={16} /> Failed to send. Please check your System Settings webhook configuration.
                  </div>
                )}

                <div className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-100 dark:border-slate-800">
                  <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Message Preview</h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    A summary of all projects inside the "Stale" risk category (no updates in &gt;7 days) will be compiled and sent to your team immediately.
                  </p>
                </div>
              </div>

              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex justify-end gap-2 bg-slate-50 dark:bg-slate-900/50">
                <button 
                  onClick={() => setShowGChatModal(false)} 
                  className="px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={sendGChat} 
                  disabled={!(userSettings.massiveNudgeWebhookUrl?.trim() || userSettings.gChatWebhookUrl?.trim()) || isSendingGChat}
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {isSendingGChat ? (
                    <><Loader2 size={14} className="animate-spin" /> Sending...</>
                  ) : (
                    <><MessageSquare size={14} /> Send Now</>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
