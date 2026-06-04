import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';

if (!supabaseUrl || !supabaseKey) {
  console.error('Missing Supabase environment variables');
  console.error('VITE_SUPABASE_URL:', supabaseUrl || 'undefined');
  console.error('VITE_SUPABASE_ANON_KEY:', supabaseKey ? 'defined' : 'undefined');
}

export const supabase = createClient(supabaseUrl, supabaseKey);

export type BotConfig = {
  id: string;
  bot_token: string | null;
  target_channel_id: string | null;
  channel_signature: string | null;
  custom_proxy_template: string | null;
  hyperlink_text: string | null;
  scrape_interval: number;
  is_active: boolean;
  // User-bot (MTProto) credentials
  user_api_id: number | null;
  user_api_hash: string | null;
  user_phone_number: string | null;
  user_session_string: string | null;
  use_userbot: boolean; // Toggle between bot API and user-bot
  created_at: string;
  updated_at: string;
};

export type SourceChannel = {
  id: string;
  username: string;
  is_active: boolean;
  last_scraped_at: string | null;
  created_at: string;
};

export type ProcessedPost = {
  id: string;
  post_id: string;
  channel_username: string;
  proxy_link: string;
  forwarded_at: string;
  created_at: string;
};

export type ActivityLog = {
  id: string;
  stage: 'scrape' | 'post' | 'system';
  level: 'info' | 'success' | 'error';
  message: string;
  channel_username: string | null;
  created_at: string;
};

