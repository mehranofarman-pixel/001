# Hyperlink Entity Extraction Update

## Problem
The scraper was missing proxies embedded as hyperlinks in post captions, especially in posts with images/media. The bot was only extracting plain text proxies but not the hidden target URLs behind custom link texts (e.g., multiple "پروکسی" words hyperlinked in a single post).

## Solution Implemented

### New Real-Time Message Listener
Added a `setupMessageListener()` function that listens to live channel posts using Telegraf's `channel_post` event handler. This allows the bot to receive messages in real-time with full entity information.

### Entity Extraction Functions

#### `extractProxyLinksFromEntities(message)`
Extracts proxy URLs from Telegram message entities by:
1. Checking `message.entities` for text entities (plain text messages)
2. Checking `message.caption_entities` for caption entities (media posts)
3. Filtering for entities where `type === 'text_link'`
4. Extracting the hidden `url` from each text_link entity
5. Validating that URLs match valid proxy protocols
6. Returning deduplicated list of proxy URLs

#### `isValidProxyUrl(url)`
Validates if a URL is a valid proxy link by checking for:
- `tg://proxy` or `t.me/proxy`
- `tg://socks` or `t.me/socks`
- `vless://`
- `vmess://`
- `trojan://`
- `ss://`

#### `normalizeProxyUrl(url)`
Normalizes proxy URLs by converting `https://t.me/proxy` to `tg://proxy` format for consistency.

### Message Processing Flow

1. **Bot receives channel post** → `setupMessageListener` handler triggered
2. **Verify source channel** → Check if message is from an active source channel
3. **Extract from entities** → Try to extract proxies from `text_link` entities first
4. **Fallback to text parsing** → If no entities found, fall back to regex-based text extraction
5. **Check for duplicates** → Verify post hasn't been processed before
6. **Forward proxies** → Send extracted proxies to target channel using custom template
7. **Mark as processed** → Add post to processed list to avoid duplicates

### Key Features

✅ **Handles both text and caption**: Checks `message.text` + `message.entities` AND `message.caption` + `message.caption_entities`

✅ **Extracts hidden URLs**: Gets the actual target URL from `entity.url`, not the display text

✅ **Protocol validation**: Ensures extracted URLs are valid proxy protocols

✅ **Deduplication**: Uses Set to avoid duplicate proxy URLs

✅ **Real-time processing**: Processes messages as they arrive, no delay

✅ **Maintains existing functionality**: Web scraping still works as fallback

✅ **Individual forwarding**: Each proxy is sent individually according to template config

## Usage Requirements

### Bot Permissions
Your bot must be **added as an administrator** to the source channels with at least these permissions:
- ✅ Read messages (Post Messages permission)
- ✅ Access channel history

### How to Add Bot to Source Channels
1. Open the source channel in Telegram
2. Go to Channel Info → Administrators → Add Administrator
3. Search for your bot username
4. Grant "Post Messages" permission (this includes reading messages)
5. Save

### Testing
Once the bot is added to source channels:
1. Start the bot from the dashboard
2. Post a message with hyperlinked proxies in the source channel
3. Check the logs for "Extracted X proxy link(s) from entities"
4. Verify proxies are forwarded to your target channel

## Files Modified

- `server/bot-engine.ts` - Added entity extraction and real-time message listener

## Backward Compatibility

The update maintains full backward compatibility:
- Web scraping (t.me/s/) still works for historical posts
- Text-based proxy extraction still functions as fallback
- No database schema changes required
- No breaking changes to existing configuration
