export interface BotConfig {
  id: string;
  bot_token: string | null;
  target_channel_id: string | null;
  channel_signature: string | null;
  custom_proxy_template: string | null;
  hyperlink_text: string | null;
  scrape_interval: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SourceChannel {
  id: string;
  username: string;
  is_active: boolean;
  last_scraped_at: string | null;
  created_at: string;
}

export interface ProcessedPost {
  id: string;
  post_id: string;
  channel_username: string;
  proxy_link: string;
  forwarded_at: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  stage: 'scrape' | 'post' | 'system';
  level: 'info' | 'success' | 'error';
  message: string;
  channel_username: string | null;
  created_at: string;
}

export interface SystemStatus {
  isRunning: boolean;
  isConfigured: boolean;
  hasChannels: boolean;
  hasTemplate: boolean;
}

export interface Stats {
  totalChannels: number;
  activeChannels: number;
  totalForwarded: number;
}
