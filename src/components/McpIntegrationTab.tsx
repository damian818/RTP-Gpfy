import React, { useState, useEffect } from 'react';
import { Terminal, Copy, Check, Play, RefreshCw, Cpu, Server, Code, Shield, Layers, Sparkles, CheckCircle2, ArrowRight, FolderGit2 } from 'lucide-react';

interface McpIntegrationTabProps {
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
  projects?: any[];
  onProjectsUpdated?: () => void;
}

export function McpIntegrationTab({ apiFetch, projects = [], onProjectsUpdated }: McpIntegrationTabProps) {
  const [tools, setTools] = useState<any[]>([]);
  const [manifest, setManifest] = useState<any>(null);
  const [keys, setKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('Claude Desktop Key');
  const [generatingKey, setGeneratingKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // Live projects list in MCP tab
  const [liveProjects, setLiveProjects] = useState<any[]>(projects || []);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [lastUpdateNotice, setLastUpdateNotice] = useState<string | null>(null);

  // Playground state
  const [selectedTool, setSelectedTool] = useState<string>('batch_update_projects');
  const [toolArgs, setToolArgs] = useState<string>('{}');
  const [toolResult, setToolResult] = useState<string>('// Select a tool or preset below, then click "Execute Tool Call" to test live updates.');
  const [executing, setExecuting] = useState(false);

  useEffect(() => {
    loadMcpData();
  }, []);

  useEffect(() => {
    if (projects && projects.length > 0) {
      setLiveProjects(projects);
      if (!selectedProjectId && projects[0]) {
        setSelectedProjectId(projects[0].id);
      }
    }
  }, [projects]);

  const loadMcpData = async () => {
    setLoading(true);
    try {
      const toolsRes = await apiFetch('/api/mcp/tools');
      setTools(toolsRes.tools || []);
      const manifestRes = await apiFetch('/api/mcp/manifest');
      setManifest(manifestRes);
      const keysRes = await apiFetch('/api/mcp/keys');
      setKeys(keysRes.keys || []);

      // Fetch projects via MCP tool call to verify live connectivity
      const projRes = await apiFetch('/api/mcp/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tool: 'list_projects', arguments: {} })
      });
      if (Array.isArray(projRes)) {
        setLiveProjects(projRes);
        if (projRes.length > 0 && !selectedProjectId) {
          setSelectedProjectId(projRes[0].id);
          applyBatchUpdatePreset(projRes);
        }
      }
    } catch (err: any) {
      console.error('Failed to load MCP manifest:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateKey = async () => {
    setGeneratingKey(true);
    try {
      const res = await apiFetch('/api/mcp/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newKeyName })
      });
      if (res.success && res.key) {
        setKeys(prev => [res.key, ...prev]);
        setNewKeyName('Claude Desktop Key');
      }
    } catch (err: any) {
      console.error('Failed to generate API key:', err);
    } finally {
      setGeneratingKey(false);
    }
  };

  const handleDeleteKey = async (id: string) => {
    try {
      await apiFetch('/api/mcp/keys', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id })
      });
      setKeys(prev => prev.filter(k => k.id !== id));
    } catch (err: any) {
      console.error('Failed to delete key:', err);
    }
  };

  const handleCopyKey = (apiKey: string, id: string) => {
    navigator.clipboard.writeText(apiKey);
    setCopiedKeyId(id);
    setTimeout(() => setCopiedKeyId(null), 2000);
  };

  const handleCopyConfig = () => {
    if (!manifest) return;
    const configStr = JSON.stringify(manifest.claudeDesktopConfig, null, 2);
    navigator.clipboard.writeText(configStr);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleRunTool = async () => {
    setExecuting(true);
    setToolResult('Executing tool call against live database...');
    setLastUpdateNotice(null);
    try {
      let parsedArgs = {};
      try {
        parsedArgs = JSON.parse(toolArgs || '{}');
      } catch (e) {
        throw new Error('Invalid JSON format in tool arguments. Please verify syntax.');
      }

      const res = await apiFetch('/api/mcp/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tool: selectedTool,
          arguments: parsedArgs
        })
      });

      setToolResult(JSON.stringify(res, null, 2));

      // If the tool updated projects, trigger live app refresh & local reload
      if (selectedTool === 'update_project' || selectedTool === 'batch_update_projects') {
        const updatedCount = res.updated_count || (res.project ? 1 : 0);
        setLastUpdateNotice(`Successfully updated ${updatedCount} project(s) in the database! Changes are live across all dashboards.`);
        
        // Trigger parent state update
        if (onProjectsUpdated) {
          onProjectsUpdated();
        }

        // Refresh local project list
        const refreshRes = await apiFetch('/api/mcp/call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tool: 'list_projects', arguments: {} })
        });
        if (Array.isArray(refreshRes)) {
          setLiveProjects(refreshRes);
        }
      }
    } catch (err: any) {
      setToolResult(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setExecuting(false);
    }
  };

  // Helper presets with real live data
  const applyBatchUpdatePreset = (projs = liveProjects) => {
    setSelectedTool('batch_update_projects');
    const p1 = projs[0] || { id: 'p1', name: 'Project Alpha' };
    const p2 = projs[1] || { id: 'p2', name: 'Project Beta' };
    const p3 = projs[2] || { id: 'p3', name: 'Project Gamma' };

    const sample = {
      projects: [
        {
          id: p1.id,
          stage: 'Development',
          riskLevel: 'Low',
          notes: 'Updated via Batch MCP Agent: sprint development on schedule.'
        },
        {
          id: p2.id,
          stage: 'UAT',
          riskLevel: 'Medium',
          notes: 'Updated via Batch MCP Agent: user acceptance testing started.'
        },
        ...(projs.length > 2 ? [{
          id: p3.id,
          stage: 'Design',
          riskLevel: 'Low',
          notes: 'Updated via Batch MCP Agent: architecture approved.'
        }] : [])
      ]
    };
    setToolArgs(JSON.stringify(sample, null, 2));
  };

  const applySingleUpdatePreset = (targetProjId?: string) => {
    setSelectedTool('update_project');
    const idToUse = targetProjId || selectedProjectId || (liveProjects[0]?.id) || 'p1';
    const target = liveProjects.find(p => p.id === idToUse) || liveProjects[0] || { id: idToUse, name: 'Target Project', stage: 'Design' };

    const sample = {
      id: target.id,
      stage: 'Go-Live',
      riskLevel: 'Low',
      notes: `Direct update for "${target.name}": deployment checklist complete.`,
      isCompleted: false
    };
    setToolArgs(JSON.stringify(sample, null, 2));
  };

  const applyFilterBatchPreset = () => {
    setSelectedTool('batch_update_projects');
    const sample = {
      filter: {
        stage: 'Design'
      },
      updates: {
        riskLevel: 'Medium',
        notes: 'Bulk status update: Design phase review conducted by agent.'
      }
    };
    setToolArgs(JSON.stringify(sample, null, 2));
  };

  // Prepopulate sample arguments when tool dropdown changes
  const handleSelectTool = (toolName: string) => {
    setSelectedTool(toolName);
    switch (toolName) {
      case 'batch_update_projects':
        applyBatchUpdatePreset();
        break;
      case 'update_project':
        applySingleUpdatePreset();
        break;
      case 'list_projects':
        setToolArgs(JSON.stringify({}, null, 2));
        break;
      case 'get_actions':
        setToolArgs(JSON.stringify({ customer_id: 'customer-acme', status: '' }, null, 2));
        break;
      case 'create_action':
        setToolArgs(JSON.stringify({
          customer_id: 'customer-acme',
          title: 'Review quarterly tax compliance checklists via Agent MCP',
          description: 'Automated agent generated action item to ensure audit readiness.',
          status: 'in_progress',
          priority: 'High',
          owner_name: 'MCP Agent',
          owner_email: 'agent@gappify.com',
          deadline: '2026-09-01',
          jira_link: 'PROJ-999'
        }, null, 2));
        break;
      case 'update_action':
        setToolArgs(JSON.stringify({
          id: 'GAP-101',
          status: 'completed',
          description: 'Completed successfully via agent tool invocation.'
        }, null, 2));
        break;
      case 'delete_action':
        setToolArgs(JSON.stringify({ id: 'GAP-105' }, null, 2));
        break;
      case 'get_audit_logs':
        setToolArgs(JSON.stringify({}, null, 2));
        break;
      default:
        setToolArgs(JSON.stringify({}, null, 2));
        break;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <RefreshCw className="animate-spin text-cyan-500" size={20} />
        <span className="text-sm font-bold uppercase tracking-wider">Loading MCP Server Manifest & Project Context...</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Overview Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 p-6 rounded-2xl text-white shadow-xl border border-slate-700/50 flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <span className="px-3 py-1 bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
              <Cpu size={12} /> Model Context Protocol (MCP) Server Active
            </span>
            <span className="px-3 py-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
              <Server size={12} /> Bulk Updates & Live Sync Ready
            </span>
          </div>
          <h2 className="text-2xl font-black tracking-tight">AI Agent Integration & MCP Gateway</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Connect Claude Desktop, Cursor, or autonomous AI agents directly to your Gappify projects. Agents can batch-update multiple project stages at once, adjust risk levels, manage action items, and trigger audit logging.
          </p>
        </div>
        <div className="bg-slate-900/80 p-4 rounded-xl border border-slate-700 w-full md:w-auto text-xs space-y-2">
          <p className="font-bold text-slate-400 uppercase tracking-widest text-[10px]">MCP Server Endpoints</p>
          <div className="flex items-center justify-between gap-4 font-mono text-cyan-400">
            <span>Tools Schema:</span>
            <span className="bg-slate-800 px-2 py-0.5 rounded text-[11px]">/api/mcp/tools</span>
          </div>
          <div className="flex items-center justify-between gap-4 font-mono text-emerald-400">
            <span>Tool Invocation:</span>
            <span className="bg-slate-800 px-2 py-0.5 rounded text-[11px]">/api/mcp/call</span>
          </div>
          <div className="flex items-center justify-between gap-4 font-mono text-purple-400">
            <span>SSE Stream:</span>
            <span className="bg-slate-800 px-2 py-0.5 rounded text-[11px]">/api/mcp/sse</span>
          </div>
        </div>
      </div>

      {/* API Key Generation & Authentication Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield size={18} className="text-emerald-500" /> API Keys & Agent Authentication
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Generate secure Bearer tokens (<code className="font-mono text-cyan-600 dark:text-cyan-400">gap_live_...</code>) to authenticate autonomous AI agents and Claude Desktop requests against your MCP endpoints.
          </p>
        </div>

        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center">
          <input
            type="text"
            value={newKeyName}
            onChange={e => setNewKeyName(e.target.value)}
            placeholder="Key Name (e.g. Claude Desktop, Cursor Agent)"
            className="flex-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 py-2.5 text-xs font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            onClick={handleGenerateKey}
            disabled={generatingKey || !newKeyName.trim()}
            className="bg-emerald-600 hover:bg-emerald-500 text-white font-black px-5 py-2.5 rounded-xl text-xs uppercase tracking-wider shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {generatingKey ? <RefreshCw className="animate-spin" size={14} /> : <Shield size={14} />}
            {generatingKey ? 'Generating...' : 'Generate New API Key'}
          </button>
        </div>

        {keys.length > 0 ? (
          <div className="space-y-3 pt-2">
            <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest">Active API Keys ({keys.length})</p>
            <div className="space-y-2">
              {keys.map((k: any) => (
                <div key={k.id} className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 p-4 rounded-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-slate-900 dark:text-white">{k.name}</span>
                      <span className="text-[10px] bg-slate-200 dark:bg-slate-700 px-2 py-0.5 rounded text-slate-600 dark:text-slate-300 font-mono">Created: {k.created_at?.substring(0, 10)}</span>
                    </div>
                    <div className="font-mono text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded border border-emerald-200 dark:border-emerald-800/40 select-all">
                      {k.apiKey}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                    <button
                      onClick={() => handleCopyKey(k.apiKey, k.id)}
                      className="bg-cyan-500 hover:bg-cyan-600 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                      {copiedKeyId === k.id ? <Check size={14} /> : <Copy size={14} />}
                      {copiedKeyId === k.id ? 'Copied' : 'Copy Key'}
                    </button>
                    <button
                      onClick={() => handleDeleteKey(k.id)}
                      className="bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer"
                    >
                      Revoke
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-xl text-center text-xs text-slate-500">
            No API keys generated yet. Click <strong>Generate New API Key</strong> above to create your first authentication token.
          </div>
        )}
      </div>

      {/* Claude Desktop / Cursor Config Section */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
        <div className="flex justify-between items-center">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Terminal size={18} className="text-cyan-500" /> Claude Desktop & Cursor MCP Configuration
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Copy this configuration JSON into your <code className="bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded font-mono text-cyan-600 dark:text-cyan-400">claude_desktop_config.json</code> file to allow Claude to manage your projects.
            </p>
          </div>
          <button
            onClick={handleCopyConfig}
            className="flex items-center gap-1.5 bg-cyan-500 hover:bg-cyan-600 text-white px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-sm cursor-pointer"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copied Config!' : 'Copy Config JSON'}
          </button>
        </div>

        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 font-mono text-xs text-slate-200 overflow-x-auto">
          <pre>{JSON.stringify(manifest?.claudeDesktopConfig, null, 2)}</pre>
        </div>
      </div>

      {/* Available MCP Tools Registry */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
        <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Code size={18} className="text-indigo-500" /> Registered MCP Tools ({tools.length})
        </h3>
        <p className="text-xs text-slate-500">
          The following tools are exposed by this server for LLM agent reasoning and bulk project updates:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tools.map((tool, idx) => (
            <div key={idx} className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 p-4 rounded-xl space-y-2 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-xs text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-200 dark:border-cyan-800/40">
                    {tool.name}
                  </span>
                  <button
                    onClick={() => handleSelectTool(tool.name)}
                    className="text-[10px] font-black uppercase tracking-wider text-slate-500 hover:text-cyan-600 dark:hover:text-cyan-400 flex items-center gap-1 cursor-pointer"
                  >
                    <Play size={10} /> Test in Playground
                  </button>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-2">{tool.description}</p>
              </div>
              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-widest mt-2">Parameters Schema</p>
                <div className="bg-slate-900 text-slate-300 p-2 rounded text-[10px] font-mono mt-1 overflow-x-auto max-h-24">
                  <pre>{JSON.stringify(tool.inputSchema, null, 2)}</pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Agent MCP Playground with Real Project Updates */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-5">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Play size={18} className="text-emerald-500" /> Interactive MCP Playground & Bulk Project Updater
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Execute live tool calls against your project database. All modifications update the project roster, dashboard metrics, and audit logs immediately.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <FolderGit2 size={14} className="text-cyan-500" /> {liveProjects.length} Current Projects Loaded
            </span>
          </div>
        </div>

        {/* Quick 1-Click Action Presets */}
        <div className="space-y-2">
          <label className="block text-[11px] font-black text-slate-400 uppercase tracking-widest">
            Quick 1-Click Action Presets
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => applyBatchUpdatePreset()}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${selectedTool === 'batch_update_projects' && toolArgs.includes('projects') ? 'bg-cyan-500 text-white border-cyan-600 shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'}`}
            >
              <Layers size={13} /> Batch Update Multiple Projects
            </button>

            <button
              onClick={() => applyFilterBatchPreset()}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200"
            >
              <Sparkles size={13} /> Batch Update by Filter (Design Stage)
            </button>

            <button
              onClick={() => applySingleUpdatePreset()}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border ${selectedTool === 'update_project' ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm' : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'}`}
            >
              <ArrowRight size={13} /> Update Single Project
            </button>

            <button
              onClick={() => handleSelectTool('list_projects')}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200"
            >
              <FolderGit2 size={13} /> List All Projects
            </button>

            <button
              onClick={() => handleSelectTool('create_action')}
              className="px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer border bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200"
            >
              <CheckCircle2 size={13} /> Create Action Item
            </button>
          </div>
        </div>

        {/* Live Project Target Quick-Picker */}
        {liveProjects.length > 0 && (
          <div className="bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/60 p-3.5 rounded-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-300">Live Project Quick Selector:</span>
              <select
                value={selectedProjectId}
                onChange={e => {
                  setSelectedProjectId(e.target.value);
                  applySingleUpdatePreset(e.target.value);
                }}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-bold text-slate-800 dark:text-white"
              >
                {liveProjects.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.id}) — Stage: {p.stage} | Risk: {p.riskLevel || 'Low'}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={() => applySingleUpdatePreset(selectedProjectId)}
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer transition-all"
            >
              Load into Arguments
            </button>
          </div>
        )}

        {/* Success Alert Banner if tool updated database */}
        {lastUpdateNotice && (
          <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 p-3.5 rounded-xl flex items-center gap-2.5 text-xs text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />
            <span className="font-bold">{lastUpdateNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Select Tool
              </label>
              <select
                value={selectedTool}
                onChange={e => handleSelectTool(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-800 dark:text-white"
              >
                {tools.map(t => (
                  <option key={t.name} value={t.name}>{t.name} — {t.description.substring(0, 50)}...</option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                  Tool Arguments (JSON Payload)
                </label>
                <span className="text-[10px] text-cyan-600 dark:text-cyan-400 font-mono">
                  {selectedTool === 'batch_update_projects' ? 'Batch / Bulk Mode' : selectedTool}
                </span>
              </div>
              <textarea
                rows={11}
                value={toolArgs}
                onChange={e => setToolArgs(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 font-mono text-xs text-slate-800 dark:text-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <button
              onClick={handleRunTool}
              disabled={executing}
              className="w-full bg-gradient-to-r from-cyan-600 via-blue-600 to-indigo-600 hover:from-cyan-500 hover:to-indigo-500 text-white font-black py-3 rounded-xl text-xs uppercase tracking-widest shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {executing ? <RefreshCw className="animate-spin" size={15} /> : <Play size={15} />}
              {executing ? 'Updating Database & Executing Tool...' : 'Execute Tool Call (Live Database)'}
            </button>
          </div>

          <div className="space-y-2 flex flex-col">
            <div className="flex justify-between items-center">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Execution Result (Response JSON)
              </label>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(toolResult);
                }}
                className="text-[10px] font-bold text-slate-400 hover:text-cyan-500 flex items-center gap-1 cursor-pointer"
              >
                <Copy size={11} /> Copy Result
              </button>
            </div>
            <div className="flex-1 bg-slate-950 rounded-xl p-4 border border-slate-800 font-mono text-xs text-emerald-400 overflow-y-auto max-h-[380px] min-h-[260px]">
              <pre>{toolResult}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
