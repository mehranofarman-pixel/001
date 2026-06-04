/*
  # Add Hyperlink Text Configuration Field

  Adds a new field to store custom hyperlink text for proxy links.

  1. Changes
    - Add `hyperlink_text` column to `bot_config` table
    - Stores user's custom text for hyperlinking proxy URLs
    - Example: 'اتصال به پروکسی' (Connect to Proxy)
  
  2. Usage
    - When provided, proxy links are wrapped in HTML anchor tags
    - Format: <a href="PROXY_URL">USER_CUSTOM_TEXT</a>
    - Rendered as clickable inline text in Telegram
*/

ALTER TABLE bot_config 
ADD COLUMN IF NOT EXISTS hyperlink_text text;

COMMENT ON COLUMN bot_config.hyperlink_text IS 'Custom text for hyperlinking proxy URLs in Telegram messages';
