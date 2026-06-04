# User-Bot Setup Checklist ✅

Use this checklist to set up the User-Bot mode step by step.

## Pre-Installation

- [ ] Project is running successfully in Bot API mode (optional, but recommended for testing)
- [ ] Supabase database is configured and accessible
- [ ] Node.js and npm are installed
- [ ] You have access to your Telegram account

---

## Step 1: Install Dependencies

- [ ] Run: `npm install telegram@2.24.14 input@1.0.1`
- [ ] Verify installation: `npm list telegram`
- [ ] Check for errors in installation output

**If installation fails with ECONNRESET:**
```bash
npm config set registry https://registry.npmmirror.com/
npm install telegram@2.24.14 input@1.0.1
npm config set registry https://registry.npmjs.org/
```

---

## Step 2: Get Telegram API Credentials

- [ ] Visit: https://my.telegram.org/auth
- [ ] Log in with your phone number
- [ ] Navigate to "API development tools"
- [ ] Create a new application with:
  - [ ] App title: (e.g., "Proxy Bot")
  - [ ] Short name: (e.g., "proxybot")
  - [ ] Platform: Other
- [ ] **Copy and save securely:**
  - [ ] `api_id` (number, e.g., 12345678)
  - [ ] `api_hash` (string, e.g., "abc123...")
- [ ] ⚠️ **Keep these credentials SECRET!**

---

## Step 3: Generate Session String

- [ ] Edit `scripts/generate-session.js`:
  - [ ] Update `API_ID` with your api_id
  - [ ] Update `API_HASH` with your api_hash
  - [ ] Update `PHONE_NUMBER` with your phone (e.g., "+1234567890")
- [ ] Run: `npm run generate-session`
- [ ] Enter the code you receive in Telegram
- [ ] If 2FA enabled: Enter your 2FA password
- [ ] **Copy the generated session string**
- [ ] Save it securely (treat like a password!)

**Expected output:**
```
✅ Successfully authenticated!
📋 Your session string:
────────────────────────────────────────────────────────────────────────────────
<LONG_BASE64_STRING>
────────────────────────────────────────────────────────────────────────────────
```

---

## Step 4: Apply Database Migration

### Option A: Supabase Dashboard (Recommended)
- [ ] Open your Supabase project dashboard
- [ ] Go to SQL Editor
- [ ] Paste and run this SQL:
```sql
ALTER TABLE bot_config 
ADD COLUMN IF NOT EXISTS user_api_id integer,
ADD COLUMN IF NOT EXISTS user_api_hash text,
ADD COLUMN IF NOT EXISTS user_phone_number text,
ADD COLUMN IF NOT EXISTS user_session_string text,
ADD COLUMN IF NOT EXISTS use_userbot boolean DEFAULT false;
```
- [ ] Verify no errors in execution

### Option B: Supabase CLI
- [ ] Run: `supabase db push`
- [ ] Verify migration applied successfully

---

## Step 5: Configure Bot

- [ ] Open your API client (Postman, curl, or frontend)
- [ ] Send configuration update:

```http
POST http://localhost:3000/api/config
Content-Type: application/json

{
  "use_userbot": true,
  "user_api_id": YOUR_API_ID,
  "user_api_hash": "YOUR_API_HASH",
  "user_phone_number": "+YOUR_PHONE_NUMBER",
  "user_session_string": "YOUR_GENERATED_SESSION_STRING",
  "target_channel_id": "@your_target_channel_username"
}
```

- [ ] Replace placeholders with your actual values
- [ ] Verify response shows updated config
- [ ] **Double-check phone number includes country code with `+`**

---

## Step 6: Add Source Channels

For each channel you want to monitor:

- [ ] Send request:
```http
POST http://localhost:3000/api/channels
Content-Type: application/json

{
  "username": "source_channel_username"
}
```
- [ ] Remove `@` from username if present (e.g., use "channel" not "@channel")
- [ ] Verify channel added successfully
- [ ] Repeat for all source channels

**Test with one channel first!**

---

## Step 7: Start the Bot

- [ ] Send request:
```http
POST http://localhost:3000/api/bot/start
```
- [ ] Verify response: `{ "success": true, "message": "Bot started successfully" }`
- [ ] Check server console for startup messages

---

## Step 8: Verify Bot is Running

- [ ] Check status endpoint:
```http
GET http://localhost:3000/api/status
```
- [ ] Verify `isRunning: true`

