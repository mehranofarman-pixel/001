# System Architecture Diagram

## Complete Data Flow

```
╔═══════════════════════════════════════════════════════════════════════════╗
║                         TELEGRAM SOURCE CHANNELS                          ║
║  📢 Public channels with posts containing hyperlinked proxies             ║
║     Example: "پروکسی پروکسی پروکسی" (each word = hidden proxy link)      ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ Real-time Messages with Entities
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                         USER-BOT CLIENT (MTProto)                         ║
║  🤖 Telegram Client API (not Bot API)                                     ║
║     • Authenticates with phone number + session string                    ║
║     • Joins channels as regular subscriber (NO ADMIN NEEDED)              ║
║     • Receives full message.entities and message.caption_entities         ║
║     • Production-safe: No interactive prompts in Render                   ║
║     • Session persistence: No re-auth needed                              ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ Message Object with Entities
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                        ENTITY EXTRACTION ENGINE                           ║
║  🔍 extractProxyLinksFromUserBotMessage()                                 ║
║                                                                            ║
║  Step 1: Check message.text + message.entities                            ║
║          └─> Filter for MessageEntityTextUrl type                         ║
║          └─> Extract entity.url (hidden target URL)                       ║
║                                                                            ║
║  Step 2: Check message.caption + message.caption_entities (for media)    ║
║          └─> Filter for MessageEntityTextUrl type                         ║
║          └─> Extract entity.url (hidden target URL)                       ║
║                                                                            ║
║  Step 3: Validate proxy protocols                                         ║
║          └─> tg://proxy, tg://socks, t.me/proxy, t.me/socks              ║
║          └─> vless://, vmess://, trojan://, ss://                         ║
║                                                                            ║
║  Step 4: Deduplicate URLs (use Set)                                       ║
║                                                                            ║
║  Step 5: Fallback to text regex extraction if no entities found          ║
║                                                                            ║
║  Output: Array of unique proxy URLs                                       ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ ["tg://proxy?...", "tg://socks?...", ...]
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                      PROXY CONNECTION TESTER                              ║
║  ⚡ testProxiesBatch() - Parallel Testing System                          ║
║                                                                            ║
║  Step 1: Parse each proxy URL                                             ║
║          └─> Extract server IP/hostname and port                          ║
║          └─> parseProxyUrl('tg://proxy?server=X&port=Y')                  ║
║          └─> Returns: { server: "1.2.3.4", port: 443 }                    ║
║                                                                            ║
║  Step 2: Test TCP connection (concurrent batches of 5)                    ║
║          ┌─────────────────────────────────────┐                          ║
║          │  Proxy 1: Connect to server:port    │ ─┐                       ║
║          │  Proxy 2: Connect to server:port    │  │                       ║
║          │  Proxy 3: Connect to server:port    │  ├─> Batch 1 (parallel) ║
║          │  Proxy 4: Connect to server:port    │  │                       ║
║          │  Proxy 5: Connect to server:port    │ ─┘                       ║
║          └─────────────────────────────────────┘                          ║
║          • Timeout: 3 seconds per proxy                                   ║
║          • Success: Calculate ping (connection time in ms)                ║
║          • Failure: Log error reason (timeout/refused/unreachable)        ║
║                                                                            ║
║  Step 3: Filter results                                                   ║
║          └─> Keep: Proxies that connected successfully                    ║
║          └─> Discard: Proxies that timed out or failed                    ║
║                                                                            ║
║  Step 4: Log results                                                      ║
║          ✅ "Proxy alive: 127ms - 1.2.***:443"                            ║
║          ℹ️  "Proxy dead/timeout: 3.4.***:1080 - ECONNREFUSED"           ║
║          ✅ "Connectivity check complete: 2 alive, 3 dead/timeout"        ║
║                                                                            ║
║  Special Cases:                                                           ║
║  • VLESS/VMess/Trojan/SS: Assumed valid (no TCP test possible)           ║
║  • Invalid format: Skipped silently                                       ║
║                                                                            ║
║  Output: Array of ONLY alive proxy URLs                                   ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ ["tg://proxy?...", "tg://socks?..."]
                                │ (Only working proxies)
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                         MESSAGE FORMATTER                                 ║
║  📝 formatProxyMessage()                                                  ║
║                                                                            ║
║  Step 1: Apply custom template                                            ║
║          Template: "{{proxy_link}}\n\n{{signature}}"                      ║
║                                                                            ║
║  Step 2: Format proxy links                                               ║
║          • If hyperlink_text configured:                                  ║
║            └─> <a href="tg://proxy?...">پروکسی</a>                        ║
║          • If no hyperlink text:                                          ║
║            └─> tg://proxy?server=...&port=...                             ║
║                                                                            ║
║  Step 3: Replace template variables                                       ║
║          • {{proxy_link}} → Formatted proxy URLs                          ║
║          • {{signature}} → Channel signature                              ║
║                                                                            ║
║  Step 4: HTML encoding                                                    ║
║          └─> Prepare for Telegram HTML parse mode                         ║
║                                                                            ║
║  Output: Formatted message string                                         ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ Formatted HTML Message
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                          BOT API FORWARDER                                ║
║  📤 forwardProxyLinks()                                                   ║
║                                                                            ║
║  Step 1: Use Bot API to send message                                      ║
║          bot.telegram.sendMessage(                                        ║
║            targetChannelId,                                               ║
║            formattedMessage,                                              ║
║            { parse_mode: 'HTML' }                                         ║
║          )                                                                ║
║                                                                            ║
║  Step 2: Log success                                                      ║
║          ✅ "Forwarded 2 config(s)"                                       ║
║                                                                            ║
║  Step 3: Mark post as processed (avoid duplicates)                        ║
║          addProcessedPost(postId, channelUsername, firstProxyUrl)         ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ Posted to Target Channel
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                          TARGET CHANNEL                                   ║
║  🎯 Your destination channel                                              ║
║     • Receives only tested, working proxies                               ║
║     • Custom template applied                                             ║
║     • Signature included                                                  ║
║     • No duplicates                                                       ║
║     • No dead proxies                                                     ║
╚═══════════════════════════════════════════════════════════════════════════╝
```

