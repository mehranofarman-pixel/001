import { TelegramClient } from 'telegram';
import { StringSession } from 'telegram/sessions';
import { NewMessage, NewMessageEvent } from 'telegram/events';
import { addActivityLog } from './database';
import { Api } from 'telegram/tl';

export interface UserBotConfig {
  apiId: number;
  apiHash: string;
  phoneNumber: string;
  sessionString?: string;
}

let userClient: TelegramClient | null = null;
let isUserClientRunning = false;

export function isUserClientActive(): boolean {
  return isUserClientRunning;
}

/**
 * Start the user-bot client with MTProto
 * Production-safe: No interactive prompts, only uses saved session string
 */
export async function startUserClient(
  config: UserBotConfig,
  onMessage: (message: Api.Message, channelUsername: string) => Promise<void>
): Promise<{ success: boolean; sessionString?: string; error?: string }> {
  try {
    if (userClient) {
      await stopUserClient();
    }

    // Production safety check: Require session string in production
    const isProduction = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
    
    if (isProduction && !config.sessionString) {
      const errorMsg = 'User-Bot Session missing. Please run "npm run generate-session" locally first, then update the config with the session string.';
      await addActivityLog('system', 'error', errorMsg);
      return { success: false, error: errorMsg };
    }

    const session = new StringSession(config.sessionString || '');
    
    userClient = new TelegramClient(
      session,
      config.apiId,
      config.apiHash,
      {
        connectionRetries: 5,
      }
    );

    await addActivityLog('system', 'info', 'Starting user-bot client...');

    // Connect and authenticate
    // In production with valid session: will connect silently
    // In development without session: will fail gracefully
    await userClient.start({
      phoneNumber: async () => {
        if (isProduction) {
          throw new Error('Cannot request phone number in production. Session string required.');
        }
        return config.phoneNumber;
      },
      password: async () => {
        if (isProduction) {
          throw new Error('Cannot request 2FA password in production. Session string required.');
        }
        throw new Error('2FA password required. Please generate session string locally.');
      },
      phoneCode: async () => {
        if (isProduction) {
          throw new Error('Cannot request phone code in production. Session string required.');
        }
        throw new Error('Phone code required. Please generate session string locally.');
      },
      onError: (err) => {
        addActivityLog('system', 'error', `Auth error: ${err.message}`);
      },
    });

    const sessionString = (userClient.session.save() as unknown) as string;

    // Set up message listener
    userClient.addEventHandler(async (event: NewMessageEvent) => {
      try {
        const message = event.message;
        
        // Only process channel messages
        if (!message.peerId || !('channelId' in message.peerId)) {
          return;
        }

        // Get channel info
        const chat = await event.getChat();
        if (!chat) return;

        const channelUsername = (chat as any).username || (message.peerId as any).channelId?.toString();
        
        if (channelUsername) {
          await onMessage(message, channelUsername);
        }
      } catch (error: any) {
        await addActivityLog('system', 'error', `Error handling message: ${error.message}`);
      }
    }, new NewMessage({}));

    isUserClientRunning = true;
    await addActivityLog('system', 'success', 'User-bot client started successfully');

    return { success: true, sessionString };
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error';
    
    // Provide helpful error messages
    if (errorMsg.includes('session') || errorMsg.includes('auth')) {
      await addActivityLog(
        'system',
        'error',
        `Authentication failed: ${errorMsg}. Run "npm run generate-session" locally to create a valid session string.`
      );
    } else {
      await addActivityLog('system', 'error', `Failed to start user-bot: ${errorMsg}`);
    }
    
    isUserClientRunning = false;
    return { success: false, error: errorMsg };
  }
}

/**
 * Stop the user-bot client
 */
export async function stopUserClient(): Promise<void> {
  isUserClientRunning = false;

  if (userClient) {
    try {
      await userClient.disconnect();
      await addActivityLog('system', 'info', 'User-bot client stopped');
    } catch (error: any) {
      await addActivityLog('system', 'error', `Error stopping user-bot: ${error.message}`);
    }
    userClient = null;
  }
}

/**
 * Join a channel by username
 */
