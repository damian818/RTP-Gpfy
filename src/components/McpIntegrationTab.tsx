import React, { useState, useEffect } from 'react';
import { Terminal, Copy, Check, Play, RefreshCw, Cpu, Server, Code, Shield } from 'lucide-react';

interface McpIntegrationTabProps {
  apiFetch: (url: string, options?: RequestInit) => Promise<any>;
}

export function McpIntegrationTab({ apiFetch }: McpIntegrationTabProps) {
  const [tools, setTools] = useState<any[]>([]);
  const [manifest, setManifest] = useState<any>(null);
  const [keys, setKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('Claude Desktop Key');
  const [generatingKey, setGeneratingKey] = useState(false);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);

  // Playground state
  const [selectedTool, setSelectedTool] = useState<string>('list_projects');
  const [toolArgs, setToolArgs] = useState<string>('{}');
  const [toolResult, setToolResult] = useState<string>('// Select a tool and execute to test agent integration');
  const [executing, setExecuting] = useState(false);

  useEffect(() => {
    loadMcpData();
  }, []);

  const loadMcpData = async () => {
    setLoading(true);
    try {
      const toolsRes = await apiFetch('/api/mcp/tools');
      setTools(toolsRes.tools || []);
      const manifestRes = await apiFetch('/api/mcp/manifest');
      setManifest(manifestRes);
      const keysRes = await apiFetch('/api/mcp/keys');
      setKeys(keysRes.keys || []);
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
    setToolResult('Executing tool call...');
    try {
      let parsedArgs = {};
      try {
        parsedArgs = JSON.parse(toolArgs || '{}');
      } catch (e) {
        throw new Error('Invalid JSON format in tool arguments.');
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
    } catch (err: any) {
      setToolResult(JSON.stringify({ error: err.message }, null, 2));
    } finally {
      setExecuting(false);
    }
  };

  // Prepopulate sample arguments when tool changes
  const handleSelectTool = (toolName: string) => {
    setSelectedTool(toolName);
    switch (toolName) {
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
      default:
        setToolArgs(JSON.stringify({}, null, 2));
        break;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500 gap-2">
        <RefreshCw className="animate-spin text-cyan-500" size={20} />
        <span className="text-sm font-bold uppercase tracking-wider">Loading MCP Server Manifest...</span>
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
              <Server size={12} /> REST & SSE Ready
            </span>
          </div>
          <h2 className="text-2xl font-black tracking-tight">AI Agent Integration & MCP Gateway</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Connect Claude Desktop, Cursor, or autonomous AI agents directly to your Gappify projects, action items, and audit logs. Agents can query project statuses, create action tasks, and log updates in real time.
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
          The following tools are exposed by this server for LLM agent reasoning and execution:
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

      {/* Interactive Agent MCP Playground */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-2xl shadow-sm space-y-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Play size={18} className="text-emerald-500" /> MCP Tool Playground (Interactive Testing)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Test any MCP tool call payload directly against the server API without needing an external agent.
          </p>
        </div>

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
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
                Tool Arguments (JSON)
              </label>
              <textarea
                rows={7}
                value={toolArgs}
                onChange={e => setToolArgs(e.target.value)}
                className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3 font-mono text-xs text-slate-800 dark:text-cyan-300 focus:outline-none focus:ring-2 focus:ring-cyan-500"
              />
            </div>

            <button
              onClick={handleRunTool}
              disabled={executing}
              className="w-full bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black py-2.5 rounded-xl text-xs uppercase tracking-widest shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {executing ? <RefreshCw className="animate-spin" size={14} /> : <Play size={14} />}
              {executing ? 'Executing Tool...' : 'Execute Tool Call'}
            </button>
          </div>

          <div className="space-y-2 flex flex-col">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Tool Execution Result (JSON)
            </label>
            <div className="flex-1 bg-slate-950 rounded-xl p-4 border border-slate-800 font-mono text-xs text-emerald-400 overflow-y-auto max-h-80">
              <pre>{toolResult}</pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
