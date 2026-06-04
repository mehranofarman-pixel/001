# Proxy Connection Tester & Ping Checker 🔍

## Overview

The bot now includes an **automatic proxy testing system** that filters out dead or unreachable proxies before forwarding them to your target channel. This ensures only working proxies are posted.

## How It Works

### Connection Testing Flow

```
Extract Proxy URLs from Message
    ↓
Parse Proxy (Extract Server IP & Port)
    ↓
Test TCP Socket Connection (3s timeout)
    ↓
Calculate Ping Time (if connected)
    ↓
Filter: Keep Only Alive Proxies
    ↓
Forward ONLY Working Proxies
```

### Features

✅ **Rapid TCP Connection Check** - Tests each proxy's server:port combination  
✅ **Strict Timeout** - 3 second timeout per proxy (configurable)  
✅ **Ping Calculation** - Measures response time in milliseconds  
✅ **Concurrent Testing** - Tests multiple proxies in parallel (default: 5 at a time)  
✅ **Dead Proxy Filtering** - Silently discards unreachable proxies  
✅ **Protocol Support** - Tests `tg://proxy`, `tg://socks`, and `t.me/` variants  
✅ **Smart Skipping** - Skips testing for complex protocols (vless, vmess, trojan, ss) that require full protocol implementation  
✅ **Detailed Logging** - Logs ping times and failure reasons  

## Supported Proxy Types

### Testable Proxies
- ✅ **MTProto/SOCKS** - `tg://proxy?server=X&port=Y`
- ✅ **MTProto/SOCKS** - `tg://socks?server=X&port=Y`
- ✅ **MTProto/SOCKS** - `https://t.me/proxy?server=X&port=Y`
- ✅ **MTProto/SOCKS** - `https://t.me/socks?server=X&port=Y`

### Auto-Assumed Valid (Skipped Testing)
- ⏭️ **VLESS** - `vless://...` (requires full VLESS protocol)
- ⏭️ **VMess** - `vmess://...` (requires full VMess protocol)
- ⏭️ **Trojan** - `trojan://...` (requires full Trojan protocol)
- ⏭️ **Shadowsocks** - `ss://...` (requires full SS protocol)

*These are assumed valid and forwarded without testing, as implementing full protocol checks would be complex.*

## Configuration

### Timeout Setting
Default: **3 seconds** per proxy

To customize, modify in `server/proxy-tester.ts`:
```typescript
const aliveProxies = await testProxiesBatch(proxyLinks, {
  timeout: 5000, // 5 seconds instead of 3
  concurrency: 5,
  logResults: true,
});
```

### Concurrency Setting
Default: **5 proxies tested simultaneously**

Adjust based on your server's network capacity:
```typescript
const aliveProxies = await testProxiesBatch(proxyLinks, {
  timeout: 3000,
  concurrency: 10, // Test 10 at a time
  logResults: true,
});
```

## Integration Points

The proxy tester is integrated into **all extraction paths**:

### 1. User-Bot Real-Time Listener
When a new message arrives via MTProto:
```typescript
// Extract proxies from entities
const proxyLinks = extractProxyLinksFromUserBotMessage(message);

// Test proxies
const aliveProxies = await testProxiesBatch(proxyLinks, { ... });

// Forward only alive proxies
await forwardProxyLinks(config, aliveProxies, channelUsername);
```

### 2. Bot API Listener
When bot receives channel post (if admin):
```typescript
const proxyLinks = extractProxyLinksFromEntities(message);
const aliveProxies = await testProxiesBatch(proxyLinks, { ... });
await forwardProxyLinks(config, aliveProxies, chatUsername);
```

### 3. Web Scraping Cycle
During periodic scraping:
```typescript
const textLinks = extractProxyLinks(post.text, post.htmlContent);
const aliveProxies = await testProxiesBatch(textLinks, { ... });
await forwardProxyLinks(config, aliveProxies, channel.username);
```

## Log Messages

