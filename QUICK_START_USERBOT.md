# Quick Start: User-Bot Mode

## Step 1: Install Dependencies

```bash
npm install telegram@2.24.14 input@1.0.1
```

## Step 2: Get Telegram API Credentials

1. Visit: https://my.telegram.org/auth
2. Log in with your phone number
3. Go to "API development tools"
4. Create an app and note down:
   - `api_id` (number)
   - `api_hash` (string)

## Step 3: Generate Session String

Edit `scripts/generate-session.js` with your credentials, then run:

```bash
npm run generate-session
```

Follow the prompts and copy the session string.

## Step 4: Apply Database Migration

Run this SQL in your Supabase SQL Editor:

```sql
ALTER TABLE bot_config 
ADD COLUMN IF NOT EXISTS user_api_id integer,
ADD COLUMN IF NOT EXISTS user_api_hash text,
ADD COLUMN IF NOT EXISTS user_phone_number text,
ADD COLUMN IF NOT EXISTS user_session_string text,
ADD COLUMN IF NOT EXISTS use_userbot boolean DEFAULT false;
```

## Step 5: Configure the Bot

Update via API (use Postman, curl, or your frontend):

```bash
POST http://localhost:3000/api/config
Content-Type: application/json

{
  "use_userbot": true,
  "user_api_id": 12345678,
  "user_api_hash": "your_api_hash",
  "user_phone_number": "+1234567890",
  "user_session_string": "paste_generated_session_string_here",
  "target_channel_id": "@your_target_channel"
}
```

## Step 6: Add Source Channels

```bash
POST http://localhost:3000/api/channels
Content-Type: application/json

{
  "username": "source_channel_username"
}
```

No admin permissions needed! 🎉

## Step 7: Start the Bot

```bash
POST http://localhost:3000/api/bot/start
```

## Step 8: Monitor Logs

```bash
GET http://localhost:3000/api/logs
```

Watch for messages like:
- "User-bot started and listening to channels"
- "Joined channel: @username"
- "User-bot extracted X proxy link(s) from entities"

## Done! 🚀

Your bot is now listening to channels as a regular user and extracting hyperlinked proxies from post captions!

## Troubleshooting

### Network Error During Install
If you get `ECONNRESET` when installing packages, try:
```bash
npm config set registry https://registry.npmmirror.com/
npm install telegram@2.24.14 input@1.0.1
npm config set registry https://registry.npmjs.org/
```

### Session Generation Fails
- Make sure your API credentials are correct
- Check that your phone number includes the country code with `+`
- Verify you can receive Telegram codes on that number

### Bot Doesn't Extract Links
- Verify the source channel is added and active
- Check that the post contains `text_link` entities (hyperlinked text)
- Look at the logs for extraction messages
- Ensure the bot joined the channel (check logs for "Joined channel")

## Switch Back to Bot API Mode

If you need to switch back to Bot API mode:

```bash
POST http://localhost:3000/api/config
{
  "use_userbot": false,
  "bot_token": "your_bot_token"
}
```

Then restart the bot.
