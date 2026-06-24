import { supabase } from './supabase';

/**
 * ERP Onboarding Implementation Tracker
 * Supabase Database Blueprint Schema Setup DDL
 */
export const DDL_STATEMENTS = `
-- 1. gappify_statuses
CREATE TABLE IF NOT EXISTS public.gappify_statuses (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL,
    color TEXT NOT NULL
);

-- 2. gappify_customers
CREATE TABLE IF NOT EXISTS public.gappify_customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    domain TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. gappify_users
CREATE TABLE IF NOT EXISTS public.gappify_users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    customer_id TEXT REFERENCES public.gappify_customers(id) ON DELETE SET NULL
);

-- 4. gappify_action_items
CREATE TABLE IF NOT EXISTS public.gappify_action_items (
    id TEXT PRIMARY KEY,
    customer_id TEXT NOT NULL REFERENCES public.gappify_customers(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT REFERENCES public.gappify_statuses(id) ON DELETE SET NULL,
    priority TEXT NOT NULL,
    owner_name TEXT,
    owner_email TEXT,
    deadline DATE,
    jira_link TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. gappify_action_history
CREATE TABLE IF NOT EXISTS public.gappify_action_history (
    id TEXT PRIMARY KEY,
    action_id TEXT NOT NULL REFERENCES public.gappify_action_items(id) ON DELETE CASCADE,
    user_email TEXT NOT NULL,
    action_type TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 6. gappify_comments
CREATE TABLE IF NOT EXISTS public.gappify_comments (
    id TEXT PRIMARY KEY,
    action_id TEXT NOT NULL REFERENCES public.gappify_action_items(id) ON DELETE CASCADE,
    user_email TEXT NOT NULL,
    user_name TEXT NOT NULL,
    comment TEXT NOT NULL,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 7. gappify_audit_logs
CREATE TABLE IF NOT EXISTS public.gappify_audit_logs (
    id TEXT PRIMARY KEY,
    user_email TEXT NOT NULL,
    action_type TEXT NOT NULL,
    details TEXT,
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- 8. gappify_notifications
CREATE TABLE IF NOT EXISTS public.gappify_notifications (
    id TEXT PRIMARY KEY,
    action_id TEXT REFERENCES public.gappify_action_items(id) ON DELETE CASCADE,
    type TEXT NOT NULL, -- 'email' | 'gchat'
    recipient TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'sent',
    timestamp TIMESTAMPTZ DEFAULT NOW()
);

-- Seed Initial Default Data
INSERT INTO public.gappify_statuses (id, label, color) VALUES
('not_started', 'Not Started', '#64748B'),
('in_progress', 'In Progress', '#06B6D4'),
('on_hold', 'On Hold', '#F59E0B'),
('completed', 'Completed', '#10B981'),
('blocked', 'Blocked', '#EF4444')
ON CONFLICT (id) DO UPDATE SET 
  label = EXCLUDED.label,
  color = EXCLUDED.color;
`;

/**
 * Bootsrap/Run DDL Statements on Supabase
 * Standard practice for clients without direct SQL API is running through SQL RPC functions,
 * or using this function as a guide for copy-pasting the schema directly into the SQL Editor.
 */
export async function runBootstrap() {
  console.log('Initiating database table structure bootstrap on Supabase...');
  try {
    // Attempt to invoke a SQL-execution RPC if configured in Supabase.
    // To allow arbitrary SQL from client, one can create a postgres function:
    // CREATE OR REPLACE FUNCTION exec_sql(sql_query text) RETURNS void LANGUAGE plpgsql AS $$ BEGIN EXECUTE sql_query; END; $$;
    const { error } = await supabase.rpc('exec_sql', { sql_query: DDL_STATEMENTS });
    
    if (error) {
      console.warn('Direct execution failed (exec_sql RPC function might not be defined).', error.message);
      return {
        success: false,
        error: error.message,
        sql: DDL_STATEMENTS,
        message: 'The direct remote bootstrap failed because the custom exec_sql RPC function was not configured. Please use the sql statement output below to manually initialize your Supabase tables.'
      };
    }
    
    return {
      success: true,
      sql: DDL_STATEMENTS,
      message: 'Database tables successfully bootstrapped on Supabase!'
    };
  } catch (err: any) {
    console.error('Bootstrap function caught an error:', err);
    return {
      success: false,
      error: err.message || err,
      sql: DDL_STATEMENTS,
      message: 'Failed to run bootstrap query automatically. Please copy-paste the SQL statement manually.'
    };
  }
}