### Success Messages
```
✅ Testing 5 proxy/proxies for connectivity...
✅ Proxy alive: 127ms - 1.2.***:443
✅ Proxy alive: 89ms - 2.3.***:8080
✅ Connectivity check complete: 2 alive, 3 dead/timeout
✅ Forwarded 2 config(s)
```

### Filtering Messages
```
ℹ️ Proxy dead/timeout: 1.2.***:443 - Connection timeout
ℹ️ Proxy dead/timeout: 3.4.***:1080 - ECONNREFUSED
ℹ️ Filtered out 3 dead proxy/proxies
```

### All Dead Scenario
```
ℹ️ All 5 proxy/proxies failed connectivity test. Skipping forward.
```
*Post is still marked as processed to avoid re-checking.*

## Technical Details

### Test Function: `testProxy()`
Tests a single proxy and returns detailed result:
```typescript
const result = await testProxy('tg://proxy?server=1.2.3.4&port=443', 3000);
// result = {
//   url: 'tg://proxy?server=1.2.3.4&port=443',
//   isAlive: true,
//   pingMs: 127,
//   error: undefined
// }
```

### Batch Function: `testProxiesBatch()`
Tests multiple proxies with concurrency control:
```typescript
const aliveProxies = await testProxiesBatch(
  ['tg://proxy?...', 'tg://socks?...'],
  {
    timeout: 3000,      // Timeout per proxy
    concurrency: 5,     // Max parallel tests
    logResults: true,   // Log each result
  }
);
// Returns: ['tg://proxy?...'] // Only alive ones
```

### Parse Function: `parseProxyUrl()`
Extracts server and port from proxy URL:
```typescript
const parsed = parseProxyUrl('tg://proxy?server=1.2.3.4&port=443');
// Returns: { server: '1.2.3.4', port: 443 }
```

### Socket Test Implementation
```typescript
const socket = new Socket();
socket.setTimeout(3000);
socket.connect(port, server);

socket.on('connect', () => {
  const pingMs = Date.now() - startTime;
  resolve({ success: true, pingMs });
});

socket.on('error', (error) => {
  resolve({ success: false, error: error.message });
});
```

## Performance Considerations

### Network Impact
- **Timeout**: 3 seconds max per proxy
- **Concurrency**: 5 simultaneous connections
- **Example**: Testing 10 proxies takes ~6 seconds (2 batches of 5)

### Optimization Tips

**High Volume Channels (100+ proxies/post)**:
```typescript
// Increase concurrency
concurrency: 20, // Test 20 at once

// Reduce timeout
timeout: 2000, // 2 seconds
```

**Low-Speed Networks**:
```typescript
// Decrease concurrency
concurrency: 3, // Test 3 at once

// Increase timeout
timeout: 5000, // 5 seconds
```

**Skip Testing Entirely** (not recommended):
Comment out the testing logic in `bot-engine.ts`:
```typescript
// const aliveProxies = await testProxiesBatch(proxyLinks, { ... });
const aliveProxies = proxyLinks; // Forward all without testing
```

## Error Handling

### Connection Refused
```
Proxy dead/timeout: 1.2.***:443 - ECONNREFUSED
```
*Proxy server is not listening on that port.*

### Timeout
```
Proxy dead/timeout: 1.2.***:443 - Connection timeout
```
*Proxy didn't respond within 3 seconds.*

### Network Unreachable
```
Proxy dead/timeout: 1.2.***:443 - ENETUNREACH
```
*Network route to proxy doesn't exist.*

### DNS Resolution Failed
```
Proxy dead/timeout: example.com:443 - ENOTFOUND
```
*Domain name couldn't be resolved to IP.*

## Privacy & Security

### URL Masking in Logs
Proxy URLs are masked in logs for security:
```typescript
// Original: tg://proxy?server=1.2.3.4&port=443
// Logged as: 1.2.***:443
```

Only first 3 characters of server shown in logs.

