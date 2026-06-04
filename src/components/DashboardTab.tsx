import { useEffect, useState } from 'react';
import { Stats, SystemStatus } from '../types';

export function DashboardTab() {
  const [stats, setStats] = useState<Stats>({
    totalChannels: 0,
    activeChannels: 0,
    totalForwarded: 0,
  });
  const [status, setStatus] = useState<SystemStatus>({
    isRunning: false,
    isConfigured: false,
    hasChannels: false,
    hasTemplate: false,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 5000);
    return () => clearInterval(interval);
  }, []);

  async function fetchData() {
    try {
      const [statsRes, statusRes] = await Promise.all([
        fetch('/api/stats'),
        fetch('/api/status'),
      ]);

      if (statsRes.ok) {
        const statsData = await statsRes.json();
        setStats(statsData);
      }

      if (statusRes.ok) {
        const statusData = await statusRes.json();
        setStatus(statusData);
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  const checklistItems = [
    {
      label: 'Configure Bot Token & Target Channel',
      checked: status.isConfigured,
    },
    {
      label: 'Set Custom Proxy Template',
      checked: status.hasTemplate,
    },
    {
      label: 'Add At Least One Source Channel',
      checked: status.hasChannels,
    },
    {
      label: 'Start the Bot Engine',
      checked: status.isRunning,
    },
  ];

  const progressPercentage = (checklistItems.filter(item => item.checked).length / checklistItems.length) * 100;

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatusCard
          title="System Status"
          value={status.isRunning ? 'Live' : 'Stopped'}
          icon="📡"
          status={status.isRunning ? 'success' : 'warning'}
        />
        <StatusCard
          title="Total Channels"
          value={stats.totalChannels.toString()}
          icon="📡"
          status="info"
        />
        <StatusCard
          title="Active Channels"
          value={stats.activeChannels.toString()}
          icon="✓"
          status="success"
        />
        <StatusCard
          title="Total Forwarded"
          value={stats.totalForwarded.toString()}
          icon="➡️"
          status="info"
        />
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Setup Checklist</h2>
            <p className="text-sm text-gray-500 mt-1">Complete these steps to get started</p>
          </div>
          <div className="flex items-center">
            <span className="text-2xl font-bold text-primary-600 mr-2">
              {progressPercentage}%
            </span>
            <span className="text-sm text-gray-500">complete</span>
          </div>
        </div>

        <div className="w-full bg-gray-200 rounded-full h-2 mb-6">
          <div
            className="bg-primary-600 h-2 rounded-full transition-all duration-500"
            style={{ width: `${progressPercentage}%` }}
          ></div>
        </div>

        <div className="space-y-3">
          {checklistItems.map((item, index) => (
            <div
              key={index}
              className={`flex items-center p-4 rounded-lg border ${
                item.checked
                  ? 'bg-green-50 border-green-200'
                  : 'bg-gray-50 border-gray-200'
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center mr-4 ${
                  item.checked
                    ? 'bg-green-500 text-white'
                    : 'bg-gray-300 text-gray-500'
                }`}
              >
                {item.checked ? (
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <span className="text-xs font-medium">{index + 1}</span>
                )}
              </div>
              <span
                className={`font-medium ${
                  item.checked ? 'text-green-900' : 'text-gray-700'
                }`}
              >
                {item.label}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatusCard({
  title,
  value,
  icon,
  status,
}: {
  title: string;
  value: string;
  icon: string;
  status: 'success' | 'warning' | 'info' | 'error';
}) {
  const statusColors = {
    success: 'text-green-600 bg-green-50',
    warning: 'text-yellow-600 bg-yellow-50',
    info: 'text-blue-600 bg-blue-50',
    error: 'text-red-600 bg-red-50',
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500 mb-1">{title}</p>
          <p className={`text-2xl font-bold ${statusColors[status].split(' ')[0]}`}>
            {value}
          </p>
        </div>
        <div className="text-3xl">{icon}</div>
      </div>
    </div>
  );
}
