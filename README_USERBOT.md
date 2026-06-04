# Telegram Proxy Bot - User-Bot Mode 🤖

Extract proxies from hyperlinked text in Telegram channel posts **without admin permissions**!

## 🎯 What's New?

The bot now supports **User-Bot (MTProto)** mode, which allows you to:

- ✅ **Listen to ANY public channel** as a regular subscriber
- ✅ **Extract hidden URLs** from hyperlinked text (e.g., multiple "پروکسی" links in one post)
- ✅ **Process media captions** with embedded proxy links
- ✅ **No admin permissions required** - join as a normal user
- ✅ **Real-time extraction** - processes messages instantly
- ✅ **Session persistence** - no need to login every time

## 🚀 Quick Start

### 1. Install Dependencies
```bash
npm install telegram@2.24.14 input@1.0.1
```

### 2. Get API Credentials
1. Visit https://my.telegram.org/auth
2. Create an app → Save `api_id` and `api_hash`

### 3. Generate Session
```bash
npm run generate-session
```
Follow prompts and copy the session string.

### 4. Apply Migration
Run in Supabase SQL Editor:
```sql
ALTER TABLE bot_config 
ADD COLUMN IF NOT EXISTS user_api_id integer,
ADD COLUMN IF NOT EXISTS user_api_hash text,
ADD COLUMN IF NOT EXISTS user_phone_number text,
ADD COLUMN IF NOT EXISTS user_session_string text,
ADD COLUMN IF NOT EXISTS use_userbot boolean DEFAULT false;
```

### 5. Configure
```bash
POST /api/config
{
  "use_userbot": true,
  "user_api_id": 12345678,
  "user_api_hash": "your_hash",
  "user_phone_number": "+1234567890",
  "user_session_string": "generated_session_string",
  "target_channel_id": "@your_target_channel"
}
```

### 6. Start Bot
```bash
POST /api/bot/start
```

Done! 🎉

## 📚 Documentation

- **Quick Start**: `QUICK_START_USERBOT.md`
- **Detailed Setup**: `USER_BOT_SETUP_GUIDE.md`
- **Technical Details**: `IMPLEMENTATION_SUMMARY.md`
- **Original Feature**: `ENTITY_EXTRACTION_UPDATE.md`

## 🔍 How It Works

```
Telegram Channel (Source)
  ↓
Post with hyperlinked text: "پروکسی" → tg://proxy?server=...
  ↓
User-Bot Client (MTProto)
  ↓
Extract MessageEntityTextUrl entities
  ↓
Get hidden URL from entity.url
  ↓
Validate & normalize proxy URL
  ↓
Forward to Target Channel
```

## 🆚 Bot API vs User-Bot

| Feature | Bot API | User-Bot |
|---------|---------|----------|
| **Admin Required** | Yes | **No** |
| **Listen to Public Channels** | No | **Yes** |
| **Extract Hyperlink Entities** | Yes* | **Yes** |

*Bot API requires admin permissions to receive channel messages

## 📦 Project Structure

```
server/
├── bot-engine.ts          # Main bot logic (updated)
├── user-bot-client.ts     # MTProto client (NEW)
├── database.ts            # Config storage (updated)
├── routes.ts              # API endpoints (updated)
├── scraper.ts             # Web scraping (unchanged)
└── utils.ts               # Helpers

scripts/
└── generate-session.js    # Session generator (NEW)

supabase/migrations/
└── 003_add_userbot_fields.sql  # Database update (NEW)
```

## 🔧 API Endpoints

### Configuration
- `GET /api/config` - Get current config
- `POST /api/config` - Update config

### Bot Control
- `POST /api/bot/start` - Start bot (auto-selects mode)
- `POST /api/bot/stop` - Stop bot
- `GET /api/status` - Get bot status

### User-Bot Specific
- `POST /api/userbot/join-channel` - Join a channel
- `POST /api/userbot/leave-channel` - Leave a channel
- `GET /api/userbot/info` - Get account info

### Channels
- `GET /api/channels` - List source channels
- `POST /api/channels` - Add source channel
- `DELETE /api/channels/:id` - Remove channel

### Logs
- `GET /api/logs?limit=100` - Get activity logs

## 🔐 Security

**Protect these credentials:**
- `user_api_id`
- `user_api_hash`
- `user_session_string` ⚠️ (equivalent to login!)

**Recommendation**: Use environment variables instead of storing in database.

## 🐛 Troubleshooting

### Package Installation Fails
```bash
npm config set registry https://registry.npmmirror.com/
npm install telegram@2.24.14 input@1.0.1
npm config set registry https://registry.npmjs.org/
```

### Bot Doesn't Extract Links
- Check logs: `GET /api/logs`
- Verify channel is in source list and active
- Ensure bot joined channel (check logs)
- Confirm post contains `text_link` entities

### Session Generation Fails
- Verify API credentials are correct
- Check phone number format: `+1234567890`
- Ensure you can receive Telegram codes

## 🔄 Switch Between Modes

**Use User-Bot Mode** (recommended for non-admin access):
```json
{ "use_userbot": true }
```

**Use Bot API Mode** (if you have admin access):
```json
{ "use_userbot": false, "bot_token": "your_token" }
```

## ✅ Success Indicators

Look for these messages in logs:

```
✅ User-bot started and listening to channels
✅ Joined channel: @source_channel
✅ User-bot extracted 3 proxy link(s) from entities
✅ Forwarded 3 config(s)
```

## 🎓 Example Use Case

**Before (Bot API Mode)**:
- ❌ Need admin access to source channels
- ❌ Can't listen to channels you don't own
- ❌ Limited to web scraping

**After (User-Bot Mode)**:
- ✅ Join any public channel as subscriber
- ✅ Extract hyperlinks from post captions
- ✅ Real-time processing + web scraping fallback

## 📝 License

See project LICENSE file.

## 🤝 Contributing

Contributions welcome! Please test thoroughly before submitting PRs.

## 📞 Support

1. Check documentation files listed above
2. Review logs via `/api/logs`
3. Test database health: `GET /api/debug/health`

---

**Made with ❤️ for the Telegram community**

Happy proxy extracting! 🚀
