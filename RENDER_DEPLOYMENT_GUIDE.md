# Render Deployment Guide for User-Bot 🚀

## Overview

This guide covers deploying your Telegram Proxy Bot with User-Bot (MTProto) support to Render's cloud platform.

## Prerequisites

- [ ] Render account (free tier works)
- [ ] Supabase database configured
- [ ] Telegram API credentials (`api_id`, `api_hash`)
- [ ] **Session string generated locally** (critical!)

---

## Part 1: Generate Session String Locally

⚠️ **CRITICAL**: Render is a headless environment. You **MUST** generate the session string on your local machine first.

### Step 1.1: Install Dependencies Locally
```bash
npm install telegram@2.24.14 input@1.0.1
```

### Step 1.2: Edit Session Generator
Edit `scripts/generate-session.js`:
```javascript
const API_ID = 12345678; // Your real API ID
const API_HASH = 'your_real_api_hash'; // Your real API Hash
const PHONE_NUMBER = '+1234567890'; // Your real phone number
```

### Step 1.3: Generate Session
```bash
npm run generate-session
```

**Expected Output:**
```
🔐 Telegram User-Bot Session Generator
📱 Connecting to Telegram...
💬 Enter the code you received in Telegram: 12345

✅ Successfully authenticated!
📋 Your session string:
────────────────────────────────────────────────────────────────────────────────
1AgAOMTQ5LjE1NC4xNjcuNTEBuwVyZnVsbG5hbWUAAABB...
────────────────────────────────────────────────────────────────────────────────
```

### Step 1.4: Save Session String Securely
Copy the entire session string. You'll need it for Render environment variables.

⚠️ **TREAT THIS LIKE A PASSWORD** - Anyone with this string can access your Telegram account!

---

## Part 2: Prepare Supabase

### Step 2.1: Apply Database Migration
Run this SQL in your Supabase SQL Editor:

```sql
ALTER TABLE bot_config 
ADD COLUMN IF NOT EXISTS user_api_id integer,
ADD COLUMN IF NOT EXISTS user_api_hash text,
ADD COLUMN IF NOT EXISTS user_phone_number text,
ADD COLUMN IF NOT EXISTS user_session_string text,
ADD COLUMN IF NOT EXISTS use_userbot boolean DEFAULT false;
```

### Step 2.2: Configure Bot via API
Use your local development server or curl:

```bash
POST http://localhost:3000/api/config
Content-Type: application/json

{
  "use_userbot": true,
  "user_api_id": 12345678,
  "user_api_hash": "your_api_hash",
  "user_phone_number": "+1234567890",
  "user_session_string": "YOUR_GENERATED_SESSION_STRING_HERE",
  "target_channel_id": "@your_target_channel",
  "custom_proxy_template": "{{proxy_link}}\n\n{{signature}}",
  "channel_signature": "Your signature here"
}
```

This stores the session string in your Supabase database, so Render can retrieve it.

---

## Part 3: Deploy to Render

### Step 3.1: Create New Web Service

