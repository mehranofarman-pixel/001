export function sanitizeChannelUsername(input: string): string {
  if (!input) return '';

  let username = input.trim();

  if (username.startsWith('@')) {
    username = username.substring(1);
  }

  if (username.includes('t.me/')) {
    const match = username.match(/t\.me\/([^\/\?]+)/);
    if (match && match[1]) {
      username = match[1];
    }
  }

  if (username.includes('https://') || username.includes('http://')) {
    const urlMatch = username.match(/https?:\/\/(?:www\.)?t\.me\/([^\/\?]+)/);
    if (urlMatch && urlMatch[1]) {
      username = urlMatch[1];
    }
  }

  username = username.replace(/[^a-zA-Z0-9_]/g, '');

  return username.toLowerCase();
}

export function isValidChannelUsername(username: string): boolean {
  if (!username || username.length < 5 || username.length > 32) {
    return false;
  }

  const validPattern = /^[a-zA-Z][a-zA-Z0-9_]{4,31}$/;
  return validPattern.test(username);
}
