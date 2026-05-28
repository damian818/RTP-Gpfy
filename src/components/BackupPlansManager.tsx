import React, { useState, useEffect, useMemo } from 'react';
import { Project, TeamMember, BackupPlan, BackupCoverage, UserSettings, CoverageComment } from '../types';
import { Plus, Trash2, Calendar, ShieldAlert, CheckCircle2, Loader2, Send, Edit, MessageSquare, Save, Sparkles, List, Layout, Copy, Download, Info } from 'lucide-react';
import { differenceInDays, format, isWithinInterval, parseISO, eachDayOfInterval, addMonths, subMonths, startOfMonth, endOfMonth, isSameMonth } from 'date-fns';
import { v4 as uuidv4 } from 'uuid';
import { motion } from 'motion/react';
import { api } from '../services/api';
import { suggestBackupAssignees } from '../services/geminiService';

interface CoverageCommentsSectionProps {
  comments?: CoverageComment[];
  currentUser: TeamMember;
  onCommentsChange: (comments: CoverageComment[]) => void;
  outOfOfficeMember?: TeamMember;
  author?: TeamMember;
  returnComments?: string;
  planStartDate?: string;
}

export function CoverageCommentsSection({ 
  comments = [], 
  currentUser, 
  onCommentsChange,
  outOfOfficeMember,
  author,
  returnComments,
  planStartDate
}: CoverageCommentsSectionProps) {
  const [newCommentText, setNewCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');

  const commentsToUse = useMemo(() => {
    if (comments.length === 0 && returnComments) {
      return [{
        id: 'legacy-comment',
        text: returnComments,
        authorId: outOfOfficeMember?.id || author?.id || 'system',
        authorEmail: outOfOfficeMember?.email || '',
        authorName: outOfOfficeMember?.name || author?.name || 'Previous Author',
        createdAt: planStartDate ? `${planStartDate}T12:00:00Z` : new Date().toISOString()
      }];
    }
    return comments;
  }, [comments, returnComments, outOfOfficeMember, author, planStartDate]);

  const handleAddComment = () => {
    if (!newCommentText.trim()) return;
    const newComment: CoverageComment = {
      id: uuidv4(),
      text: newCommentText,
      authorId: currentUser.id,
      authorEmail: currentUser.email || '',
      authorName: currentUser.name,
      createdAt: new Date().toISOString()
    };
    onCommentsChange([...commentsToUse, newComment]);
    setNewCommentText('');
  };

  const handleUpdateComment = (id: string) => {
    if (!editingCommentText.trim()) return;
    const updated = commentsToUse.map(c => c.id === id ? { ...c, text: editingCommentText } : c);
    onCommentsChange(updated);
    setEditingCommentId(null);
    setEditingCommentText('');
  };

  const handleDeleteComment = (id: string) => {
    if (!confirm('Are you sure you want to delete this comment?')) return;
    const filtered = commentsToUse.filter(c => c.id !== id);
    onCommentsChange(filtered);
  };

  return (
    <div className="mt-4 pt-3 border-t border-slate-150 dark:border-slate-800 space-y-3">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        <MessageSquare size={12} className="text-cyan-500" />
        <span>Discussion & Coverage Updates ({commentsToUse.length})</span>
      </div>

      {commentsToUse.length > 0 && (
        <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
          {commentsToUse.map((comment) => {
            const isEditing = editingCommentId === comment.id;
            const isMyComment = comment.authorId === currentUser.id || comment.authorEmail === currentUser.email;

            return (
              <div 
                key={comment.id} 
                className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800/80 rounded-lg p-2.5 shadow-sm space-y-1.5"
              >
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2">
                    <div className="w-5 h-5 bg-gradient-to-tr from-cyan-500 to-blue-500 rounded-full flex items-center justify-center text-[9px] font-bold text-white uppercase shadow-sm">
                      {comment.authorName ? comment.authorName.split(' ').map((n: string) => n[0]).join('') : '?'}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-slate-850 dark:text-slate-200">
                        {comment.authorName}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-2">
                        {comment.createdAt ? format(parseISO(comment.createdAt), 'MMM d, h:mm a') : '-'}
                      </span>
                    </div>
                  </div>
                  {isMyComment && !isEditing && (
                    <div className="flex gap-1.5 text-[10px] text-slate-400">
                      <button
                        onClick={() => {
                          setEditingCommentId(comment.id);
                          setEditingCommentText(comment.text);
                        }}
                        className="hover:text-cyan-500 transition-colors font-bold"
                      >
                        Edit
                      </button>
                      <span>•</span>
                      <button
                        onClick={() => handleDeleteComment(comment.id)}
                        className="hover:text-red-500 transition-colors font-bold"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>

                {isEditing ? (
                  <div className="space-y-2 mt-1">
                    <textarea
                      value={editingCommentText}
                      onChange={(e) => setEditingCommentText(e.target.value)}
                      rows={3}
                      className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-850 rounded px-2.5 py-1.5 outline-none focus:border-cyan-500 transition-colors resize-none"
                    />
                    <div className="flex gap-1.5 justify-end">
                      <button
                        onClick={() => {
                          setEditingCommentId(null);
                          setEditingCommentText('');
                        }}
                        className="px-2.5 py-1 text-[10px] font-bold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={() => handleUpdateComment(comment.id)}
                        className="px-2.5 py-1 text-[10px] font-bold bg-cyan-600 hover:bg-cyan-750 text-white rounded shadow-sm flex items-center gap-1"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap pl-7 leading-relaxed font-semibold">
                    {comment.text}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-150 dark:border-slate-800 rounded-lg p-2.5 space-y-2">
        <textarea
          value={newCommentText}
          onChange={(e) => setNewCommentText(e.target.value)}
          rows={2}
          className="w-full text-xs font-semibold bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg px-2.5 py-2 outline-none focus:border-cyan-500 transition-colors placeholder:font-normal placeholder:italic placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none"
          placeholder="Add an update or multiline comment..."
        />
        <div className="flex justify-between items-center">
          <span className="text-[9px] text-slate-400 italic">Supports multiline formatting</span>
          <button
            onClick={handleAddComment}
            disabled={!newCommentText.trim()}
            className="px-3 py-1 bg-cyan-600 hover:bg-cyan-700 disabled:bg-slate-100 dark:disabled:bg-slate-800/80 disabled:text-slate-400 text-white rounded font-bold text-[11px] shadow-sm flex items-center gap-1 transition-colors"
          >
            Save Comment
          </button>
        </div>
      </div>
    </div>
  );
}

interface BackupPlansManagerProps {
  projects: Project[];
  teamMembers: TeamMember[];
  currentUserEmail: string;
  currentUserName?: string;
  userSettings: UserSettings;
  backupPlans: BackupPlan[];
  onUpdatePlans: (plans: BackupPlan[]) => void;
}

export function BackupPlansManager({ projects, teamMembers, currentUserEmail, currentUserName, userSettings, backupPlans, onUpdatePlans }: BackupPlansManagerProps) {
  const [plans, setPlans] = useState<BackupPlan[]>(backupPlans);
  const [viewMode, setViewMode] = useState<'list' | 'timeline'>('timeline');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showNewPlanModal, setShowNewPlanModal] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);

  // New Plan State
  const [newPlanStartDate, setNewPlanStartDate] = useState('');
  const [newPlanEndDate, setNewPlanEndDate] = useState('');
  const [newPlanCoverages, setNewPlanCoverages] = useState<BackupCoverage[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [outOfOfficeId, setOutOfOfficeId] = useState<string>('');
  
  // Notification Modal State
  const [showNotificationModal, setShowNotificationModal] = useState(false);
  const [notificationMessage, setNotificationMessage] = useState('');
  const [isSendingNotification, setIsSendingNotification] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);

  const [filterShowMyOnly, setFilterShowMyOnly] = useState<boolean>(false);
  const [overrideMemberId, setOverrideMemberId] = useState<string>('');

  const detectedUser = useMemo(() => {
    if (!currentUserEmail) return null;
    const emailToMatch = currentUserEmail.trim().toLowerCase();
    const found = teamMembers.find(t => t.email && t.email.trim().toLowerCase() === emailToMatch);
    if (found) return found;

    // Use currentUserName if supplied, otherwise capitalize local part of email
    let displayName = currentUserName || '';
    if (!displayName && currentUserEmail) {
      const localPart = currentUserEmail.split('@')[0];
      displayName = localPart
        .split(/[._+-]/)
        .map(part => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
    }
    if (!displayName) {
      displayName = 'Unlinked Resource';
    }

    // Return a temporary TeamMember object so that comments and user selections work properly
    return {
      id: 'temp-' + currentUserEmail.trim().toLowerCase(),
      name: displayName,
      email: currentUserEmail.trim(),
      roles: []
    } as TeamMember;
  }, [teamMembers, currentUserEmail, currentUserName]);

  const currentUser = useMemo(() => {
    if (overrideMemberId) {
      return teamMembers.find(t => t.id === overrideMemberId) || detectedUser || teamMembers[0];
    }
    return detectedUser || teamMembers[0];
  }, [teamMembers, overrideMemberId, detectedUser]);

  const filteredPlans = useMemo(() => {
    if (!filterShowMyOnly) return plans;

    return plans
      .map(p => {
        // Filter coverages where the currentUser is the regular PM, regular FA, backup PM, or backup FA
        const myCoverages = p.coverages.filter(cov => {
          const proj = projects.find(x => x.id === cov.projectId);
          const isRegularPm = proj?.pmId === currentUser?.id;
          const isRegularFa = proj?.faId === currentUser?.id;
          const isBackupPm = cov.backupPmId === currentUser?.id;
          const isBackupFa = cov.backupFaId === currentUser?.id;
          return isRegularPm || isRegularFa || isBackupPm || isBackupFa;
        });

        if (myCoverages.length > 0) {
          return {
            ...p,
            coverages: myCoverages
          };
        }
        return null;
      })
      .filter((p): p is BackupPlan => p !== null);
  }, [plans, filterShowMyOnly, currentUser, projects]);

  useEffect(() => {
    setPlans(backupPlans);
  }, [backupPlans]);

  const handleSuggestBackups = async () => {
    if (newPlanCoverages.length === 0) return;
    setIsSuggesting(true);
    
    try {
      const projectsToCover = projects.filter(p => newPlanCoverages.find(c => c.projectId === p.id));
      const suggestions = await suggestBackupAssignees(projectsToCover, projects, teamMembers, outOfOfficeId);
      
      if (suggestions && suggestions.length > 0) {
        setNewPlanCoverages(prev => prev.map(cov => {
          const suggestion = suggestions.find(s => s.projectId === cov.projectId);
          if (suggestion) {
            return {
              ...cov,
              backupPmId: suggestion.suggestedPmId || cov.backupPmId,
              backupFaId: suggestion.suggestedFaId || cov.backupFaId,
              actionRequired: suggestion.reason ? `[AI Idea] ${suggestion.reason}` : cov.actionRequired
            };
          }
          return cov;
        }));
      }
    } catch (err) {
      console.error("Failed to suggest backups:", err);
    } finally {
      setIsSuggesting(false);
    }
  };

  const savePlans = async (newPlans: BackupPlan[]) => {
    setIsSaving(true);
    await api.saveBackupPlans(newPlans);
    setPlans(newPlans);
    onUpdatePlans(newPlans);
    setIsSaving(false);
  };

  const handleSelectOOO = (memberId: string) => {
    setOutOfOfficeId(memberId);
    if (!memberId) return;

    const memberProjects = projects.filter(p => 
      (p.pmId === memberId || p.faId === memberId) && 
      p.stage !== 'Done' && p.stage !== 'Churned' && 
      p.stage !== 'On Hold' &&
      p.isCompleted !== true && 
      p.isChurned !== true
    );

    setNewPlanCoverages(prev => {
      const existingIds = new Set(prev.map(c => c.projectId));
      const newCoverages = memberProjects
        .filter(p => !existingIds.has(p.id))
        .map(p => ({
          id: uuidv4(),
          projectId: p.id,
          actionRequired: ''
        }));
      return [...prev, ...newCoverages];
    });
  };

  const handleAddCoverage = () => {
    if (!selectedProjectId) return;
    const proj = projects.find(p => p.id === selectedProjectId);
    if (!proj) return;
    
    // Prevent duplicates
    if (newPlanCoverages.find(c => c.projectId === selectedProjectId)) return;

    setNewPlanCoverages([...newPlanCoverages, {
      id: uuidv4(),
      projectId: selectedProjectId,
      actionRequired: ''
    }]);
    setSelectedProjectId('');
  };

  const updateCoverage = (id: string, field: keyof BackupCoverage, value: string) => {
    setNewPlanCoverages(newPlanCoverages.map(c => c.id === id ? { ...c, [field]: value } : c));
  };

  const removeCoverage = (id: string) => {
    setNewPlanCoverages(newPlanCoverages.map(c => c.id === id ? { ...c, isDeleted: true } : c).filter((c: any) => !c.isDeleted));
  };

  const handleEditPlan = (plan: BackupPlan) => {
     setEditingPlanId(plan.id);
     setNewPlanStartDate(plan.startDate);
     setNewPlanEndDate(plan.endDate);
     setNewPlanCoverages(plan.coverages);
     setOutOfOfficeId(plan.outOfOfficeMemberId || '');
     setShowNewPlanModal(true);
  };

  const handleDuplicatePlan = (plan: BackupPlan) => {
     setEditingPlanId(null);
     setNewPlanStartDate('');
     setNewPlanEndDate('');
     setNewPlanCoverages(plan.coverages.map(c => ({
       ...c,
       id: uuidv4()
     })));
     setOutOfOfficeId(plan.outOfOfficeMemberId || '');
     setShowNewPlanModal(true);
  };

  const generateMessagePreview = (plan: BackupPlan) => {
    const outOfOfficeMember = teamMembers.find(t => t.id === plan.outOfOfficeMemberId);
    const oooTag = outOfOfficeMember?.gChatUserId ? `<users/${outOfOfficeMember.gChatUserId}>` : (outOfOfficeMember?.name || currentUser?.name || 'A team member');

    let messageLines = `⛱️ *Backup Coverage Plan for ${oooTag}*\n`;
    messageLines += `📅 *Dates:* ${plan.startDate} to ${plan.endDate}\n\n`;
    messageLines += `*Covered Projects:*\n`;
    
    for (const cov of plan.coverages) {
      const p = projects.find(x => x.id === cov.projectId);
      const pm = teamMembers.find(x => x.id === cov.backupPmId);
      const fa = teamMembers.find(x => x.id === cov.backupFaId);
      
      const pmTag = pm?.gChatUserId ? `<users/${pm.gChatUserId}>` : (pm?.name);
      const faTag = fa?.gChatUserId ? `<users/${fa.gChatUserId}>` : (fa?.name);

      messageLines += `• *${p?.name || 'Unknown Project'}*\n`;
      if (pmTag) messageLines += `   - *PM:* ${pmTag}\n`;
      if (faTag) messageLines += `   - *FA:* ${faTag}\n`;
      if (cov.actionRequired) messageLines += `   - *Notes:* ${cov.actionRequired}\n`;
      
      const activeComments = cov.comments || [];
      if (activeComments.length > 0) {
        messageLines += `   - *Updates:*\n`;
        activeComments.forEach(comm => {
          messageLines += `     • ${comm.authorName} (${format(parseISO(comm.createdAt), 'M/d')}): ${comm.text}\n`;
        });
      } else if (cov.returnComments) {
        messageLines += `   - *Updates:* ${cov.returnComments}\n`;
      }
    }
    
    // Add link to app
    messageLines += `\n🔗 <${window.location.origin}|View Backup Plans in Resource Manager>`;
    
    return messageLines;
  };

  const handleExportExcel = (singlePlan?: BackupPlan) => {
    const plansToExport = singlePlan ? [singlePlan] : filteredPlans;

    let htmlContent = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body {
    font-family: 'Segoe UI', Arial, sans-serif;
    color: #0f172a;
    background-color: #ffffff;
  }
  h2 {
    color: #0f172a;
    font-size: 16px;
    margin: 0;
    padding-bottom: 4px;
    border-bottom: 2px solid #e2e8f0;
  }
  .timestamp {
    color: #64748b;
    font-size: 11px;
    margin-bottom: 24px;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    margin-bottom: 30px;
    box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  }
  th {
    background-color: #0c4a6e;
    color: #ffffff;
    font-weight: bold;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    padding: 10px 12px;
    border: 1px solid #cbd5e1;
    text-align: left;
  }
  td {
    font-size: 12px;
    padding: 9px 12px;
    border: 1px solid #cbd5e1;
    color: #334155;
    vertical-align: middle;
  }
  tr:nth-child(even) {
    background-color: #f8fafc;
  }
  .info-table {
    border: none;
    margin-bottom: 16px;
    box-shadow: none;
  }
  .info-table td {
    border: none;
    padding: 4px 6px;
    font-size: 13px;
  }
  .info-label {
    font-weight: bold;
    color: #475569;
    width: 150px;
  }
  .info-val {
    color: #0f172a;
  }
  .risk-high {
    background-color: #fee2e2;
    color: #991b1b;
    font-weight: bold;
    text-align: center;
    padding: 2px 6px;
    border-radius: 4px;
  }
  .risk-medium {
    background-color: #fef3c7;
    color: #92400e;
    font-weight: bold;
    text-align: center;
    padding: 2px 6px;
    border-radius: 4px;
  }
  .risk-low {
    background-color: #dcfce7;
    color: #166534;
    font-weight: bold;
    text-align: center;
    padding: 2px 6px;
    border-radius: 4px;
  }
  .jira-link {
    color: #0284c7;
    text-decoration: underline;
    font-weight: 500;
  }
  .badge-pm {
    background-color: #ecfeff;
    color: #0891b2;
    font-weight: bold;
    padding: 2px 6px;
    border-radius: 4px;
  }
  .badge-fa {
    background-color: #f3e8ff;
    color: #7c3aed;
    font-weight: bold;
    padding: 2px 6px;
    border-radius: 4px;
  }
</style>
</head>
<body>
  <h2>Resource Manager - Backup Coverage Ledger</h2>
  <div class="timestamp">Generated on ${format(new Date(), 'EEEE, MMMM d, yyyy')}</div>
`;

    plansToExport.forEach(plan => {
      const outOfOfficeMember = teamMembers.find(t => t.id === plan.outOfOfficeMemberId);
      const memberName = outOfOfficeMember?.name || 'Unknown Team Member';
      const startDateFormatted = plan.startDate ? format(parseISO(plan.startDate), 'MMM d, yyyy') : 'N/A';
      const endDateFormatted = plan.endDate ? format(parseISO(plan.endDate), 'MMM d, yyyy') : 'N/A';

      htmlContent += `
  <table class="info-table">
    <tr>
      <td class="info-label" style="font-size: 14px; color: #0c4a6e;">Out of Office:</td>
      <td class="info-val" style="font-size: 14px; color: #0284c7; font-weight: bold;">${memberName}</td>
    </tr>
    <tr>
      <td class="info-label">Leave Interval:</td>
      <td class="info-val">${startDateFormatted} — ${endDateFormatted}</td>
    </tr>
  </table>

  <table>
    <thead>
      <tr>
        <th style="min-width: 140px;">Customer / Project</th>
        <th style="min-width: 110px;">Regular PM</th>
        <th style="min-width: 120px;">Backup PM Assignment</th>
        <th style="min-width: 110px;">Regular FA</th>
        <th style="min-width: 120px;">Backup FA Assignment</th>
        <th style="min-width: 90px; text-align: center;">Priority</th>
        <th style="min-width: 220px;">Coverage Action Required</th>
        <th style="min-width: 100px;">Stage</th>
        <th style="min-width: 180px;">Notes & Updates</th>
        <th style="min-width: 125px;">Jira Ticket</th>
      </tr>
    </thead>
    <tbody>
`;

      plan.coverages.forEach(cov => {
        const proj = projects.find(x => x.id === cov.projectId);
        const originalPm = proj ? teamMembers.find(t => t.id === proj.pmId) : null;
        const originalFa = proj ? teamMembers.find(t => t.id === proj.faId) : null;
        const backupPm = teamMembers.find(x => x.id === cov.backupPmId);
        const backupFa = teamMembers.find(x => x.id === cov.backupFaId);

        const riskVal = proj?.riskLevel || 'Low';
        const riskClass = riskVal === 'High' ? 'risk-high' : riskVal === 'Medium' ? 'risk-medium' : 'risk-low';

        const backupPmCell = backupPm 
          ? `<span class="badge-pm">${backupPm.name}</span>` 
          : '<span style="color: #94a3b8;">None Assigned</span>';
          
        const backupFaCell = backupFa 
          ? `<span class="badge-fa">${backupFa.name}</span>` 
          : '<span style="color: #94a3b8;">None Assigned</span>';

        const jiraHref = proj?.jiraKey ? `https://gappify.atlassian.net/browse/${proj.jiraKey}` : null;
        const jiraCell = jiraHref 
          ? `<a class="jira-link" href="${jiraHref}">${proj?.jiraKey}</a>` 
          : '<span style="color: #94a3b8;">-</span>';

        const commentsCell = (cov.comments && cov.comments.length > 0)
          ? cov.comments.map(c => `<b>${c.authorName}</b> (${format(parseISO(c.createdAt), 'M/d/yy h:mma')}): ${c.text.replace(/\n/g, '<br>')}`).join('<br><br>')
          : (cov.returnComments || '-');

        htmlContent += `
      <tr>
        <td style="font-weight: 600; color: #0f172a;">${proj?.name || 'Unknown Project'}</td>
        <td>${originalPm?.name || '-'}</td>
        <td>${backupPmCell}</td>
        <td>${originalFa?.name || '-'}</td>
        <td>${backupFaCell}</td>
        <td style="text-align: center;"><div class="${riskClass}">${riskVal} Risk</div></td>
        <td>${cov.actionRequired || '-'}</td>
        <td style="font-weight: 500;">${proj?.stage || '-'}</td>
        <td style="color: #475569; font-style: italic; white-space: pre-line;">${commentsCell}</td>
        <td>${jiraCell}</td>
      </tr>
`;
      });

      htmlContent += `
    </tbody>
  </table>
`;
    });

    htmlContent += `
</body>
</html>
`;

    const blob = new Blob([htmlContent], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    const filename = singlePlan 
      ? `Backup_Plan_${teamMembers.find(t => t.id === singlePlan.outOfOfficeMemberId)?.name || 'Member'}_${singlePlan.startDate}.xls`
      : `Backup_Plans_All_Export_${format(new Date(), 'yyyy-MM-dd')}.xls`;
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleReviewNotification = (plan: BackupPlan) => {
     setNotificationMessage(generateMessagePreview(plan));
     setShowNotificationModal(true);
  };

  const handleSavePlan = async (withNotify: boolean) => {
    if (!newPlanStartDate || !newPlanEndDate || newPlanCoverages.length === 0) return;

    let updatedPlans = [];
    let savedPlan: BackupPlan;

    if (editingPlanId) {
      updatedPlans = plans.map(p => p.id === editingPlanId ? {
        ...p,
        startDate: newPlanStartDate,
        endDate: newPlanEndDate,
        outOfOfficeMemberId: outOfOfficeId,
        coverages: newPlanCoverages
      } : p);
      savedPlan = updatedPlans.find(p => p.id === editingPlanId)!;
    } else {
      savedPlan = {
        id: uuidv4(),
        startDate: newPlanStartDate,
        endDate: newPlanEndDate,
        createdBy: currentUser?.id || '',
        outOfOfficeMemberId: outOfOfficeId,
        coverages: newPlanCoverages
      };
      updatedPlans = [...plans, savedPlan];
    }

    await savePlans(updatedPlans);

    closeModals();

    if (withNotify) {
      handleReviewNotification(savedPlan);
    }
  };

  const closeModals = () => {
    setShowNewPlanModal(false);
    setNewPlanCoverages([]);
    setNewPlanStartDate('');
    setNewPlanEndDate('');
    setOutOfOfficeId('');
    setEditingPlanId(null);
  };

  const handleSendNotification = async () => {
    setIsSendingNotification(true);
    if (userSettings.gChatWebhookUrl || userSettings.nudgeWebhookUrl) {
      const webhookUrls = Array.from(new Set([userSettings.gChatWebhookUrl, userSettings.nudgeWebhookUrl].filter(Boolean)));
      for (const url of webhookUrls) {
        if (!url) continue;
        try {
          await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: notificationMessage })
          });
        } catch (e) {
          console.error('Failed to notify webhook', e);
        }
      }
    }
    setIsSendingNotification(false);
    setShowNotificationModal(false);
  };

  const handleDeletePlan = async (id: string) => {
    if (!confirm('Delete this backup plan?')) return;
    const updated = plans.filter(p => p.id !== id);
    await savePlans(updated);
  };

  const handleUpdateComments = async (planId: string, covId: string, comments: string) => {
    const updated = plans.map(p => p.id === planId ? {
      ...p,
      coverages: p.coverages.map(c => c.id === covId ? { ...c, returnComments: comments } : c)
    } : p);
    await savePlans(updated);
  };

  const handleUpdateCoverageComments = async (planId: string, covId: string, comments: CoverageComment[]) => {
    const updated = plans.map(p => p.id === planId ? {
      ...p,
      coverages: p.coverages.map(c => c.id === covId ? { ...c, comments } : c)
    } : p);
    await savePlans(updated);
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-slate-400">
        <Loader2 className="w-8 h-8 animate-spin mb-4 text-cyan-500" />
        <p className="text-sm">Loading backup plans...</p>
      </div>
    );
  }

  const isDatesValid = newPlanStartDate && newPlanEndDate && new Date(newPlanStartDate) <= new Date(newPlanEndDate);

  const timelineData = useMemo(() => {
    if (filteredPlans.length === 0) return null;
    
    // Find min and max dates
    let minDate = parseISO(filteredPlans[0].startDate);
    let maxDate = parseISO(filteredPlans[0].endDate);
    
    filteredPlans.forEach(p => {
      const start = parseISO(p.startDate);
      const end = parseISO(p.endDate);
      if (start < minDate) minDate = start;
      if (end > maxDate) maxDate = end;
    });

    // Expand to full months
    minDate = startOfMonth(subMonths(minDate, 1));
    maxDate = endOfMonth(addMonths(maxDate, 1));

    const months = eachDayOfInterval({ start: minDate, end: maxDate }).reduce((acc, date) => {
      const monthKey = format(date, 'yyyy-MM');
      if (!acc.includes(monthKey)) acc.push(monthKey);
      return acc;
    }, [] as string[]);

    return { minDate, maxDate, months };
  }, [plans]);

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center sm:flex-row flex-col gap-4 sm:gap-0">
        <div className="w-full sm:w-auto">
          <h2 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <ShieldAlert className="text-cyan-500" size={24} />
            Backup Plans
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Manage project coverage for planned time off.</p>
        </div>
        <div className="flex items-center flex-wrap gap-3 w-full sm:w-auto">
          <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-lg">
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all ${viewMode === 'list' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
            >
              <List size={14} />
              List
            </button>
            <button
              onClick={() => setViewMode('timeline')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold transition-all ${viewMode === 'timeline' ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}
            >
              <Layout size={14} />
              Timeline
            </button>
          </div>
          <button
            onClick={() => setFilterShowMyOnly(!filterShowMyOnly)}
            className={`flex items-center gap-2 border px-3 py-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap ${
              filterShowMyOnly 
                ? 'bg-cyan-50/80 border-cyan-300 dark:bg-cyan-950/40 dark:border-cyan-800 text-cyan-700 dark:text-cyan-400' 
                : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
            title="Toggle to view only your plans & assignments"
          >
            <span className={`w-2 h-2 rounded-full transition-colors ${filterShowMyOnly ? 'bg-cyan-500 animate-pulse' : 'bg-slate-300 dark:bg-slate-600'}`} />
            My Coverage Only
          </button>
          {filterShowMyOnly && (
            <div className="flex items-center gap-1.5 bg-cyan-50/50 dark:bg-cyan-950/20 border border-cyan-200 dark:border-cyan-900 px-2 py-1 rounded-lg text-xs animate-none">
              <span className="text-slate-500 dark:text-slate-400 font-semibold select-none">View for:</span>
              <select
                value={currentUser?.id || ''}
                onChange={(e) => setOverrideMemberId(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded px-1.5 py-1 text-xs font-bold font-sans text-slate-800 dark:text-slate-200 focus:outline-none focus:border-cyan-500"
              >
                {teamMembers.map(m => (
                  <option key={m.id} value={m.id}>
                    {m.name}{m.email && m.email.trim().toLowerCase() === currentUserEmail?.trim().toLowerCase() ? ' (You)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            onClick={() => handleExportExcel()}
            className="flex items-center gap-2 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 px-3 py-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap"
            title="Export Backup Plans to Excel"
          >
            <Download size={16} />
            <span className="hidden sm:inline">Export to Excel</span>
          </button>
          <button
            onClick={() => {
              setEditingPlanId(null);
              setNewPlanStartDate('');
              setNewPlanEndDate('');
              setNewPlanCoverages([]);
              setOutOfOfficeId('');
              setShowNewPlanModal(true);
            }}
            className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-95 whitespace-nowrap"
          >
            <Plus size={16} />
            New
          </button>
        </div>
      </div>

      {viewMode === 'timeline' && timelineData && filteredPlans.length > 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm overflow-hidden p-4">
          <div className="overflow-x-auto pb-4">
            <div className="min-w-[800px] relative">
              {/* Timeline Header */}
              <div className="flex border-b border-slate-100 dark:border-slate-800 mb-4 pb-2">
                <div className="w-48 shrink-0 font-bold text-xs text-slate-500 uppercase tracking-wide">Team Member</div>
                <div className="flex-1 flex pointer-events-none">
                  {timelineData.months.map(month => (
                    <div key={month} className="flex-1 text-xs font-bold text-slate-400 text-center border-l border-slate-100 dark:border-slate-800/50 first:border-l-0">
                      {format(parseISO(`${month}-01`), 'MMM yyyy')}
                    </div>
                  ))}
                </div>
              </div>
              
              {/* Timeline Rows */}
              <div className="space-y-4">
                {teamMembers.filter(member => filteredPlans.some(p => p.outOfOfficeMemberId === member.id || (!p.outOfOfficeMemberId && p.createdBy === member.id))).map(member => {
                  const memberPlans = filteredPlans.filter(p => p.outOfOfficeMemberId === member.id || (!p.outOfOfficeMemberId && p.createdBy === member.id));
                  if (memberPlans.length === 0) return null;

                  return (
                    <div key={member.id} className="flex items-center relative h-10 group">
                      <div className="w-48 shrink-0 font-medium text-sm text-slate-800 dark:text-slate-200 truncate pr-4">
                        {member.name}
                      </div>
                      <div className="flex-1 flex relative h-full bg-slate-50 dark:bg-slate-800/20 rounded-md overflow-hidden">
                        {/* Month dividers */}
                        {timelineData.months.map((month, i) => (
                          <div key={month} className="block absolute top-0 bottom-0 border-l border-slate-100 dark:border-slate-800/50" style={{ left: `${(i / timelineData.months.length) * 100}%` }} />
                        ))}
                        
                        {/* Current Date indicator */}
                        <div 
                          className="absolute top-0 bottom-0 w-0.5 bg-red-400/50 z-10" 
                          style={{ left: `${(differenceInDays(new Date(), timelineData.minDate) / differenceInDays(timelineData.maxDate, timelineData.minDate)) * 100}%` }}
                        />

                        {/* Plan bars */}
                        {memberPlans.map(plan => {
                          const start = parseISO(plan.startDate);
                          const end = parseISO(plan.endDate);
                          const totalDays = differenceInDays(timelineData.maxDate, timelineData.minDate);
                          
                          const leftPercent = Math.max(0, (differenceInDays(start, timelineData.minDate) / totalDays) * 100);
                          const widthPercent = Math.min(100 - leftPercent, (differenceInDays(end, start) / totalDays) * 100) || 2;
                          
                          const isActive = isWithinInterval(new Date(), { start, end });
                          const isPast = end < new Date();

                          return (
                            <div 
                              key={plan.id}
                              onClick={() => {
                                setViewMode('list');
                                setTimeout(() => {
                                  document.getElementById(`plan-${plan.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                                }, 100);
                              }}
                              className={`absolute top-1 bottom-1 rounded cursor-pointer transition-transform hover:scale-[1.02] shadow-sm z-20 flex items-center justify-center overflow-hidden
                                ${isActive ? 'bg-cyan-500 hover:bg-cyan-600 outline outline-2 outline-cyan-200 dark:outline-cyan-900 border border-cyan-400' : isPast ? 'bg-slate-300 dark:bg-slate-700' : 'bg-blue-400 dark:bg-blue-500 hover:bg-blue-500 dark:hover:bg-blue-400'}`}
                              style={{ left: `${leftPercent}%`, width: `${widthPercent}%` }}
                              title={`${format(start, 'MMM d')} - ${format(end, 'MMM d')}`}
                            >
                              <div className="text-[10px] text-white font-bold px-1 truncate mix-blend-overlay">
                                {plan.coverages.length} projects
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : (

      <div className="grid grid-cols-1 gap-6">
        {filteredPlans.length === 0 ? (
          <div className="col-span-1 text-center p-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            <p className="text-sm text-slate-500">No backup plans created yet.</p>
          </div>
        ) : (
          [...filteredPlans].sort((a,b) => b.startDate.localeCompare(a.startDate)).map(plan => {
            const outOfOfficeMember = teamMembers.find(t => t.id === plan.outOfOfficeMemberId);
            const author = teamMembers.find(t => t.id === plan.createdBy);
            const titleName = outOfOfficeMember?.name || author?.name || 'Unknown';
            const today = new Date();
            const start = parseISO(plan.startDate);
            const end = parseISO(plan.endDate);
            let isActive = false;
            let isPast = false;
            try {
               isActive = isWithinInterval(today, { start, end });
               isPast = end < today;
            } catch (err) {}
            
            return (
              <motion.div 
                id={`plan-${plan.id}`}
                key={plan.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={`bg-white dark:bg-slate-900 border rounded-xl p-5 shadow-sm space-y-4 ${
                  isActive ? 'border-cyan-500/50 shadow-cyan-500/10' : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800/60 pb-3">
                  <div className="flex gap-3 items-center">
                    <div className={`p-2 rounded-lg ${isActive ? 'bg-cyan-500/20 text-cyan-600 dark:text-cyan-400' : isPast ? 'bg-slate-100 dark:bg-slate-800 text-slate-400' : 'bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400'}`}>
                      <Calendar size={20} />
                    </div>
                    <div>
                      <h3 className="font-bold text-slate-900 dark:text-slate-100 line-clamp-1">{titleName}'s Coverage</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 font-semibold">{format(parseISO(plan.startDate), 'MMM d, yyyy')} - {format(parseISO(plan.endDate), 'MMM d, yyyy')}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isActive && <span className="px-2 py-0.5 mr-2 text-[10px] font-bold uppercase tracking-wider bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-400 rounded-full">Active</span>}
                    <button onClick={() => handleReviewNotification(plan)} className="text-slate-400 hover:text-cyan-500 transition-colors p-1 flex items-center justify-center bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 shadow-sm" title="Notify Team">
                      <MessageSquare size={14} className="m-1" />
                    </button>
                    <button onClick={() => handleExportExcel(plan)} className="text-slate-400 hover:text-indigo-500 transition-colors p-1 flex items-center justify-center bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 shadow-sm" title="Export Plan to Excel">
                      <Download size={14} className="m-1" />
                    </button>
                    <button onClick={() => handleDuplicatePlan(plan)} className="text-slate-400 hover:text-emerald-500 transition-colors p-1 flex items-center justify-center bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 shadow-sm" title="Duplicate Plan">
                      <Copy size={14} className="m-1" />
                    </button>
                    <button onClick={() => handleEditPlan(plan)} className="text-slate-400 hover:text-blue-500 transition-colors p-1 flex items-center justify-center bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 shadow-sm" title="Edit Plan">
                      <Edit size={14} className="m-1" />
                    </button>
                    <button onClick={() => handleDeletePlan(plan.id)} className="text-slate-400 hover:text-red-500 transition-colors p-1 flex items-center justify-center bg-white dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700 shadow-sm" title="Delete Plan">
                      <Trash2 size={14} className="m-1" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {plan.coverages.map(cov => {
                    const p = projects.find(x => x.id === cov.projectId);
                    const originalPm = p ? teamMembers.find(x => x.id === p.pmId) : null;
                    const originalFa = p ? teamMembers.find(x => x.id === p.faId) : null;
                    const pm = teamMembers.find(x => x.id === cov.backupPmId);
                    const fa = teamMembers.find(x => x.id === cov.backupFaId);
                    
                    return (
                      <div key={cov.id} className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl py-3.5 px-4 text-sm space-y-3 shadow-sm">
                        <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800/80 pb-2">
                          <div className="font-bold text-slate-950 dark:text-slate-100 text-base">{p?.name || 'Unknown Project'}</div>
                          {p && (
                            <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                              p.riskLevel === 'High' ? 'bg-red-100/80 text-red-800 dark:bg-red-950/40 dark:text-red-300' :
                              p.riskLevel === 'Medium' ? 'bg-amber-100/80 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300' :
                              'bg-green-100/80 text-green-800 dark:bg-green-950/40 dark:text-green-300'
                            }`}>
                              {p.riskLevel || 'Low'} Risk
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {/* PM BLOCK */}
                          <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-150 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Project Manager</div>
                            <div className="space-y-1 text-xs">
                              <div className="flex justify-between items-center">
                                <span className="text-slate-600 dark:text-slate-300">Regular:</span>
                                <span className="font-bold text-slate-900 dark:text-slate-100">{originalPm?.name || 'None'}</span>
                              </div>
                              <div className="flex justify-between items-center pt-1 border-t border-slate-100 dark:border-slate-800/60 mt-1">
                                <span className="text-slate-600 dark:text-slate-300 font-medium">Backup:</span>
                                <span className={`font-bold px-1.5 py-0.5 rounded text-[11px] ${pm ? 'bg-cyan-100/80 text-cyan-800 dark:bg-cyan-950/80 dark:text-cyan-300' : 'text-slate-400 dark:text-slate-600 font-normal italic'}`}>
                                  {pm?.name || 'None Assigned'}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* FA BLOCK */}
                          <div className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-150 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">Functional Analyst</div>
                            <div className="space-y-1 text-xs">
                              <div className="flex justify-between items-center">
                                <span className="text-slate-600 dark:text-slate-300">Regular:</span>
                                <span className="font-bold text-slate-900 dark:text-slate-100">{originalFa?.name || 'None'}</span>
                              </div>
                              <div className="flex justify-between items-center pt-1 border-t border-slate-100 dark:border-slate-800/60 mt-1">
                                <span className="text-slate-600 dark:text-slate-300 font-medium">Backup:</span>
                                <span className={`font-bold px-1.5 py-0.5 rounded text-[11px] ${fa ? 'bg-purple-100/80 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300' : 'text-slate-400 dark:text-slate-600 font-normal italic'}`}>
                                  {fa?.name || 'None Assigned'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>

                        {cov.actionRequired && (
                          <div className="text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 p-2.5 border border-slate-200 dark:border-slate-800/80 rounded-lg">
                            <span className="font-bold text-slate-500 dark:text-slate-400 uppercase text-[10px] tracking-wider block mb-1">Action / Tasks Required:</span>
                            <div className="font-semibold">{cov.actionRequired}</div>
                          </div>
                        )}

                        <CoverageCommentsSection
                          comments={cov.comments}
                          currentUser={currentUser}
                          onCommentsChange={(updatedComments) => {
                            handleUpdateCoverageComments(plan.id, cov.id, updatedComments);
                          }}
                          outOfOfficeMember={outOfOfficeMember}
                          author={author}
                          returnComments={cov.returnComments}
                          planStartDate={plan.startDate}
                        />
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            );
          })
        )}
      </div>
      )}

      {showNewPlanModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <ShieldAlert className="text-cyan-500" size={18}/>
                {editingPlanId ? 'Edit Backup Plan' : 'Create Backup Plan'}
              </h3>
              <button 
                onClick={closeModals}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <Trash2 size={18} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Who is out of office?</label>
                <select 
                  value={outOfOfficeId}
                  onChange={e => handleSelectOOO(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:border-cyan-500"
                >
                  <option value="">-- Select Member --</option>
                  {teamMembers.map(t => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Start Date</label>
                  <input 
                    type="date"
                    value={newPlanStartDate}
                    onChange={e => setNewPlanStartDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">End Date</label>
                  <input 
                    type="date"
                    value={newPlanEndDate}
                    onChange={e => setNewPlanEndDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  />
                </div>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/60 rounded-lg p-2.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <Info size={14} className="text-cyan-500 shrink-0" />
                <span>Notice: Dates are <strong>fully inclusive</strong> of the coverage period (both the start date and the end date are included as active backup days).</span>
              </div>
              {!isDatesValid && newPlanStartDate && newPlanEndDate && (
                 <p className="text-xs text-red-500 font-bold">Start date must be before or equal to End date.</p>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-2">Projects to Cover</label>
                <div className="flex gap-2 mb-4">
                  <select 
                    value={selectedProjectId}
                    onChange={e => setSelectedProjectId(e.target.value)}
                    className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm outline-none focus:border-cyan-500"
                  >
                    <option value="">-- Select Project --</option>
                    {projects.filter(p => !newPlanCoverages.find(c => c.projectId === p.id)).map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                  <button 
                    onClick={handleAddCoverage}
                    disabled={!selectedProjectId}
                    className="bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white px-4 py-2 rounded-lg font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                  >
                    Add
                  </button>
                  {newPlanCoverages.length > 0 && (
                    <button
                      onClick={handleSuggestBackups}
                      disabled={isSuggesting}
                      className="bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400 hover:bg-purple-200 dark:hover:bg-purple-900/50 border border-purple-200 dark:border-purple-800 px-4 py-2 rounded-lg font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0 flex items-center gap-1.5"
                    >
                      {isSuggesting ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                      Suggest
                    </button>
                  )}
                </div>

                <div className="space-y-4">
                  {newPlanCoverages.map(cov => {
                    const p = projects.find(x => x.id === cov.projectId);
                    return (
                      <div key={cov.id} className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 relative">
                        <button 
                          onClick={() => removeCoverage(cov.id)}
                          className="absolute -right-2 -top-2 bg-red-100 text-red-600 hover:bg-red-200 p-1.5 rounded-full border border-red-200 shadow-sm"
                        >
                          <Trash2 size={12} />
                        </button>
                        <div className="font-bold text-slate-800 dark:text-slate-200 mb-3 ml-1">{p?.name}</div>
                        
                        <div className="grid grid-cols-2 gap-4 mb-3">
                          <div>
                            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">PM Backup</label>
                            <select 
                              value={cov.backupPmId || ''}
                              onChange={e => updateCoverage(cov.id, 'backupPmId', e.target.value)}
                              disabled={p?.pmId !== outOfOfficeId}
                              className={`w-full border rounded p-1.5 text-xs outline-none focus:border-cyan-500 ${p?.pmId !== outOfOfficeId ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed' : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700'}`}
                            >
                              <option value="">None</option>
                              {teamMembers.filter(t => t.roles.includes('PM')).map(t => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">FA Backup</label>
                            <select 
                              value={cov.backupFaId || ''}
                              onChange={e => updateCoverage(cov.id, 'backupFaId', e.target.value)}
                              disabled={p?.faId !== outOfOfficeId}
                              className={`w-full border rounded p-1.5 text-xs outline-none focus:border-cyan-500 ${p?.faId !== outOfOfficeId ? 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-400 cursor-not-allowed' : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-700'}`}
                            >
                              <option value="">None</option>
                              {teamMembers.filter(t => t.roles.includes('FA')).map(t => (
                                <option key={t.id} value={t.id}>{t.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] uppercase font-bold text-slate-500 mb-1">Action / Description</label>
                          <input 
                            type="text"
                            placeholder="e.g. Please lead the kick-off call on Tuesday..."
                            value={cov.actionRequired}
                            onChange={e => updateCoverage(cov.id, 'actionRequired', e.target.value)}
                            className="w-full bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs outline-none focus:border-cyan-500"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-3 flex-wrap">
              <button 
                onClick={closeModals}
                className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg"
              >
                Cancel
              </button>
              <button 
                onClick={() => handleSavePlan(false)}
                disabled={!isDatesValid || !newPlanStartDate || !newPlanEndDate || newPlanCoverages.length === 0 || isSaving}
                className="flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                Save
              </button>
              <button 
                onClick={() => handleSavePlan(true)}
                disabled={!isDatesValid || !newPlanStartDate || !newPlanEndDate || newPlanCoverages.length === 0 || isSaving}
                className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-700 text-white px-6 py-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                Save & Preview Notification
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {showNotificationModal && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-[60] flex items-center justify-center p-4">
          <motion.div 
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col"
          >
            <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-slate-800/50">
              <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <MessageSquare className="text-cyan-500" size={18}/>
                Review Chat Notification
              </h3>
              <button 
                onClick={() => setShowNotificationModal(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300"
              >
                <Trash2 size={18} />
              </button>
            </div>
            
            <div className="p-6">
               <p className="text-xs text-slate-500 mb-2">Edit the message below before it's sent to the configured Google Chat / Slack workspace.</p>
               <textarea
                 value={notificationMessage}
                 onChange={(e) => setNotificationMessage(e.target.value)}
                 className="w-full h-64 p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-sm font-mono text-slate-700 dark:text-slate-300 outline-none focus:border-cyan-500"
               />
            </div>
            
            <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex justify-end gap-3 flex-wrap">
              <button 
                onClick={() => setShowNotificationModal(false)}
                className="px-4 py-2 text-sm font-bold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-700 rounded-lg"
              >
                Cancel
              </button>
              <button 
                onClick={handleSendNotification}
                disabled={isSendingNotification || notificationMessage.trim() === ''}
                className="flex items-center gap-2 bg-cyan-600 hover:bg-cyan-700 text-white px-6 py-2 rounded-lg text-sm font-bold shadow-sm transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSendingNotification ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                Send Notification
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