1. Go to https://render.com/dashboard
2. Click **"New +"** → **"Web Service"**
3. Connect your GitHub repository (or use Render's GitLab/Bitbucket)

### Step 3.2: Configure Build Settings

**General Settings:**
- **Name**: `telegram-proxy-bot` (or your choice)
- **Region**: Choose closest to your target audience
- **Branch**: `main` (or your default branch)
- **Root Directory**: Leave empty (unless monorepo)

**Build Settings:**
- **Runtime**: `Node`
- **Build Command**: 
  ```bash
  npm install && npm run build
  ```
- **Start Command**:
  ```bash
  npm start
  ```

### Step 3.3: Set Environment Variables

Click **"Environment"** and add these variables:

| Key | Value | Notes |
|-----|-------|-------|
| `NODE_ENV` | `production` | **Required** - Enables production mode |
| `RENDER` | `true` | **Required** - Tells bot it's on Render |
| `VITE_SUPABASE_URL` | `https://xxx.supabase.co` | Your Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | `eyJhb...` | Your Supabase anon key |
| `PORT` | `3000` | Port for Express server |

**Optional but Recommended:**
| Key | Value | Notes |
|-----|-------|-------|
| `USER_API_ID` | `12345678` | Fallback if not in DB |
| `USER_API_HASH` | `your_hash` | Fallback if not in DB |
| `USER_PHONE_NUMBER` | `+1234567890` | Fallback if not in DB |

⚠️ **DO NOT** add `USER_SESSION_STRING` as env var - keep it in Supabase for security!

### Step 3.4: Deploy

Click **"Create Web Service"**

Render will:
1. Clone your repository
2. Run `npm install && npm run build`
3. Start the server with `npm start`
4. Assign a public URL: `https://your-app.onrender.com`

---

## Part 4: Verify Deployment

### Step 4.1: Check Build Logs
Monitor the **Logs** tab for:
```
✅ Database initialization complete
✅ Server running on port 3000
```

### Step 4.2: Test API Endpoint
```bash
curl https://your-app.onrender.com/api/status
```

Expected Response:
```json
{
  "isRunning": false,
  "isConfigured": true,
  "hasChannels": true,
  "hasTemplate": true
}
```

### Step 4.3: Start the Bot
```bash
POST https://your-app.onrender.com/api/bot/start
```

Expected Response:
```json
{
  "success": true,
  "message": "Bot started successfully"
}
```

### Step 4.4: Check Logs
```bash
GET https://your-app.onrender.com/api/logs?limit=20
```

Look for:
```
✅ "User-bot started and listening to channels"
✅ "Joined channel: @channel_name"
```

---

## Part 5: Production Safety Features

### Session String Validation
The bot **will not** prompt for phone codes in production:

```typescript
if (isProduction && !config.sessionString) {
  throw new Error('User-Bot Session missing. Please run npm run generate-session locally first.');
}
```

### Environment Detection
```typescript
const isProduction = 
  process.env.NODE_ENV === 'production' || 
  process.env.RENDER === 'true';
```

### No Interactive Prompts
All `input` prompts are disabled in production mode:
```typescript
phoneCode: async () => {
  if (isProduction) {
    throw new Error('Cannot request phone code in production.');
  }
  // Development fallback
}
```

---

## Troubleshooting

### Issue: "User-Bot Session missing"

**Cause:** No session string in database

**Solution:**
1. Run `npm run generate-session` locally
2. Update config via API with session string
3. Redeploy or restart Render service

### Issue: "Cannot request phone code in production"

**Cause:** Trying to authenticate without session string in production

**Solution:**
- Generate session string locally (see Part 1)
- Store in Supabase database
- Ensure `RENDER=true` or `NODE_ENV=production` env var is set

### Issue: Build Fails on Render

**Possible Causes:**
1. Missing `package.json` scripts
2. TypeScript compilation errors
3. Missing dependencies

**Check:**
```bash
# Locally test the build
npm run build
```

**Common Fix:**
Ensure `package.json` has:
```json
{
  "scripts": {
    "build": "tsc && vite build",
    "start": "npm run build && node dist-server/index.js"
  }
}
```

### Issue: Bot Starts but Doesn't Extract Proxies

**Check:**
1. Session string is valid (re-generate if expired)
2. Source channels are added and active
3. Bot successfully joined channels (check logs)
4. Posts contain valid proxy formats

**Debug:**
```bash
GET https://your-app.onrender.com/api/logs?limit=50
```

Look for extraction or join errors.

### Issue: Render Service Sleeps (Free Tier)

**Cause:** Free tier services sleep after 15 minutes of inactivity

**Solutions:**
1. **Upgrade to Paid Plan** ($7/month) - no sleep
2. **Use Cron Job** - Ping your service every 14 minutes:
   ```bash
   curl https://your-app.onrender.com/api/status
   ```
3. **Use UptimeRobot** - Free service to ping every 5 minutes

### Issue: Session Expires

**Symptoms:**
- Bot stops extracting after days/weeks
- Logs show "AUTH_KEY_UNREGISTERED"

**Solution:**
1. Generate new session string locally
2. Update database:
   ```bash
   POST https://your-app.onrender.com/api/config
   {
     "user_session_string": "NEW_SESSION_STRING"
   }
   ```
3. Restart bot:
   ```bash
   POST https://your-app.onrender.com/api/bot/stop
   POST https://your-app.onrender.com/api/bot/start
   ```

---

## Security Best Practices

### 1. Environment Variables
- ✅ Use Render's environment variables for secrets
- ✅ Never commit `.env` files to Git
- ✅ Use Supabase database for session string (encrypted at rest)

### 2. Session String Protection
- ❌ **NEVER** log session strings
- ❌ **NEVER** expose via API endpoints
- ❌ **NEVER** commit to GitHub
- ✅ Store only in Supabase database
- ✅ Rotate periodically (re-generate)

### 3. API Keys
- ✅ Store `api_hash` as environment variable
- ✅ Restrict Supabase API keys (enable RLS)
- ✅ Use Telegram API rate limits

### 4. Network Security
- ✅ Use HTTPS for all API calls
- ✅ Validate webhook signatures (if using webhooks)
- ✅ Implement rate limiting on your endpoints

---

## Monitoring & Maintenance

### Health Checks
Set up Render health checks:
- **Path**: `/api/status`
- **Interval**: 60 seconds
- **Timeout**: 10 seconds

### Log Monitoring
Check logs daily:
```bash
GET https://your-app.onrender.com/api/logs?limit=100
```

Look for:
- ✅ Successful extractions
- ✅ Proxy test results
- ❌ Authentication errors
- ❌ Network failures

### Database Monitoring
Monitor Supabase dashboard:
- Processed posts count
- Activity logs growth
- Connection errors

### Performance Metrics
- **Response Time**: `/api/status` should respond < 500ms
- **Extraction Rate**: Check forwarded proxy count
- **Error Rate**: Should be < 5%

---

## Scaling Considerations

### Render Plans

| Plan | Price | Features |
|------|-------|----------|
| **Free** | $0 | 750 hrs/month, sleeps after 15 min idle |
| **Starter** | $7/month | No sleep, 24/7 uptime |
| **Standard** | $25/month | More resources, better performance |

### Recommendations

**Low Volume** (< 10 channels):
- Free or Starter plan
- 512MB RAM sufficient

**Medium Volume** (10-50 channels):
- Starter plan minimum
- 1GB RAM recommended

**High Volume** (50+ channels):
- Standard plan
- 2GB+ RAM
- Consider horizontal scaling

---

## Backup & Recovery

### Session String Backup
1. Export session string from Supabase
2. Store encrypted in password manager (1Password, Bitwarden)
3. Keep local copy in secure location

### Database Backup
Supabase automatically backs up daily. To manually export:
1. Go to Supabase Dashboard → Database
2. Export schema and data
3. Store in secure location

### Configuration Backup
Export bot config via API:
```bash
GET https://your-app.onrender.com/api/config
```
Save response JSON securely.

---

## Post-Deployment Checklist

- [ ] Build completed successfully on Render
- [ ] Environment variables configured
- [ ] Database migration applied
- [ ] Session string stored in Supabase
- [ ] Bot starts without errors
- [ ] Bot joins all source channels
- [ ] Proxy extraction working
- [ ] Proxy testing enabled
- [ ] Proxies forwarded to target channel
- [ ] Health check endpoint responding
- [ ] Logs accessible via API
- [ ] Monitoring set up (optional)

---

## Support & Resources

- **Render Docs**: https://render.com/docs
- **Supabase Docs**: https://supabase.com/docs
- **Telegram API**: https://core.telegram.org/api
- **Project Docs**: See `USER_BOT_SETUP_GUIDE.md`

---

## Quick Commands Reference

```bash
# Check status
curl https://your-app.onrender.com/api/status

# Start bot
curl -X POST https://your-app.onrender.com/api/bot/start

# Stop bot
curl -X POST https://your-app.onrender.com/api/bot/stop

# Get logs
curl https://your-app.onrender.com/api/logs?limit=20

# Add source channel
curl -X POST https://your-app.onrender.com/api/channels \
  -H "Content-Type: application/json" \
  -d '{"username":"channel_name"}'

# Update config
curl -X POST https://your-app.onrender.com/api/config \
  -H "Content-Type: application/json" \
  -d '{"use_userbot":true}'
```

---

**Congratulations!** 🎉

Your Telegram Proxy Bot with User-Bot support is now running in production on Render!

The bot will:
- ✅ Extract proxies from hyperlinked text
- ✅ Test each proxy for connectivity
- ✅ Forward only working proxies
- ✅ Run 24/7 without manual intervention
- ✅ Auto-reconnect on network issues
- ✅ Never hang waiting for terminal input

Happy deploying! 🚀