### No Data Transmission
The connection test **only connects** to the socket - it doesn't send any data or attempt authentication. It simply verifies the port is open and accepting connections.

## Troubleshooting

### All Proxies Fail Even Though They Work
**Possible Causes:**
1. **Firewall blocking outbound connections** - Check server firewall rules
2. **Timeout too strict** - Increase timeout to 5-10 seconds
3. **Network latency** - Test from a server closer to proxy locations
4. **Rate limiting** - Decrease concurrency to avoid overwhelming network

**Solution:**
```typescript
timeout: 10000, // 10 seconds
concurrency: 2, // Only 2 at a time
```

### Testing Takes Too Long
**Possible Causes:**
1. Many dead proxies timing out (each waits 3s)
2. Low concurrency setting

**Solution:**
```typescript
timeout: 1500, // Reduce to 1.5 seconds
concurrency: 10, // Increase to 10
```

### Bot Posts Same Dead Proxies Repeatedly
**Issue:** Post not being marked as processed

**Check:**
```typescript
await addProcessedPost(postId, channelUsername, proxyLinks[0]);
```
Ensure this line executes even when all proxies fail.

## API Functions

### `testProxy(url, timeout)`
Test a single proxy.

**Parameters:**
- `url` (string) - Proxy URL
- `timeout` (number) - Timeout in ms (default: 3000)

**Returns:** `Promise<ProxyTestResult>`
```typescript
{
  url: string;
  isAlive: boolean;
  pingMs?: number;
  error?: string;
}
```

### `testProxies(urls, timeout, logResults)`
Test multiple proxies in parallel.

**Parameters:**
- `urls` (string[]) - Array of proxy URLs
- `timeout` (number) - Timeout per proxy in ms
- `logResults` (boolean) - Whether to log results

**Returns:** `Promise<string[]>` - Array of alive proxy URLs

### `testProxiesBatch(urls, options)`
Test proxies with concurrency control (recommended).

**Parameters:**
- `urls` (string[]) - Array of proxy URLs
- `options.timeout` (number) - Timeout per proxy (default: 3000)
- `options.concurrency` (number) - Max parallel tests (default: 10)
- `options.logResults` (boolean) - Log results (default: true)

**Returns:** `Promise<string[]>` - Array of alive proxy URLs

## Example Usage

### Basic Test
```typescript
import { testProxy } from './proxy-tester';

const result = await testProxy('tg://proxy?server=1.2.3.4&port=443');
if (result.isAlive) {
  console.log(`Proxy alive with ${result.pingMs}ms ping`);
}
```

### Batch Test
```typescript
import { testProxiesBatch } from './proxy-tester';

const proxies = [
  'tg://proxy?server=1.2.3.4&port=443',
  'tg://socks?server=5.6.7.8&port=1080',
];

const alive = await testProxiesBatch(proxies, {
  timeout: 5000,
  concurrency: 2,
  logResults: true,
});

console.log(`${alive.length} proxies are working`);
```

## Future Enhancements

Potential improvements for future versions:

- [ ] **VLESS/VMess/Trojan Testing** - Implement full protocol handshake
- [ ] **Health Score** - Track proxy reliability over time
- [ ] **Speed Testing** - Measure actual throughput, not just ping
- [ ] **Geo-Location** - Show proxy location in logs
- [ ] **Configurable via API** - Allow timeout/concurrency settings via UI
- [ ] **Retry Logic** - Re-test failed proxies once before discarding
- [ ] **Blacklist** - Permanently skip known-dead proxy servers

## Summary

The proxy tester ensures **only working proxies reach your target channel**, improving the quality of your proxy feed and reducing clutter from dead configurations.

**Key Benefits:**
- ✅ No dead proxies forwarded
- ✅ Automatic filtering
- ✅ Detailed logging
- ✅ Fast testing (3s per proxy)
- ✅ Works with all extraction methods
- ✅ Zero configuration required (works out of the box)

Happy proxy testing! 🚀
