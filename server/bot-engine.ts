import { Telegraf } from 'telegraf';
import { BotConfig, addActivityLog, getStats } from './database';
import {
  scrapeChannel,
  extractProxyLinks,
  extractFromNvptFile,
  formatProxyMessage,
  hasProxyLink
} from './scraper';
import {
  startUserClient,
  stopUserClient,
  joinChannel,
  extractProxyLinksFromUserBotMessage,
  isUserClientActive,
} from './user-bot-client';
import { Api } from 'telegram/tl';
import { testProxiesBatch } from './proxy-tester';

let bot: Telegraf | null = null;
let scrapeInterval: NodeJS.Timeout | null = null;
let isRunning = false;

export function isBotRunning(): boolean {
  return isRunning || isUserClientActive();
}

export async function startBot(config: BotConfig): Promise<boolean> {
  // Decide whether to use user-bot or bot API
  if (config.use_userbot) {
    return await startUserBot(config);
  } else {
    return await startBotAPI(config);
  }
}

async function startUserBot(config: BotConfig): Promise<boolean> {
  if (!config.user_api_id || !config.user_api_hash || !config.user_phone_number) {
    await addActivityLog('system', 'error', 'User-bot credentials not configured (API ID, API Hash, Phone Number required)');
    return false;
  }

  if (!config.target_channel_id) {
    await addActivityLog('system', 'error', 'Target channel ID not configured');
    return false;
  }

  try {
    // Stop any existing clients
    if (bot) {
      await stopBotAPI();
    }

    // Start user-bot client with message handler
    const result = await startUserClient(
      {
        apiId: config.user_api_id,
        apiHash: config.user_api_hash,
        phoneNumber: config.user_phone_number,
        sessionString: config.user_session_string || undefined,
      },
      async (message: Api.Message, channelUsername: string) => {
        await handleUserBotMessage(message, channelUsername, config);
      }
    );

    if (!result.success) {
      await addActivityLog('system', 'error', `Failed to start user-bot: ${result.error}`);
      return false;
    }

    // Save session string for next time
    if (result.sessionString && result.sessionString !== config.user_session_string) {
      const { updateConfig } = await import('./database');
      await updateConfig({ user_session_string: result.sessionString });
    }

    // Join all active source channels
    const { getSourceChannels } = await import('./database');
    const channels = await getSourceChannels();
    for (const channel of channels) {
      if (channel.is_active) {
        await joinChannel(channel.username);
      }
    }

    isRunning = true;
    await addActivityLog('system', 'success', 'User-bot started and listening to channels');

    // Still run periodic scraping as backup
    await runScrapingCycle(config);
    startScrapingScheduler(config);

    return true;
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error';
    await addActivityLog('system', 'error', `Failed to start user-bot: ${errorMsg}`);
    isRunning = false;
    return false;
  }
}

async function startBotAPI(config: BotConfig): Promise<boolean> {
  if (!config.bot_token) {
    await addActivityLog('system', 'error', 'Bot token not configured');
    return false;
  }

  if (!config.target_channel_id) {
    await addActivityLog('system', 'error', 'Target channel ID not configured');
    return false;
  }

  try {
    if (bot) {
      await stopBotAPI();
    }

    bot = new Telegraf(config.bot_token);

    // Set up message listener for channels
    setupMessageListener(bot, config);

    const me = await bot.telegram.getMe();
    await addActivityLog('system', 'success', `Bot started: @${me.username}`);

    // Start the bot to listen for updates
    bot.launch();

    isRunning = true;
    await runScrapingCycle(config);
    startScrapingScheduler(config);

    return true;
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error';
    await addActivityLog('system', 'error', `Failed to start bot: ${errorMsg}`);
    isRunning = false;
    return false;
  }
}

export async function stopBot(): Promise<void> {
  await stopUserClient();
  await stopBotAPI();
}

async function stopBotAPI(): Promise<void> {
  isRunning = false;

  if (scrapeInterval) {
    clearInterval(scrapeInterval);
    scrapeInterval = null;
  }

  if (bot) {
    try {
      await bot.stop();
      await addActivityLog('system', 'info', 'Bot stopped');
    } catch (error: any) {
      await addActivityLog('system', 'error', 'Error stopping bot: ' + error.message);
    }
    bot = null;
  }
}