---

## Deployment Architecture (Render)

```
╔═══════════════════════════════════════════════════════════════════════════╗
║                           LOCAL MACHINE                                   ║
║  💻 Developer workstation                                                 ║
║                                                                            ║
║  1. npm run generate-session                                              ║
║     └─> Prompts for phone code                                            ║
║     └─> Generates session string                                          ║
║     └─> Saves for deployment                                              ║
║                                                                            ║
║  2. git push origin main                                                  ║
║     └─> Triggers Render deployment                                        ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ Git Push
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                            RENDER CLOUD                                   ║
║  ☁️  Production server (render.com)                                       ║
║                                                                            ║
║  Environment:                                                             ║
║  • NODE_ENV=production ✅                                                 ║
║  • RENDER=true ✅                                                         ║
║  • VITE_SUPABASE_URL=... ✅                                               ║
║  • VITE_SUPABASE_ANON_KEY=... ✅                                          ║
║                                                                            ║
║  Build Process:                                                           ║
║  1. npm install                                                           ║
║  2. npm run build                                                         ║
║  3. npm start                                                             ║
║                                                                            ║
║  Runtime:                                                                 ║
║  • Express server on port 3000                                            ║
║  • User-bot client starts automatically                                   ║
║  • NO interactive prompts (uses saved session)                            ║
║  • Connects to Supabase for config                                        ║
║                                                                            ║
║  Safety Features:                                                         ║
║  ✅ Environment detection (isProduction check)                            ║
║  ✅ Session string required (no phone code prompts)                       ║
║  ✅ Graceful error handling                                               ║
║  ✅ Clear error messages if session missing                               ║
╚═══════════════════════════════╤═══════════════════════════════════════════╝
                                │
                                │ Fetch Config
                                │
╔═══════════════════════════════▼═══════════════════════════════════════════╗
║                          SUPABASE DATABASE                                ║
║  🗄️  PostgreSQL database (supabase.co)                                   ║
║                                                                            ║
║  Tables:                                                                  ║
║  • bot_config (1 row)                                                     ║
║    └─> bot_token, target_channel_id                                       ║
║    └─> user_api_id, user_api_hash, user_phone_number                     ║
║    └─> user_session_string ⭐ (critical!)                                 ║
║    └─> use_userbot (true/false toggle)                                    ║
║    └─> custom_proxy_template, channel_signature, hyperlink_text          ║
║                                                                            ║
║  • source_channels (many rows)                                            ║
║    └─> username, is_active, last_scraped_at                               ║
║                                                                            ║
║  • processed_posts (many rows)                                            ║
║    └─> post_id, channel_username, proxy_link                              ║
║    └─> Prevents duplicate forwarding                                      ║
║                                                                            ║
║  • activity_logs (many rows)                                              ║
║    └─> stage, level, message, created_at                                  ║
║    └─> Debugging and monitoring                                           ║
╚═══════════════════════════════════════════════════════════════════════════╝
```

---

