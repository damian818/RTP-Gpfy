import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import { LogIn, ShieldCheck, Mail, ChartGantt } from 'lucide-react';
import { motion } from 'motion/react';

export function Login() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: {
            prompt: 'select_account',
          }
        }
      });
      if (error) throw error;
    } catch (err: any) {
      setError(err.message || 'Failed to initialize login');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Background Decor */}
      <div className="absolute top-0 left-0 w-full h-full pointer-events-none overflow-hidden">
        <div className="absolute -top-[10%] -left-[10%] w-[40%] h-[40%] bg-cyan-600/10 rounded-full blur-[120px]"></div>
        <div className="absolute -bottom-[10%] -right-[10%] w-[40%] h-[40%] bg-blue-600/10 rounded-full blur-[120px]"></div>
      </div>

      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 shadow-2xl relative z-10"
      >
        <div className="flex flex-col items-center text-center mb-10">
          <div className="w-16 h-16 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-2xl flex items-center justify-center shadow-xl shadow-cyan-500/20 mb-6 ring-1 ring-white/20">
            <ChartGantt className="text-white" size={36} />
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight mb-2 uppercase">Resource Tracker</h1>
          <p className="text-slate-400 text-sm">Sign in to access your organization's capacity management console.</p>
        </div>

        <div className="space-y-6">
          <div className="flex flex-col gap-4">
            <button 
              onClick={handleLogin}
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 bg-white text-slate-900 hover:bg-slate-100 py-3.5 rounded-xl font-black transition-all active:scale-[0.98] disabled:opacity-50"
            >
              <img src="https://www.google.com/favicon.ico" alt="Google" className="w-5 h-5" />
              Sign in with Google
            </button>
            <div className="flex items-center gap-3 py-2">
               <div className="h-px flex-1 bg-slate-800"></div>
               <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Workspace Restricted</span>
               <div className="h-px flex-1 bg-slate-800"></div>
            </div>
          </div>

          <div className="bg-slate-800/50 rounded-2xl p-4 border border-white/5 space-y-3">
             <div className="flex items-start gap-3">
                <ShieldCheck size={16} className="text-cyan-500 shrink-0 mt-0.5" />
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  <strong>Access Control:</strong> Authorized <strong>@gappify.com</strong> members and external onboarding client domains have access to relevant resource profiles.
                </p>
             </div>
             <div className="flex items-start gap-3 pt-2 border-t border-white/5">
                <Mail size={16} className="text-slate-500 shrink-0 mt-0.5" />
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  External client accounts will be securely restricted to their assigned onboarding tenant checklists.
                </p>
             </div>
          </div>

          {error && (
            <motion.div 
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-500 text-xs font-bold text-center"
            >
              {error}
            </motion.div>
          )}
        </div>
      </motion.div>

      <div className="mt-8 text-slate-500 font-bold text-[10px] uppercase tracking-[0.3em] flex items-center gap-2">
         <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></div>
         Secure Cloud Connection
      </div>
    </div>
  );
}