- [ ] Check logs:
```http
GET http://localhost:3000/api/logs?limit=20
```

- [ ] Look for these success messages:
  - [ ] ✅ "User-bot started and listening to channels"
  - [ ] ✅ "Joined channel: @channel_username" (for each source channel)

---

## Step 9: Test Extraction

### Option A: Test with Existing Post
- [ ] Open one of your source channels
- [ ] Find a post with hyperlinked proxies
- [ ] Wait a few seconds
- [ ] Check logs for extraction message:
  - [ ] "User-bot extracted X proxy link(s) from entities"
  - [ ] "Forwarded X config(s)"
- [ ] Check your target channel for forwarded proxies

### Option B: Create Test Post
- [ ] Create a test message in a channel you control
- [ ] Add hyperlinked text (format: display text with hidden URL)
- [ ] Post it
- [ ] Follow Option A verification steps

---

## Step 10: Monitor and Verify

- [ ] Keep logs open: `GET /api/logs` (refresh periodically)
- [ ] Monitor for errors
- [ ] Verify proxies are forwarded to target channel
- [ ] Check that custom template is applied correctly
- [ ] Verify no duplicate forwarding (same post shouldn't appear twice)

---

## Troubleshooting Checklist

### Bot Won't Start
- [ ] Check all credentials are correct
- [ ] Verify phone number format: `+1234567890`
- [ ] Confirm session string is valid
- [ ] Check database migration was applied
- [ ] Review server console for error details
- [ ] Check logs: `GET /api/logs`

### No Messages Extracted
- [ ] Verify source channels are added and active
- [ ] Check bot joined channels (look for "Joined channel" in logs)
- [ ] Confirm posts contain `text_link` entities (hyperlinked text)
- [ ] Test with a simple text proxy first (fallback extraction)
- [ ] Verify channel usernames are correct

### Session Errors
- [ ] Regenerate session string
- [ ] Check API credentials are correct
- [ ] Verify phone number can receive Telegram codes
- [ ] Try clearing `user_session_string` and regenerating

### Installation Issues
- [ ] Check npm registry configuration
- [ ] Try alternative registry (see Step 1)
- [ ] Verify Node.js version is compatible
- [ ] Check for network/proxy issues

---

## Success Criteria

Your setup is successful when:

- ✅ Bot starts without errors
- ✅ Bot joins all source channels automatically
- ✅ Bot extracts proxies from hyperlinked text
- ✅ Proxies are forwarded to target channel
- ✅ Custom template is applied correctly
- ✅ No duplicate messages
- ✅ Logs show successful extraction messages

---

## Post-Setup

### Security
- [ ] Remove API credentials from any test files
- [ ] Add `.env` to `.gitignore` if using environment variables
- [ ] Never commit `user_session_string` to git
- [ ] Store credentials securely

### Monitoring
- [ ] Set up log monitoring
- [ ] Check bot status regularly
- [ ] Monitor for errors in logs
- [ ] Verify forwarding is working as expected

### Optimization
- [ ] Adjust scrape interval if needed
- [ ] Customize proxy template
- [ ] Configure signature and hyperlink text
- [ ] Add more source channels as needed

---

## Switch Back to Bot API Mode

If you need to revert to Bot API mode:

- [ ] Update config:
```http
POST /api/config
{
  "use_userbot": false,
  "bot_token": "your_bot_token"
}
```
- [ ] Restart bot: `POST /api/bot/stop` then `POST /api/bot/start`
- [ ] Verify bot is using Bot API mode

---

## Quick Reference Commands

```bash
# Install dependencies
npm install telegram@2.24.14 input@1.0.1

# Generate session
npm run generate-session

# Start development server
npm run dev:full

# Check logs (via API)
curl http://localhost:3000/api/logs

# Start bot (via API)
curl -X POST http://localhost:3000/api/bot/start

# Check status (via API)
curl http://localhost:3000/api/status
```

---

## Need Help?

1. **Check documentation:**
   - `README_USERBOT.md` - Overview
   - `QUICK_START_USERBOT.md` - Quick reference
   - `USER_BOT_SETUP_GUIDE.md` - Detailed guide
   - `IMPLEMENTATION_SUMMARY.md` - Technical details

2. **Review logs:** `GET /api/logs?limit=100`

3. **Check database health:** `GET /api/debug/health`

4. **Verify configuration:** `GET /api/config`

---

**Congratulations! 🎉**

Once all items are checked, your User-Bot is ready to extract hyperlinked proxies without admin permissions!
