import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';
import { getActivityLogs } from './database';

let wss: WebSocketServer | null = null;
const clients: Set<WebSocket> = new Set();

export function initWebSocket(server: Server): void {
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    clients.add(ws);

    ws.on('close', () => {
      clients.delete(ws);
    });

    ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      clients.delete(ws);
    });

    (async () => {
      try {
        const recentLogs = await getActivityLogs(50);
        ws.send(JSON.stringify({ type: 'initial', logs: recentLogs }));
      } catch (error) {
        console.error('Error fetching initial logs:', error);
      }
    })();
  });

  startLogPolling();
}

function startLogPolling(): void {
  let lastLogId: string | null = null;

  setInterval(async () => {
    try {
      const logs = await getActivityLogs(5);
      const newLogs = lastLogId
        ? logs.filter(log => log.id !== lastLogId && logs.findIndex(l => l.id === lastLogId) === -1)
        : [];

      if (newLogs.length > 0) {
        lastLogId = newLogs[0].id;
        broadcast({ type: 'new', logs: newLogs });
      } else if (logs.length > 0 && !lastLogId) {
        lastLogId = logs[0].id;
      }
    } catch (error) {
      console.error('Error polling logs:', error);
    }
  }, 1000);
}

function broadcast(data: any): void {
  const message = JSON.stringify(data);

  clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}