async function handleUserBotMessage(
  message: Api.Message,
  channelUsername: string,
  config: BotConfig
): Promise<void> {
  try {
    // Check if this channel is in our source channels list
    const { getSourceChannels } = await import('./database');
    const sourceChannels = await getSourceChannels();
    const isSourceChannel = sourceChannels.some(
      ch => ch.is_active && (ch.username === channelUsername || ch.username.replace('@', '') === channelUsername)
    );

    if (!isSourceChannel) {
      return; // Ignore messages from channels not in our source list
    }

    // Extract proxy links from entities using our new function
    const proxyLinks = extractProxyLinksFromUserBotMessage(message);

    // Fallback to text extraction if no entities found
    if (proxyLinks.length === 0) {
      const text = message.message || '';
      const extractedLinks = extractProxyLinks(text);
      if (extractedLinks.length > 0) {
        proxyLinks.push(...extractedLinks.map(l => l.url));
      }
    }

    if (proxyLinks.length > 0) {
      const postId = `${channelUsername}_${message.id}`;
      const { isPostProcessed, addProcessedPost } = await import('./database');

      if (await isPostProcessed(postId)) {
        return; // Already processed this post
      }

      await addActivityLog(
        'scrape',
        'success',
        `User-bot extracted ${proxyLinks.length} proxy link(s) from entities`,
        channelUsername
      );

      // TEST PROXIES BEFORE FORWARDING
      await addActivityLog(
        'scrape',
        'info',
        `Testing ${proxyLinks.length} proxy/proxies for connectivity...`,
        channelUsername
      );

      const aliveProxies = await testProxiesBatch(proxyLinks, {
        timeout: 3000, // 3 second timeout
        concurrency: 5, // Test 5 at a time
        logResults: true,
      });

      if (aliveProxies.length === 0) {
        await addActivityLog(
          'scrape',
          'info',
          `All ${proxyLinks.length} proxy/proxies failed connectivity test. Skipping forward.`,
          channelUsername
        );
        // Still mark as processed to avoid re-checking
        await addProcessedPost(postId, channelUsername, proxyLinks[0]);
        return;
      }

      if (aliveProxies.length < proxyLinks.length) {
        await addActivityLog(
          'scrape',
          'info',
          `Filtered out ${proxyLinks.length - aliveProxies.length} dead proxy/proxies`,
          channelUsername
        );
      }

      // Forward only alive proxies
      await forwardProxyLinks(config, aliveProxies, channelUsername);
      await addProcessedPost(postId, channelUsername, aliveProxies[0]);
    }
  } catch (error: any) {
    await addActivityLog('scrape', 'error', `Error processing user-bot message: ${error.message}`, channelUsername);
  }
}

function setupMessageListener(bot: Telegraf, config: BotConfig): void {
  bot.on('channel_post', async (ctx) => {
    try {
      const message = ctx.channelPost;
      
      // Get the channel username/id where the message came from
      const chatId = message.chat.id;
      const chatUsername = message.chat.username || chatId.toString();
      
      // Check if this channel is in our source channels list
      const { getSourceChannels } = await import('./database');
      const sourceChannels = await getSourceChannels();
      const isSourceChannel = sourceChannels.some(
        ch => ch.is_active && (ch.username === chatUsername || ch.username === chatId.toString())
      );
      
      if (!isSourceChannel) {
        return; // Ignore messages from channels not in our source list
      }
      
      // Extract proxy links from entities
      const proxyLinks = extractProxyLinksFromEntities(message);
      
      if (proxyLinks.length === 0) {
        // Fallback to text extraction if no entities found
        const text = message.text || message.caption || '';
        const extractedLinks = extractProxyLinks(text);
        if (extractedLinks.length > 0) {
          proxyLinks.push(...extractedLinks.map(l => l.url));
        }
      }
      
      if (proxyLinks.length > 0) {
        const postId = `${chatUsername}_${message.message_id}`;
        const { isPostProcessed, addProcessedPost } = await import('./database');
        
        if (await isPostProcessed(postId)) {
          return; // Already processed this post
        }
        
        await addActivityLog(
          'scrape',
          'success',
          `Extracted ${proxyLinks.length} proxy link(s) from entities`,
          chatUsername
        );
        
        // TEST PROXIES BEFORE FORWARDING (Bot API)
        await addActivityLog(
          'scrape',
          'info',
          `Testing ${proxyLinks.length} proxy/proxies for connectivity...`,
          chatUsername
        );

        const aliveProxies = await testProxiesBatch(proxyLinks, {
          timeout: 3000,
          concurrency: 5,
          logResults: true,
        });

        if (aliveProxies.length === 0) {
          await addActivityLog(
            'scrape',
            'info',
            `All ${proxyLinks.length} proxy/proxies failed connectivity test. Skipping forward.`,
            chatUsername
          );
          await addProcessedPost(postId, chatUsername, proxyLinks[0]);
          return;
        }

        if (aliveProxies.length < proxyLinks.length) {
          await addActivityLog(
            'scrape',
            'info',
            `Filtered out ${proxyLinks.length - aliveProxies.length} dead proxy/proxies`,
            chatUsername
          );
        }
        
        await forwardProxyLinks(config, aliveProxies, chatUsername);
        await addProcessedPost(postId, chatUsername, aliveProxies[0]);
      }
    } catch (error: any) {
      await addActivityLog('scrape', 'error', `Error processing channel post: ${error.message}`);
    }
  });
}