export async function joinChannel(channelUsername: string): Promise<boolean> {
  if (!userClient) {
    await addActivityLog('system', 'error', 'User-bot client not initialized');
    return false;
  }

  try {
    // Remove @ if present
    const cleanUsername = channelUsername.replace(/^@/, '');
    
    const result = await userClient.invoke(
      new Api.channels.JoinChannel({
        channel: cleanUsername,
      })
    );

    await addActivityLog('system', 'success', `Joined channel: @${cleanUsername}`);
    return true;
  } catch (error: any) {
    // If already a member, it will throw an error - that's ok
    if (error.message.includes('already') || error.message.includes('USER_ALREADY_PARTICIPANT')) {
      await addActivityLog('system', 'info', `Already a member of: @${channelUsername}`);
      return true;
    }
    
    await addActivityLog('system', 'error', `Failed to join @${channelUsername}: ${error.message}`);
    return false;
  }
}

/**
 * Leave a channel by username
 */
export async function leaveChannel(channelUsername: string): Promise<boolean> {
  if (!userClient) {
    await addActivityLog('system', 'error', 'User-bot client not initialized');
    return false;
  }

  try {
    const cleanUsername = channelUsername.replace(/^@/, '');
    
    await userClient.invoke(
      new Api.channels.LeaveChannel({
        channel: cleanUsername,
      })
    );

    await addActivityLog('system', 'success', `Left channel: @${cleanUsername}`);
    return true;
  } catch (error: any) {
    await addActivityLog('system', 'error', `Failed to leave @${channelUsername}: ${error.message}`);
    return false;
  }
}

/**
 * Extract proxy links from Telegram message entities
 */
export function extractProxyLinksFromUserBotMessage(message: Api.Message): string[] {
  const proxyLinks: string[] = [];
  const extracted = new Set<string>();

  try {
    // Check text message with entities
    if (message.message && message.entities) {
      for (const entity of message.entities) {
        if (entity instanceof Api.MessageEntityTextUrl) {
          const url = entity.url;
          if (url && isValidProxyUrl(url) && !extracted.has(url)) {
            extracted.add(url);
            proxyLinks.push(normalizeProxyUrl(url));
          }
        }
      }
    }

    // Check media with caption
    if (message.media && message.message) {
      // message.message contains the caption for media messages
      // The entities apply to the caption text
      if (message.entities) {
        for (const entity of message.entities) {
          if (entity instanceof Api.MessageEntityTextUrl) {
            const url = entity.url;
            if (url && isValidProxyUrl(url) && !extracted.has(url)) {
              extracted.add(url);
              proxyLinks.push(normalizeProxyUrl(url));
            }
          }
        }
      }
    }
  } catch (error: any) {
    addActivityLog('scrape', 'error', `Error extracting entities: ${error.message}`);
  }

  return proxyLinks;
}

function isValidProxyUrl(url: string): boolean {
  return (
    url.includes('tg://proxy') ||
    url.includes('t.me/proxy') ||
    url.includes('tg://socks') ||
    url.includes('t.me/socks') ||
    url.startsWith('vless://') ||
    url.startsWith('vmess://') ||
    url.startsWith('trojan://') ||
    url.startsWith('ss://')
  );
}

function normalizeProxyUrl(url: string): string {
  // Convert https://t.me/ to tg:// for consistency
  if (url.startsWith('https://t.me/proxy')) {
    return url.replace('https://t.me/proxy', 'tg://proxy');
  }
  if (url.startsWith('https://t.me/socks')) {
    return url.replace('https://t.me/socks', 'tg://socks');
  }
  if (url.startsWith('http://t.me/proxy')) {
    return url.replace('http://t.me/proxy', 'tg://proxy');
  }
  if (url.startsWith('http://t.me/socks')) {
    return url.replace('http://t.me/socks', 'tg://socks');
  }
  return url;
}

export async function getUserClientInfo(): Promise<{ phoneNumber?: string; username?: string } | null> {
  if (!userClient || !isUserClientRunning) {
    return null;
  }

  try {
    const me = await userClient.getMe();
    return {
      phoneNumber: (me as any).phone,
      username: (me as any).username,
    };
  } catch (error) {
    return null;
  }
}
