# User-Bot (MTProto) Setup Guide

## Overview

The bot now supports **User-Bot mode** using the Telegram MTProto API. This allows you to listen to any public channel as a regular user/subscriber, without needing admin permissions.

## Prerequisites

### 1. Install Required Package

First, install the Telegram client library:

```bash
npm install telegram@2.24.14
```

### 2. Get Your Telegram API Credentials

You need to obtain API credentials from Telegram:

1. **Visit**: https://my.telegram.org/auth
2. **Log in** with your phone number
3. Go to **"API development tools"**
4. Create a new application (if you haven't already):
   - **App title**: Any name (e.g., "Proxy Bot")
   - **Short name**: Any short identifier (e.g., "proxybot")
   - **Platform**: Other
   - **Description**: Optional
5. **Copy these values**:
   - `api_id` (numeric, e.g., 12345678)
   - `api_hash` (string, e.g., "0123456789abcdef0123456789abcdef")

⚠️ **Keep these credentials SECRET** - treat them like passwords!

## Configuration

### Database Migration

Run the SQL migration to add user-bot fields to your database:

```sql
-- Run this in your Supabase SQL Editor or via migration
ALTER TABLE bot_config 
ADD COLUMN IF NOT EXISTS user_api_id integer,
ADD COLUMN IF NOT EXISTS user_api_hash text,
ADD COLUMN IF NOT EXISTS user_phone_number text,
ADD COLUMN IF NOT EXISTS user_session_string text,
ADD COLUMN IF NOT EXISTS use_userbot boolean DEFAULT false;
```

Or apply the migration file:
```bash
# If using Supabase CLI
supabase db push
```

### Configuration via API

Update your bot configuration with user-bot credentials:

```bash
POST /api/config
Content-Type: application/json

{
  "use_userbot": true,
  "user_api_id": 12345678,
  "user_api_hash": "your_api_hash_here",
  "user_phone_number": "+1234567890",
  "target_channel_id": "@your_target_channel"
}
```

**Important**:
- `user_phone_number` must include country code with `+` (e.g., `+1234567890`)
- `target_channel_id` is where proxies will be forwarded (can be a channel you own)
- Set `use_userbot: true` to use MTProto, or `false` to use Bot API

## First-Time Authentication

### Initial Login Flow

The **first time** you start the user-bot, you'll need to authenticate:

1. Start the bot via API:
```bash
POST /api/bot/start
```

2. **Check your Telegram app** - you'll receive a login code
3. The bot will need this code to complete authentication

⚠️ **Current Implementation Note**: 
The current version throws an error for phone code input. You have two options:

#### Option A: Manual Session Generation (Recommended)

Create a temporary script to generate a session string:

```javascript
// generate-session.js
const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const input = require('input'); // npm install input

const apiId = 12345678; // Your API ID
const apiHash = "your_api_hash"; // Your API Hash
const phoneNumber = "+1234567890"; // Your phone number

(async () => {
  const client = new TelegramClient(new StringSession(''), apiId, apiHash, {
    connectionRetries: 5,
  });

  await client.start({
    phoneNumber: async () => phoneNumber,
    password: async () => await input.text('2FA Password (if enabled): '),
    phoneCode: async () => await input.text('Enter the code you received: '),
    onError: (err) => console.error(err),
  });

  console.log('Session String:', client.session.save());
  await client.disconnect();
})();
```

Run it:
```bash
node generate-session.js
```

Then update your config with the session string:
```bash
POST /api/config
{
  "user_session_string": "YOUR_GENERATED_SESSION_STRING"
}
```

#### Option B: Update the Code (Advanced)

Modify `server/user-bot-client.ts` to accept interactive input or implement a callback system for the UI.

### Session Persistence

Once authenticated, the bot automatically saves the **session string** to the database. On subsequent starts, it will use this saved session and won't need the phone code again.

## How It Works

### Message Flow

1. **User-bot connects** using your Telegram account credentials
2. **Automatically joins** all active source channels from your channel list
3. **Listens for new messages** in real-time
4. **Extracts proxy links** from:
   - `message.entities` (for text messages)
   - `message.caption_entities` (for media posts)
   - Hidden URLs in `text_link` entities
   - Fallback to regex-based text extraction
5. **Forwards proxies** to your target channel using custom template
6. **Marks posts as processed** to avoid duplicates

### Entity Extraction

The user-bot specifically looks for `MessageEntityTextUrl` entities, which contain:
- Display text (e.g., "پروکسی")
- Hidden URL (e.g., "tg://proxy?server=...")

This allows extraction of proxies that are embedded as hyperlinks in post captions.

## API Endpoints

### Start User-Bot
```bash
POST /api/bot/start
```

### Stop User-Bot
```bash
POST /api/bot/stop
```

### Join Channel (User-Bot)
```bash
POST /api/userbot/join-channel
{
  "username": "channel_username"
}
```

### Leave Channel (User-Bot)
```bash
POST /api/userbot/leave-channel
{
  "username": "channel_username"
}
```

### Get User-Bot Info
```bash
GET /api/userbot/info
```

Returns:
```json
{
  "phoneNumber": "+1234567890",
  "username": "your_telegram_username"
}
```

## Advantages Over Bot API

| Feature | Bot API | User-Bot (MTProto) |
|---------|---------|-------------------|
| **Admin Permission Required** | ✅ Yes | ❌ No |
| **Listen to Public Channels** | ❌ No | ✅ Yes |
| **Extract Text Link Entities** | ✅ Yes* | ✅ Yes |
| **Rate Limits** | Higher | Lower |
| **Session Persistence** | N/A | ✅ Yes |

*Bot API requires bot to be admin to receive messages

## Security Considerations

### Protect Your Credentials

- **Never commit** `user_api_id`, `user_api_hash`, or `user_session_string` to version control
- **Use environment variables** or secure storage for credentials
- **Session strings** are equivalent to your login - protect them like passwords

### Recommended: Environment Variables

```bash
# .env file (add to .gitignore!)
USER_API_ID=12345678
USER_API_HASH=your_api_hash_here
USER_PHONE_NUMBER=+1234567890
```

Then update your config loading logic to read from environment variables.

## Troubleshooting

### "Phone code required" Error
- Generate a session string manually (see Option A above)
- Or implement interactive input in the code

### "2FA password required" Error
- Your account has Two-Factor Authentication enabled
- Modify the `password` callback to accept input
- Or generate session string with 2FA password

### "Failed to start user-bot"
- Check that `telegram` package is installed: `npm list telegram`
- Verify API credentials are correct
- Check activity logs for detailed error messages

### "User-bot not running" when getting info
- Ensure `use_userbot: true` in config
- Start the bot first via `/api/bot/start`
- Check that credentials are configured

### Network/Connection Issues
- User-bot uses MTProto protocol (different from Bot API)
- May require different proxy settings than HTTP
- Check firewall rules for outbound connections

## Backward Compatibility

The implementation maintains **full backward compatibility**:

- ✅ Bot API mode still works (set `use_userbot: false`)
- ✅ Web scraping fallback remains functional
- ✅ Text-based proxy extraction works as before
- ✅ All existing configurations are preserved
- ✅ No breaking changes to database schema (only additions)

## Testing

1. **Configure** user-bot credentials via `/api/config`
2. **Add source channels** via `/api/channels` (no admin permission needed!)
3. **Start the bot** via `/api/bot/start`
4. **Monitor logs** via `/api/logs` to see real-time extraction
5. **Post a message** with hyperlinked proxies in a source channel
6. **Check target channel** to verify forwarding

## Files Modified

- `server/user-bot-client.ts` - New MTProto client implementation
- `server/bot-engine.ts` - Integrated user-bot with bot API
- `server/database.ts` - Added user-bot config fields
- `server/routes.ts` - Added user-bot management endpoints
- `supabase/migrations/003_add_userbot_fields.sql` - Database migration

## Next Steps

1. Install the `telegram` package
2. Get your API credentials from my.telegram.org
3. Generate a session string (if needed)
4. Update configuration via API
5. Start the bot and monitor logs!