function extractProxyLinksFromEntities(message: any): string[] {
  const proxyLinks: string[] = [];
  const extracted = new Set<string>();
  
  // Check text entities
  if (message.text && message.entities) {
    for (const entity of message.entities) {
      if (entity.type === 'text_link' && entity.url) {
        const url = entity.url;
        if (isValidProxyUrl(url) && !extracted.has(url)) {
          extracted.add(url);
          proxyLinks.push(normalizeProxyUrl(url));
        }
      }
    }
  }
  
  // Check caption entities (for media posts)
  if (message.caption && message.caption_entities) {
    for (const entity of message.caption_entities) {
      if (entity.type === 'text_link' && entity.url) {
        const url = entity.url;
        if (isValidProxyUrl(url) && !extracted.has(url)) {
          extracted.add(url);
          proxyLinks.push(normalizeProxyUrl(url));
        }
      }
    }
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

function startScrapingScheduler(config: BotConfig): void {
  const intervalMs = (config.scrape_interval || 60) * 1000;

  if (scrapeInterval) {
    clearInterval(scrapeInterval);
  }

  scrapeInterval = setInterval(async () => {
    if (!isRunning) return;

    try {
      await runScrapingCycle(config);
    } catch (error: any) {
      await addActivityLog('system', 'error', 'Scraping cycle error: ' + error.message);
    }
  }, intervalMs);

  addActivityLog('system', 'info', `Scraping scheduled every ${config.scrape_interval} seconds`);
}

async function runScrapingCycle(config: BotConfig): Promise<void> {
  const { getSourceChannels, isPostProcessed, addProcessedPost } = await import('./database');

  const channels = await getSourceChannels();
  if (channels.length === 0) {
    await addActivityLog('scrape', 'info', 'No source channels configured');
    return;
  }

  for (const channel of channels) {
    if (!channel.is_active) continue;

    try {
      const posts = await scrapeChannel(channel.username);

      for (const post of posts) {
        if (!hasProxyLink(post.text, post.htmlContent) && !post.hasNvptFile) {
          await addActivityLog('scrape', 'info', `Skipped: No proxy link found`, channel.username);
          continue;
        }

        if (await isPostProcessed(post.postId)) {
          continue;
        }

        const allProxyLinks: string[] = [];

        const textLinks = extractProxyLinks(post.text, post.htmlContent);
        allProxyLinks.push(...textLinks.map(l => l.url));

        if (post.hasNvptFile && post.nvptFileUrl) {
          await addActivityLog('scrape', 'info', `Found .nvpt file in post`, channel.username);
          const nvptLinks = await extractFromNvptFile(post.nvptFileUrl);
          allProxyLinks.push(...nvptLinks.map(l => l.url));
        }

        if (allProxyLinks.length > 0) {
          // TEST PROXIES BEFORE FORWARDING (Web Scraping)
          await addActivityLog(
            'scrape',
            'info',
            `Testing ${allProxyLinks.length} proxy/proxies from web scraping...`,
            channel.username
          );

          const aliveProxies = await testProxiesBatch(allProxyLinks, {
            timeout: 3000,
            concurrency: 5,
            logResults: true,
          });

          if (aliveProxies.length === 0) {
            await addActivityLog(
              'scrape',
              'info',
              `All ${allProxyLinks.length} proxy/proxies failed connectivity test. Skipping forward.`,
              channel.username
            );
            await addProcessedPost(post.postId, channel.username, allProxyLinks[0]);
            continue;
          }

          if (aliveProxies.length < allProxyLinks.length) {
            await addActivityLog(
              'scrape',
              'info',
              `Filtered out ${allProxyLinks.length - aliveProxies.length} dead proxy/proxies`,
              channel.username
            );
          }

          await forwardProxyLinks(config, aliveProxies, channel.username);
          await addProcessedPost(post.postId, channel.username, aliveProxies[0]);
        }
      }
    } catch (error: any) {
      await addActivityLog('scrape', 'error', `Error processing ${channel.username}: ${error.message}`, channel.username);
    }
  }
}

async function forwardProxyLinks(
  config: BotConfig,
  proxyLinks: string[],
  channelUsername: string
): Promise<void> {
  if (!bot || !config.target_channel_id) {
    await addActivityLog('post', 'error', 'Bot not initialized or target channel not set', channelUsername);
    return;
  }

  try {
    const message = formatProxyMessage(
      proxyLinks,
      config.custom_proxy_template || '',
      config.channel_signature || '',
      config.hyperlink_text || ''
    );

    await bot.telegram.sendMessage(config.target_channel_id, message, {
      parse_mode: 'HTML',
    });

    await addActivityLog(
      'post',
      'success',
      `Forwarded ${proxyLinks.length} config(s)`,
      channelUsername
    );
  } catch (error: any) {
    await addActivityLog('post', 'error', `Failed to forward: ${error.message}`, channelUsername);
  }
}

export async function testBotToken(token: string): Promise<{ valid: boolean; username?: string; error?: string }> {
  try {
    const testBot = new Telegraf(token);
    const me = await testBot.telegram.getMe();
    return { valid: true, username: me.username };
  } catch (error: any) {
    return { valid: false, error: error.message || 'Invalid token' };
  }
}
