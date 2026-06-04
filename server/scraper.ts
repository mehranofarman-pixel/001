import axios from 'axios';
import * as cheerio from 'cheerio';
import { addActivityLog } from './database';

export interface ScrapedPost {
  postId: string;
  text: string;
  htmlContent?: string;
  mediaUrl?: string;
  channelUsername: string;
  hasNvptFile?: boolean;
  nvptFileUrl?: string;
}

export interface ProxyLink {
  url: string;
  type: 'proxy' | 'socks' | 'vless' | 'vmess' | 'trojan' | 'ss' | 'nvpt';
}

const TELEGRAM_WEB_VIEW_BASE = 'https://t.me/s';

export async function scrapeChannel(channelUsername: string): Promise<ScrapedPost[]> {
  try {
    const url = `${TELEGRAM_WEB_VIEW_BASE}/${channelUsername}`;
    await addActivityLog('scrape', 'info', `Fetching channel: ${channelUsername}`, channelUsername);

    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      timeout: 30000,
    });

    const $ = cheerio.load(response.data);
    const posts: ScrapedPost[] = [];

    $('.tgme_widget_message').each((_, element) => {
      const messageEl = $(element);

      const postLink = messageEl.find('.tgme_widget_message_date').attr('href') || '';
      const postIdMatch = postLink.match(/\/(\d+)$/);
      const postId = postIdMatch ? `${channelUsername}_${postIdMatch[1]}` : '';

      if (!postId) return;

      const textContent = messageEl.find('.tgme_widget_message_text').text() || '';
      const htmlContent = messageEl.find('.tgme_widget_message_text').html() || '';

      let mediaUrl: string | undefined;
      const photoEl = messageEl.find('.tgme_widget_message_photo');
      if (photoEl.length > 0) {
        const style = photoEl.attr('style') || '';
        const urlMatch = style.match(/url\(['"]?([^'"]+)['"]?\)/);
        if (urlMatch) {
          mediaUrl = urlMatch[1];
        }
      }

      let hasNvptFile = false;
      let nvptFileUrl: string | undefined;
      messageEl.find('a').each((_, linkEl) => {
        const href = $(linkEl).attr('href') || '';
        if (href.includes('.nvpt') || href.toLowerCase().endsWith('.nvpt')) {
          hasNvptFile = true;
          nvptFileUrl = href;
        }
      });

      posts.push({
        postId,
        text: textContent.trim(),
        htmlContent,
        mediaUrl,
        channelUsername,
        hasNvptFile,
        nvptFileUrl,
      });
    });

    await addActivityLog(
      'scrape',
      'success',
      `Found ${posts.length} posts in ${channelUsername}`,
      channelUsername
    );

    return posts.reverse();
  } catch (error: any) {
    const errorMsg = error.response?.data || error.message || 'Unknown error';
    await addActivityLog('scrape', 'error', `Failed to scrape ${channelUsername}: ${errorMsg}`, channelUsername);
    return [];
  }
}

