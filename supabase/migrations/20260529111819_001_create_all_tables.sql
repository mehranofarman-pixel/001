/*
  # Initialize Telegram Proxy Bot Tables

  Creates all required tables for the Telegram Proxy Automation Bot:
  
  1. `bot_config` - Stores bot configuration (bot token, target channel, templates)
     - Single row table for global configuration
     - Contains proxy template with placeholders
  
  2. `source_channels` - List of channels to scrape for proxy links
     - Tracks last scrape time
     - Can be toggled active/inactive
  
  3. `processed_posts` - Deduplication table
     - Prevents re-posting same proxy links
     - Tracks channel and proxy link for each processed post
  
  4. `activity_logs` - Real-time activity monitoring
     - Records scrape, post, and system events
     - Supports info, success, and error levels
  
  5. Security
     - RLS is DISABLED on all tables for simplicity
     - All tables allow public access
*/

-- Bot configuration table
CREATE TABLE IF NOT EXISTS bot_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_token text,
  target_channel_id text,
  channel_signature text,
  custom_proxy_template text DEFAULT '{{proxy_link}}

{{signature}}',
  scrape_interval integer DEFAULT 60,
  is_active boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Source channels to scrape
CREATE TABLE IF NOT EXISTS source_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text UNIQUE NOT NULL,
  is_active boolean DEFAULT true,
  last_scraped_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Processed posts for deduplication
CREATE TABLE IF NOT EXISTS processed_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id text UNIQUE NOT NULL,
  channel_username text NOT NULL,
  proxy_link text NOT NULL,
  forwarded_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

-- Activity logs for real-time monitoring
CREATE TABLE IF NOT EXISTS activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stage text NOT NULL,
  level text NOT NULL,
  message text NOT NULL,
  channel_username text,
  created_at timestamptz DEFAULT now()
);

-- Disable RLS on all tables
ALTER TABLE bot_config DISABLE ROW LEVEL SECURITY;
ALTER TABLE source_channels DISABLE ROW LEVEL SECURITY;
ALTER TABLE processed_posts DISABLE ROW LEVEL SECURITY;
ALTER TABLE activity_logs DISABLE ROW LEVEL SECURITY;

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_source_channels_username ON source_channels(username);
CREATE INDEX IF NOT EXISTS idx_source_channels_active ON source_channels(is_active);
CREATE INDEX IF NOT EXISTS idx_processed_posts_post_id ON processed_posts(post_id);
CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON activity_logs(created_at DESC);

-- Insert default configuration if not exists
INSERT INTO bot_config (bot_token, target_channel_id, channel_signature, custom_proxy_template, scrape_interval, is_active)
SELECT null, null, null, '{{proxy_link}}

{{signature}}', 60, false
WHERE NOT EXISTS (SELECT 1 FROM bot_config LIMIT 1);