const CREATE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS bot_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_token text,
  target_channel_id text,
  channel_signature text,
  custom_proxy_template text DEFAULT '{{proxy_link}}\n\n{{signature}}',
  scrape_interval integer DEFAULT 60,
  is_active boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS source_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  is_active boolean DEFAULT true,
  last_scraped_at timestamptz,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS processed_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id text UNIQUE NOT NULL,
  channel_username text NOT NULL,
  proxy_link text NOT NULL,
  forwarded_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage text NOT NULL,
  level text NOT NULL,
  message text NOT NULL,
  channel_username text,
  created_at timestamptz DEFAULT now()
);
`;

export async function initializeDatabase(): Promise<boolean> {
  try {
    console.log('Initializing database tables...');

    const { error: createError } = await supabase.rpc('exec_sql', { sql: CREATE_TABLES_SQL });

    if (createError) {
      console.log('RPC exec_sql not available, trying alternative approach...');
      const tableCheck = await supabase.from('bot_config').select('id').limit(1);
      if (tableCheck.error && tableCheck.error.code === '42P01') {
        console.error('Tables do not exist and cannot auto-create. Please run migrations.');
        console.error('Error details:', tableCheck.error);
        return false;
      }
    }

    const { data: existingConfig } = await supabase
      .from('bot_config')
      .select('id')
      .limit(1)
      .maybeSingle();

    if (!existingConfig) {
      console.log('Seeding default configuration...');
      const { error: insertError } = await supabase
        .from('bot_config')
        .insert({
          bot_token: null,
          target_channel_id: null,
          channel_signature: null,
          custom_proxy_template: '{{proxy_link}}\n\n{{signature}}',
          scrape_interval: 60,
          is_active: false,
        });

      if (insertError) {
        console.error('Error seeding default config:', insertError);
        return false;
      }
      console.log('Default configuration seeded successfully');
    }

    console.log('Database initialization complete');
    return true;
  } catch (error) {
    console.error('Database initialization failed:', error);
    return false;
  }
}

export async function repairDatabase(): Promise<{ success: boolean; message: string }> {
  try {
    console.log('Starting database repair...');

    const tables = ['bot_config', 'source_channels', 'processed_posts', 'activity_logs'];

    for (const table of tables) {
      const { error: dropError } = await supabase.rpc('exec_sql', {
        sql: `DROP TABLE IF EXISTS ${table} CASCADE;`
      });
      if (dropError) {
        console.log(`Could not drop table ${table}:`, dropError.message);
      }
    }

    await new Promise(resolve => setTimeout(resolve, 500));

    const { error: createError } = await supabase.rpc('exec_sql', { sql: CREATE_TABLES_SQL });
    if (createError) {
      return { success: false, message: `Failed to create tables: ${createError.message}` };
    }

    const { error: seedError } = await supabase
      .from('bot_config')
      .insert({
        bot_token: null,
        target_channel_id: null,
        channel_signature: null,
        custom_proxy_template: '{{proxy_link}}\n\n{{signature}}',
        hyperlink_text: null,
        scrape_interval: 60,
        is_active: false,
      });

    if (seedError) {
      return { success: false, message: `Failed to seed config: ${seedError.message}` };
    }

    return { success: true, message: 'Database repaired and seeded successfully' };
  } catch (error: any) {
    return { success: false, message: `Repair failed: ${error.message}` };
  }
}

export async function checkDatabaseHealth(): Promise<{
  healthy: boolean;
  tables: { name: string; exists: boolean; count?: number }[];
}> {
  const tables = ['bot_config', 'source_channels', 'processed_posts', 'activity_logs'];
  const results: { name: string; exists: boolean; count?: number }[] = [];

  let allHealthy = true;

  for (const table of tables) {
    try {
      const { count, error } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: true });

      if (error) {
        results.push({ name: table, exists: false });
        allHealthy = false;
      } else {
        results.push({ name: table, exists: true, count: count || 0 });
      }
    } catch (error) {
      results.push({ name: table, exists: false });
      allHealthy = false;
    }
  }

  return { healthy: allHealthy, tables: results };
}

export async function getConfig(): Promise<BotConfig | null> {
  try {
    const { data, error } = await supabase
      .from('bot_config')
      .select('*')
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('Error fetching config:', error);
      return null;
    }

    if (!data) {
      const { data: newConfig, error: insertError } = await supabase
        .from('bot_config')
        .insert({
          bot_token: null,
          target_channel_id: null,
          channel_signature: null,
          custom_proxy_template: '{{proxy_link}}\n\n{{signature}}',
          hyperlink_text: null,
          scrape_interval: 60,
          is_active: false,
        })
        .select()
        .single();

      if (insertError) {
        console.error('Error creating default config:', insertError);
        return null;
      }

      return newConfig;
    }

    return data;
  } catch (error) {
    console.error('getConfig failed:', error);
    return null;
  }
}

export async function updateConfig(updates: Partial<BotConfig>): Promise<BotConfig | null> {
  try {
    const existing = await getConfig();
    if (!existing?.id) {
      console.error('No existing config found for update');
      return null;
    }

    const { data, error } = await supabase
      .from('bot_config')
      .update(updates)
      .eq('id', existing.id)
      .select()
      .single();

    if (error) {
      console.error('Error updating config:', error);
      return null;
    }

    return data;
  } catch (error) {
    console.error('updateConfig failed:', error);
    return null;
  }
}

export async function getSourceChannels(): Promise<SourceChannel[]> {
  try {
    const { data, error } = await supabase
      .from('source_channels')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching source channels:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('getSourceChannels failed:', error);
    return [];
  }
}

export async function addSourceChannel(username: string): Promise<SourceChannel | null> {
  try {
    const { data, error } = await supabase
      .from('source_channels')
      .insert({ username })
      .select()
      .single();

    if (error) {
      console.error('Error adding source channel:', error);
      return null;
    }

    return data;
  } catch (error) {
    console.error('addSourceChannel failed:', error);
    return null;
  }
}

export async function removeSourceChannel(id: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('source_channels')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Error removing source channel:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('removeSourceChannel failed:', error);
    return false;
  }
}

export async function isPostProcessed(postId: string): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from('processed_posts')
      .select('id')
      .eq('post_id', postId)
      .maybeSingle();

    if (error) {
      console.error('Error checking processed post:', error);
      return false;
    }

    return !!data;
  } catch (error) {
    console.error('isPostProcessed failed:', error);
    return false;
  }
}

export async function addProcessedPost(postId: string, channelUsername: string, proxyLink: string): Promise<boolean> {
  try {
    const { error } = await supabase
      .from('processed_posts')
      .insert({
        post_id: postId,
        channel_username: channelUsername,
        proxy_link: proxyLink,
      });

    if (error) {
      console.error('Error adding processed post:', error);
      return false;
    }

    return true;
  } catch (error) {
    console.error('addProcessedPost failed:', error);
    return false;
  }
}

export async function addActivityLog(
  stage: 'scrape' | 'post' | 'system',
  level: 'info' | 'success' | 'error',
  message: string,
  channelUsername?: string
): Promise<void> {
  try {
    const { error } = await supabase
      .from('activity_logs')
      .insert({
        stage,
        level,
        message,
        channel_username: channelUsername || null,
      });

    if (error) {
      console.error('Error adding activity log:', error);
    }
  } catch (error) {
    console.error('addActivityLog failed:', error);
  }
}

export async function getActivityLogs(limit: number = 100): Promise<ActivityLog[]> {
  try {
    const { data, error } = await supabase
      .from('activity_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching activity logs:', error);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('getActivityLogs failed:', error);
    return [];
  }
}

export async function updateChannelLastScraped(username: string): Promise<void> {
  try {
    const { error } = await supabase
      .from('source_channels')
      .update({ last_scraped_at: new Date().toISOString() })
      .eq('username', username);

    if (error) {
      console.error('Error updating channel last scraped:', error);
    }
  } catch (error) {
    console.error('updateChannelLastScraped failed:', error);
  }
}

export async function getStats(): Promise<{
  totalChannels: number;
  activeChannels: number;
  totalForwarded: number;
}> {
  try {
    const channels = await getSourceChannels();
    const totalChannels = channels.length;
    const activeChannels = channels.filter(c => c.is_active).length;

    const { count } = await supabase
      .from('processed_posts')
      .select('*', { count: 'exact', head: true });

    return {
      totalChannels,
      activeChannels,
      totalForwarded: count || 0,
    };
  } catch (error) {
    console.error('getStats failed:', error);
    return {
      totalChannels: 0,
      activeChannels: 0,
      totalForwarded: 0,
    };
  }
}