const PROXY_PATTERNS = [
  { pattern: /tg:\/\/proxy\?[^\s<>"']+/gi, type: 'proxy' as const },
  { pattern: /https?:\/\/t\.me\/proxy\?[^\s<>"']+/gi, type: 'proxy' as const },
  { pattern: /tg:\/\/socks\?[^\s<>"']+/gi, type: 'socks' as const },
  { pattern: /https?:\/\/t\.me\/socks\?[^\s<>"']+/gi, type: 'socks' as const },
  { pattern: /vless:\/\/[^\s<>"']+/gi, type: 'vless' as const },
  { pattern: /vmess:\/\/[^\s<>"']+/gi, type: 'vmess' as const },
  { pattern: /trojan:\/\/[^\s<>"']+/gi, type: 'trojan' as const },
  { pattern: /ss:\/\/[^\s<>"']+/gi, type: 'ss' as const },
];

export function extractProxyLinks(text: string, htmlContent?: string): ProxyLink[] {
  const links: ProxyLink[] = [];
  const extracted = new Set<string>();

  const fullContent = htmlContent || text;

  for (const { pattern, type } of PROXY_PATTERNS) {
    const matches = fullContent.match(pattern);
    if (matches) {
      for (const url of matches) {
        let cleanUrl = url;
        if (cleanUrl.startsWith('https://t.me/')) {
          cleanUrl = cleanUrl.replace('https://t.me/', 'tg://');
        }

        if (extracted.has(cleanUrl)) continue;
        extracted.add(cleanUrl);

        links.push({ url: cleanUrl, type });
      }
    }
  }

  if (htmlContent) {
    const anchorPattern = /<a[^>]+href=['"]([^'"]+)['"][^>]*>([^<]+)<\/a>/gi;
    let match;
    while ((match = anchorPattern.exec(htmlContent)) !== null) {
      const href = match[1];
      const linkText = match[2];

      let linkType: ProxyLink['type'] | null = null;
      if (href.includes('tg://proxy') || href.includes('t.me/proxy')) {
        linkType = 'proxy';
      } else if (href.includes('tg://socks') || href.includes('t.me/socks')) {
        linkType = 'socks';
      } else if (href.startsWith('vless://')) {
        linkType = 'vless';
      } else if (href.startsWith('vmess://')) {
        linkType = 'vmess';
      } else if (href.startsWith('trojan://')) {
        linkType = 'trojan';
      } else if (href.startsWith('ss://')) {
        linkType = 'ss';
      }

      if (linkType) {
        let cleanUrl = href;
        if (cleanUrl.startsWith('https://t.me/')) {
          cleanUrl = cleanUrl.replace('https://t.me/', 'tg://');
        }

        if (!extracted.has(cleanUrl)) {
          extracted.add(cleanUrl);
          links.push({ url: cleanUrl, type: linkType });
        }
      }
    }
  }

  return links;
}

export async function extractFromNvptFile(fileUrl: string): Promise<ProxyLink[]> {
  try {
    await addActivityLog('scrape', 'info', `Downloading .nvpt file: ${fileUrl}`);

    const response = await axios.get(fileUrl, {
      responseType: 'text',
      timeout: 15000,
    });

    const content = response.data;
    const links = extractProxyLinks(content);

    await addActivityLog('scrape', 'success', `Extracted ${links.length} configs from .nvpt file`);

    return links;
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error';
    await addActivityLog('scrape', 'error', `Failed to extract from .nvpt file: ${errorMsg}`);
    return [];
  }
}

export function hasProxyLink(text: string, htmlContent?: string): boolean {
  const content = htmlContent || text;

  for (const { pattern } of PROXY_PATTERNS) {
    pattern.lastIndex = 0;
    if (pattern.test(content)) {
      pattern.lastIndex = 0;
      return true;
    }
  }

  if (htmlContent) {
    const anchorPattern = /<a[^>]+href=['"]([^'"]+)['"][^>]*>/gi;
    let match;
    while ((match = anchorPattern.exec(htmlContent)) !== null) {
      const href = match[1];
      if (
        href.includes('tg://proxy') ||
        href.includes('t.me/proxy') ||
        href.includes('tg://socks') ||
        href.includes('t.me/socks') ||
        href.startsWith('vless://') ||
        href.startsWith('vmess://') ||
        href.startsWith('trojan://') ||
        href.startsWith('ss://')
      ) {
        return true;
      }
    }
  }

  return false;
}

export function formatProxyMessage(
  proxyLinks: string[],
  template: string,
  signature?: string,
  hyperlinkText?: string
): string {
  let message = template || '{{proxy_link}}\n\n{{signature}}';

  let formattedLinks: string;
  if (hyperlinkText && hyperlinkText.trim()) {
    formattedLinks = proxyLinks
      .map(url => `<a href="${url}">${hyperlinkText.trim()}</a>`)
      .join('\n');
  } else {
    formattedLinks = proxyLinks.join('\n');
  }

  message = message.replace(/\{\{proxy_link\}\}/g, formattedLinks);
  message = message.replace(/\{\{signature\}\}/g, signature || '');

  return message.trim();
}
