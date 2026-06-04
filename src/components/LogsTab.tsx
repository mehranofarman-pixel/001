import { useEffect, useState, useRef } from 'react';
import { ActivityLog } from '../types';

export function LogsTab() {
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'scrape' | 'post' | 'system'>('all');
  const [levelFilter, setLevelFilter] = useState<'all' | 'info' | 'success' | 'error'>('all');
  const logsEndRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    fetchLogs();
    connectWebSocket();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [logs]);

  async function fetchLogs() {
    try {
      const res = await fetch('/api/logs?limit=100');
      if (res.ok) {
        const data = await res.json();
        setLogs(data);
      }
    } catch (error) {
      console.error('Failed to fetch logs:', error);
    } finally {
      setLoading(false);
    }
  }

  function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    wsRef.current = new WebSocket(wsUrl);

    wsRef.current.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        if (data.type === 'initial' || data.type === 'new') {
          const newLogs = data.logs.reverse();
          setLogs((prevLogs) => {
            const combined = [...newLogs, ...prevLogs];
            return combined.slice(0, 200);
          });
        } else if (data.type === 'realtime') {
          addRealtimeLog(data.log);
        }
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error);
      }
    };

    wsRef.current.onerror = (error) => {
      console.error('WebSocket error:', error);
    };

    wsRef.current.onclose = () => {
      setTimeout(() => {
        if (!wsRef.current || wsRef.current.readyState === WebSocket.CLOSED) {
          connectWebSocket();
        }
      }, 3000);
    };
  }

  function addRealtimeLog(log: ActivityLog): void {
    setLogs((prevLogs) => {
      const exists = prevLogs.some((l) => l.id === log.id);
      if (exists) return prevLogs;
      return [log, ...prevLogs].slice(0, 200);
    });
  }

  const filteredLogs = logs.filter((log) => {
    if (filter !== 'all' && log.stage !== filter) return false;
    if (levelFilter !== 'all' && log.level !== levelFilter) return false;
    return true;
  });

  const stageColors = {
    scrape: 'bg-blue-100 text-blue-800',
    post: 'bg-green-100 text-green-800',
    system: 'bg-purple-100 text-purple-800',
  };

  const levelColors = {
    info: 'text-blue-600',
    success: 'text-green-600',
    error: 'text-red-600',
  };

  const stageIcons = {
    scrape: '🔍',
    post: '➡️',
    system: '⚙️',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Activity Logs</h2>
              <p className="text-sm text-gray-500 mt-1">
                Real-time activity monitoring
              </p>
            </div>
            <div className="flex items-center space-x-3">
              <select
                value={filter}
                onChange={(e) => setFilter(e.target.value as any)}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              >
                <option value="all">All Stages</option>
                <option value="scrape">Scrape</option>
                <option value="post">Post</option>
                <option value="system">System</option>
              </select>
              <select
                value={levelFilter}
                onChange={(e) => setLevelFilter(e.target.value as any)}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              >
                <option value="all">All Levels</option>
                <option value="info">Info</option>
                <option value="success">Success</option>
                <option value="error">Error</option>
              </select>
            </div>
          </div>
        </div>

        <div className="p-6">
          <div className="space-y-2 max-h-[600px] overflow-y-auto">
            {filteredLogs.length === 0 ? (
              <div className="text-center py-12 bg-gray-50 rounded-lg">
                <div className="text-gray-400 text-5xl mb-3">📜</div>
                <p className="text-gray-500">No logs to display</p>
              </div>
            ) : (
              filteredLogs.map((log) => (
                <div
                  key={log.id}
                  className={`flex items-start space-x-3 p-3 rounded-lg ${
                    log.level === 'error'
                      ? 'bg-red-50 border border-red-200'
                      : 'bg-gray-50 border border-gray-200'
                  }`}
                >
                  <div className="text-xl">{stageIcons[log.stage]}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center space-x-2 mb-1">
                      <span
                        className={`px-2 py-0.5 text-xs font-medium rounded-full ${
                          stageColors[log.stage]
                        }`}
                      >
                        {log.stage}
                      </span>
                      <span
                        className={`text-xs font-medium ${levelColors[log.level]}`}
                      >
                        {log.level.toUpperCase()}
                      </span>
                      {log.channel_username && (
                        <span className="text-xs text-gray-500">
                          @{log.channel_username}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-gray-700">{log.message}</p>
                  </div>
                  <div className="text-xs text-gray-400 whitespace-nowrap">
                    {new Date(log.created_at).toLocaleTimeString()}
                  </div>
                </div>
              ))
            )}
            <div ref={logsEndRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
