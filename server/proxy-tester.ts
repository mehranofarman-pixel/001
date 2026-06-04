import { Socket } from 'net';
import { URL } from 'url';
import { addActivityLog } from './database';

export interface ProxyTestResult {
  url: string;
  isAlive: boolean;
  pingMs?: number;
  error?: string;
}

/**
 * Parse proxy URL to extract server and port
 */
function parseProxyUrl(proxyUrl: string): { server: string; port: number } | null {
  try {
    // Handle tg://proxy?server=X&port=Y format
    if (proxyUrl.startsWith('tg://proxy') || proxyUrl.startsWith('tg://socks')) {
      const url = new URL(proxyUrl);
      const server = url.searchParams.get('server');
      const portStr = url.searchParams.get('port');
      
      if (server && portStr) {
        const port = parseInt(portStr, 10);
        if (!isNaN(port) && port > 0 && port <= 65535) {
          return { server, port };
        }
      }
    }
    
    // Handle https://t.me/proxy?server=X&port=Y format
    if (proxyUrl.includes('t.me/proxy') || proxyUrl.includes('t.me/socks')) {
      const url = new URL(proxyUrl);
      const server = url.searchParams.get('server');
      const portStr = url.searchParams.get('port');
      
      if (server && portStr) {
        const port = parseInt(portStr, 10);
        if (!isNaN(port) && port > 0 && port <= 65535) {
          return { server, port };
        }
      }
    }
    
    // For other proxy types (vless, vmess, trojan, ss), 
    // we can't easily test them without implementing full protocol
    // So we'll skip testing and assume they're valid
    return null;
  } catch (error) {
    return null;
  }
}

/**
 * Test a single proxy connection with timeout
 */
async function testProxyConnection(
  server: string,
  port: number,
  timeout: number = 3000
): Promise<{ success: boolean; pingMs?: number; error?: string }> {
  return new Promise((resolve) => {
    const startTime = Date.now();
    const socket = new Socket();
    
    let isResolved = false;
    
    const cleanup = () => {
      if (!isResolved) {
        isResolved = true;
        socket.destroy();
      }
    };
    
    // Set timeout
    const timeoutId = setTimeout(() => {
      cleanup();
      resolve({ success: false, error: 'Connection timeout' });
    }, timeout);
    
    // Handle connection success
    socket.on('connect', () => {
      const pingMs = Date.now() - startTime;
      cleanup();
      clearTimeout(timeoutId);
      resolve({ success: true, pingMs });
    });
    
    // Handle connection errors
    socket.on('error', (error: Error) => {
      cleanup();
      clearTimeout(timeoutId);
      resolve({ success: false, error: error.message });
    });
    
    // Attempt connection
    try {
      socket.connect(port, server);
    } catch (error: any) {
      cleanup();
      clearTimeout(timeoutId);
      resolve({ success: false, error: error.message });
    }
  });
}

/**
 * Test a proxy URL and return result
 */
export async function testProxy(
  proxyUrl: string,
  timeout: number = 3000
): Promise<ProxyTestResult> {
  const parsed = parseProxyUrl(proxyUrl);
  
  // If we can't parse it (e.g., vless/vmess/trojan/ss), skip testing
  if (!parsed) {
    return {
      url: proxyUrl,
      isAlive: true, // Assume valid since we can't test
      pingMs: undefined,
    };
  }
  
  const { server, port } = parsed;
  
  try {
    const result = await testProxyConnection(server, port, timeout);
    
    return {
      url: proxyUrl,
      isAlive: result.success,
      pingMs: result.pingMs,
      error: result.error,
    };
  } catch (error: any) {
    return {
      url: proxyUrl,
      isAlive: false,
      error: error.message,
    };
  }
}

/**
 * Test multiple proxies in parallel and return only alive ones
 */
export async function testProxies(
  proxyUrls: string[],
  timeout: number = 3000,
  logResults: boolean = true
): Promise<string[]> {
  if (proxyUrls.length === 0) {
    return [];
  }
  
  if (logResults) {
    await addActivityLog(
      'scrape',
      'info',
      `Testing ${proxyUrls.length} proxy/proxies for connectivity...`
    );
  }
  
  // Test all proxies in parallel
  const testPromises = proxyUrls.map(url => testProxy(url, timeout));
  const results = await Promise.all(testPromises);
  
  // Filter to only alive proxies
  const aliveProxies: string[] = [];
  const deadProxies: string[] = [];
  
  for (const result of results) {
    if (result.isAlive) {
      aliveProxies.push(result.url);
      if (logResults && result.pingMs !== undefined) {
        await addActivityLog(
          'scrape',
          'success',
          `Proxy alive: ${result.pingMs}ms - ${maskProxyUrl(result.url)}`
        );
      }
    } else {
      deadProxies.push(result.url);
      if (logResults) {
        await addActivityLog(
          'scrape',
          'info',
          `Proxy dead/timeout: ${maskProxyUrl(result.url)} - ${result.error || 'timeout'}`
        );
      }
    }
  }
  
  if (logResults) {
    await addActivityLog(
      'scrape',
      'success',
      `Connectivity check complete: ${aliveProxies.length} alive, ${deadProxies.length} dead/timeout`
    );
  }
  
  return aliveProxies;
}

/**
 * Mask proxy URL for logging (hide full details)
 */
function maskProxyUrl(url: string): string {
  try {
    if (url.includes('server=')) {
      const parsed = new URL(url);
      const server = parsed.searchParams.get('server');
      const port = parsed.searchParams.get('port');
      if (server && port) {
        // Show first 3 chars of server and port
        const maskedServer = server.substring(0, 3) + '***';
        return `${maskedServer}:${port}`;
      }
    }
    // For other formats, just show protocol
    if (url.startsWith('vless://')) return 'vless://***';
    if (url.startsWith('vmess://')) return 'vmess://***';
    if (url.startsWith('trojan://')) return 'trojan://***';
    if (url.startsWith('ss://')) return 'ss://***';
    return 'proxy://***';
  } catch {
    return 'proxy://***';
  }
}

/**
 * Test a batch of proxies with concurrency limit
 */
export async function testProxiesBatch(
  proxyUrls: string[],
  options: {
    timeout?: number;
    concurrency?: number;
    logResults?: boolean;
  } = {}
): Promise<string[]> {
  const {
    timeout = 3000,
    concurrency = 10,
    logResults = true,
  } = options;
  
  if (proxyUrls.length === 0) {
    return [];
  }
  
  const aliveProxies: string[] = [];
  
  // Process in batches to avoid overwhelming the network
  for (let i = 0; i < proxyUrls.length; i += concurrency) {
    const batch = proxyUrls.slice(i, i + concurrency);
    const batchResults = await testProxies(batch, timeout, false);
    aliveProxies.push(...batchResults);
  }
  
  if (logResults) {
    const deadCount = proxyUrls.length - aliveProxies.length;
    await addActivityLog(
      'scrape',
      'success',
      `Batch test complete: ${aliveProxies.length} alive, ${deadCount} dead/timeout`
    );
  }
  
  return aliveProxies;
}
