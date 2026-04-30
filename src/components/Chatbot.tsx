import React, { useState, useRef, useEffect } from 'react';
import { MessageSquare, X, Bot, User as UserIcon, Loader2, Send } from 'lucide-react';
import { GoogleGenAI, Type } from '@google/genai';
import { Project, TeamMember, TeamMemberForecast } from '../types';
import Markdown from 'react-markdown';

export function Chatbot({ projects, team, forecasts, onAddProject }: { projects: Project[], team: TeamMember[], forecasts: TeamMemberForecast[], onAddProject?: (p: Partial<Project>) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant', content: string }[]>([
    { role: 'assistant', content: "Hello! I'm **Tryke**, your AI assistant. I can help you analyze the team's capacity, suggest project assignments, and answer questions about your data.\n\nHere are some things you can ask me:\n- *Who is the best PM for a new Enterprise GPFY project?*\n- *Create a new Mid-Market Customer Integration project called 'Alpha'*." }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    
    const userMsg = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    // Scroll to bottom immediately when user sends a message
    setTimeout(scrollToBottom, 50);
    setIsLoading(true);

    try {
      if (!process.env.GEMINI_API_KEY) {
        throw new Error("GEMINI_API_KEY environment variable is missing.");
      }
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const systemPrompt = `You are Tryke, a helpful AI assistant for a Resource Tracker Pro application. 
Your goal is to help users understand their team's capacity, project loads, and best practices.
You have access to the current state of the application:
Team size: ${team.length}
Projects: ${projects.length}
Team data (JSON): ${JSON.stringify(team.map(t => ({ id: t.id, name: t.name, roles: t.roles })))}
Project data summary (JSON): ${JSON.stringify(projects.map(p => ({ name: p.name, pmId: p.pmId, faId: p.faId, stage: p.stage })))}
Forecasts summary: ${JSON.stringify(forecasts.map(f => ({ id: f.id, name: f.name, currentHours: f.currentTotalHours, overload: f.isOverCapacity })))}
Use this data to answer the user accurately. Keep your answers concise and well-formatted in Markdown.`;

      const contents = messages.slice(1).map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      contents.push({ role: 'user', parts: [{ text: userMsg }] });

      const tools: any = onAddProject ? [{
        functionDeclarations: [
          {
            name: "create_project",
            description: "Create a new project in the system",
            parameters: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                clientSize: { type: Type.STRING, enum: ["Enterprise", "Mid-Market"] },
                integrationType: { type: Type.STRING, enum: ["GPFY Integration", "Customer Integration", "Mixed Integration"] },
                pmId: { type: Type.STRING, description: "The ID of the PM to assign this project to." },
                faId: { type: Type.STRING, description: "The ID of the FA to assign this project to." }
              },
              required: ["name", "clientSize", "integrationType"]
            }
          }
        ]
      }] : [];

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: contents,
        config: { systemInstruction: systemPrompt, tools }
      });

      if (response.functionCalls && response.functionCalls.length > 0) {
        const call = response.functionCalls[0];
        if (call.name === 'create_project' && onAddProject) {
          const args = call.args as any;
          onAddProject({
            name: args.name,
            clientSize: args.clientSize,
            integrationType: args.integrationType,
            pmId: args.pmId,
            faId: args.faId
          });
          
          const toolResponseContent = [...contents, 
            { role: 'model', parts: [{ functionCall: call }] },
            { role: 'user', parts: [{ functionResponse: { name: 'create_project', response: { status: 'success' } } }] }
          ];
          
          const finalResponse = await ai.models.generateContent({
            model: "gemini-2.5-flash",
            contents: toolResponseContent,
            config: { systemInstruction: systemPrompt, tools }
          });
          
          setMessages(prev => [...prev, { role: 'assistant', content: finalResponse.text || 'Project created successfully.' }]);
        }
      } else {
        setMessages(prev => [...prev, { role: 'assistant', content: response.text || '' }]);
      }

    } catch (e: any) {
      console.error(e);
      setMessages(prev => [...prev, { role: 'assistant', content: `Error: ${e.message || "Failed to communicate with AI"}. Please make sure you have set the GEMINI_API_KEY environment variable.` }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <button 
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 p-4 bg-cyan-600 hover:bg-cyan-500 text-white rounded-full shadow-lg shadow-cyan-500/30 transition-all z-40 hover:scale-105"
        title="Open Tryke AI"
      >
        <MessageSquare size={24} />
      </button>

      {isOpen && (
        <div className="fixed bottom-6 right-6 w-[380px] h-[550px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col z-50 overflow-hidden transform transition-all">
          <div className="bg-slate-100 dark:bg-slate-800 p-4 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center shrink-0">
            <div className="flex items-center gap-2">
              <Bot className="text-cyan-600 dark:text-cyan-400" size={20} />
              <h3 className="font-bold text-slate-800 dark:text-white">Tryke AI</h3>
            </div>
            <button onClick={() => setIsOpen(false)} className="text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"><X size={20} /></button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50 dark:bg-slate-950">
            {messages.map((m, i) => (
              <div key={i} className={`flex gap-3 max-w-[85%] ${m.role === 'user' ? 'ml-auto flex-row-reverse' : ''}`}>
                <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${m.role === 'user' ? 'bg-cyan-600/10 text-cyan-600 dark:text-cyan-400' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'}`}>
                  {m.role === 'user' ? <UserIcon size={16} /> : <Bot size={16} />}
                </div>
                <div className={`p-3 rounded-2xl text-sm ${m.role === 'user' ? 'bg-cyan-600 text-white rounded-tr-none' : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-tl-none'}`}>
                  {m.role === 'user' ? (
                    <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                  ) : (
                    <div className="markdown-body prose prose-sm dark:prose-invert max-w-none">
                      <Markdown>{m.content}</Markdown>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex gap-3">
                <div className="w-8 h-8 rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                  <Bot size={16} />
                </div>
                <div className="p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl rounded-tl-none flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin text-cyan-600 dark:text-cyan-400" />
                  <span className="text-sm text-slate-500">Tryke is thinking...</span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shrink-0">
            <form onSubmit={e => { e.preventDefault(); handleSend(); }} className="flex relative">
              <input 
                type="text" 
                value={input} 
                onChange={e => setInput(e.target.value)}
                placeholder="Ask Tryke..." 
                className="w-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl py-3 pl-4 pr-12 outline-none focus:border-cyan-500 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500"
              />
              <button 
                type="submit" 
                disabled={isLoading || !input.trim()}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-white bg-cyan-600 rounded-lg hover:bg-cyan-500 disabled:opacity-50 disabled:hover:bg-cyan-600 transition-colors"
              >
                <Send size={16} />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