## Component Interaction Diagram

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                           │
│  ┌─────────────────┐         ┌──────────────────┐                       │
│  │  User-Bot       │────────>│  Telegram        │                       │
│  │  Client         │  Auth   │  MTProto API     │                       │
│  │                 │<────────│                  │                       │
│  └────────┬────────┘ Messages└──────────────────┘                       │
│           │                                                               │
│           │ New Message Event                                            │
│           │                                                               │
│           ▼                                                               │
│  ┌─────────────────────────────────────────────────────────────────┐   │
│  │  handleUserBotMessage()                                          │   │
│  │  • Validate source channel                                       │   │
│  │  • Check if already processed                                    │   │
│  └────────┬───────────────────────────────────────┬─────────────────┘   │
│           │                                        │                     │
│           ▼                                        │                     │
│  ┌─────────────────────────────┐                  │                     │
│  │  extractProxyLinksFromUser  │                  │                     │
│  │  BotMessage()                │                  │                     │
│  │  • Extract entities          │                  │                     │
│  │  • Validate protocols        │                  │                     │
│  │  • Deduplicate               │                  │                     │
│  └────────┬────────────────────┘                  │                     │
│           │                                        │                     │
│           │ Proxy URLs                             │                     │
│           │                                        │                     │
│           ▼                                        │                     │
│  ┌─────────────────────────────┐                  │                     │
│  │  testProxiesBatch()          │                  │                     │
│  │  • Parse URLs                │                  │                     │
│  │  • TCP connection test       │                  │                     │
│  │  • Calculate ping            │                  │                     │
│  │  • Filter dead proxies       │                  │                     │
│  └────────┬────────────────────┘                  │                     │
│           │                                        │                     │
│           │ Alive Proxy URLs                       │                     │
│           │                                        │                     │
│           ▼                                        │                     │
│  ┌─────────────────────────────┐                  │                     │
│  │  formatProxyMessage()        │                  │                     │
│  │  • Apply template            │                  │                     │
│  │  • Add signature             │                  │                     │
│  │  • HTML formatting           │                  │                     │
│  └────────┬────────────────────┘                  │                     │
│           │                                        │                     │
│           │ Formatted Message                      │                     │
│           │                                        │                     │
│           ▼                                        │                     │
│  ┌─────────────────────────────┐                  │                     │
│  │  forwardProxyLinks()         │                  │                     │
│  │  • Send via Bot API          │                  │                     │
│  │  • Log success               │                  │                     │
│  └────────┬────────────────────┘                  │                     │
│           │                                        │                     │
│           └───────────────────>│                  │                     │
│                                 │                  │                     │
│                                 ▼                  ▼                     │
│                        ┌──────────────────────────────────┐             │
│                        │  addProcessedPost()               │             │
│                        │  • Mark as processed              │             │
│                        │  • Prevent duplicates             │             │
│                        └──────────────────────────────────┘             │
│                                                                           │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## Technology Stack

```
╔════════════════════════════════════════════════════════════════════╗
║                          FRONTEND LAYER                            ║
║  • React + TypeScript                                              ║
║  • Vite (build tool)                                               ║
║  • Tailwind CSS (styling)                                          ║
║  • Supabase Client (API calls)                                     ║
╚════════════════════════════════════════════════════════════════════╝
                                ↕ REST API
╔════════════════════════════════════════════════════════════════════╗
║                         BACKEND LAYER                              ║
║  • Node.js + Express                                               ║
║  • TypeScript                                                      ║
║  • Telegraf (Bot API)                                              ║
║  • telegram (MTProto Client) ⭐                                     ║
║  • Supabase Client (database)                                      ║
║  • Net/Socket (TCP testing) ⭐                                      ║
╚════════════════════════════════════════════════════════════════════╝
                                ↕ SQL
╔════════════════════════════════════════════════════════════════════╗
║                        DATABASE LAYER                              ║
║  • Supabase (PostgreSQL)                                           ║
║  • Tables: bot_config, source_channels, processed_posts, logs      ║
╚════════════════════════════════════════════════════════════════════╝
                                ↕ MTProto / Bot API
╔════════════════════════════════════════════════════════════════════╗
║                      TELEGRAM LAYER                                ║
║  • Telegram MTProto API (User-Bot) ⭐                               ║
║  • Telegram Bot API (Bot)                                          ║
╚════════════════════════════════════════════════════════════════════╝
                                ↕ Messages
╔════════════════════════════════════════════════════════════════════╗
║                        CHANNELS LAYER                              ║
║  • Source Channels (input)                                         ║
║  • Target Channel (output)                                         ║
╚════════════════════════════════════════════════════════════════════╝
```

⭐ = New components added in this implementation

---

## Summary

This architecture provides:

✅ **No Admin Permissions Needed** - User-bot joins as subscriber  
✅ **Dead Proxy Filtering** - Only working proxies forwarded  
✅ **Production-Safe** - No interactive prompts on Render  
✅ **Real-Time Processing** - Instant extraction and forwarding  
✅ **Scalable** - Handles multiple channels efficiently  
✅ **Maintainable** - Clear separation of concerns  
✅ **Resilient** - Graceful error handling throughout  

**End Result:** A fully automated, production-ready proxy extraction and forwarding system! 🚀
