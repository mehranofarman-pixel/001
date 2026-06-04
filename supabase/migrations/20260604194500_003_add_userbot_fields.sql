-- Add user-bot (MTProto) configuration fields to bot_config table
ALTER TABLE bot_config 
ADD COLUMN IF NOT EXISTS user_api_id integer,
ADD COLUMN IF NOT EXISTS user_api_hash text,
ADD COLUMN IF NOT EXISTS user_phone_number text,
ADD COLUMN IF NOT EXISTS user_session_string text,
ADD COLUMN IF NOT EXISTS use_userbot boolean DEFAULT false;

-- Add comment to document the new fields
COMMENT ON COLUMN bot_config.user_api_id IS 'Telegram API ID for MTProto user-bot authentication';
COMMENT ON COLUMN bot_config.user_api_hash IS 'Telegram API Hash for MTProto user-bot authentication';
COMMENT ON COLUMN bot_config.user_phone_number IS 'Phone number for user-bot login (with country code, e.g., +1234567890)';
COMMENT ON COLUMN bot_config.user_session_string IS 'Persisted session string to avoid re-authentication';
COMMENT ON COLUMN bot_config.use_userbot IS 'Toggle between Bot API (false) and User-Bot MTProto (true)';
