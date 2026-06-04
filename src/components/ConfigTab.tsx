import { useEffect, useState } from 'react';
import { BotConfig } from '../types';

const DEFAULT_CONFIG: BotConfig = {
  id: '',
  bot_token: '',
  target_channel_id: '',
  channel_signature: '',
  custom_proxy_template: '{{proxy_link}}\n\n{{signature}}',
  hyperlink_text: '',
  scrape_interval: 60,
  is_active: false,
  created_at: '',
  updated_at: '',
};

export function ConfigTab() {
  const [config, setConfig] = useState<BotConfig>(DEFAULT_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchConfig();
  }, []);

  async function fetchConfig() {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const data = await res.json();
        if (data) {
          setConfig(data);
        }
      }
    } catch (error) {
      console.error('Failed to fetch config, using defaults:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    setSaving(true);
    setMessage(null);

    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bot_token: config.bot_token || null,
          target_channel_id: config.target_channel_id || null,
          channel_signature: config.channel_signature || null,
          custom_proxy_template: config.custom_proxy_template || null,
          hyperlink_text: config.hyperlink_text || null,
          scrape_interval: config.scrape_interval,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        if (updated) {
          setConfig(updated);
        }
        setMessage({ type: 'success', text: 'Configuration saved successfully!' });
        setTimeout(() => setMessage(null), 3000);
      } else {
        const error = await res.json();
        setMessage({ type: 'error', text: error.error || 'Failed to save configuration' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save configuration' });
    } finally {
      setSaving(false);
    }
  }

  async function handleStart() {
    setSaving(true);
    try {
      const res = await fetch('/api/bot/start', { method: 'POST' });
      if (res.ok) {
        await fetchConfig();
        setMessage({ type: 'success', text: 'Bot started successfully!' });
      } else {
        const error = await res.json();
        setMessage({ type: 'error', text: error.error || 'Failed to start bot' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to start bot' });
    } finally {
      setSaving(false);
    }
  }

  async function handleStop() {
    setSaving(true);
    try {
      const res = await fetch('/api/bot/stop', { method: 'POST' });
      if (res.ok) {
        await fetchConfig();
        setMessage({ type: 'success', text: 'Bot stopped successfully!' });
      } else {
        const error = await res.json();
        setMessage({ type: 'error', text: error.error || 'Failed to stop bot' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to stop bot' });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Bot Configuration</h2>
          <p className="text-sm text-gray-500 mt-1">
            Configure your Telegram bot credentials and settings
          </p>
        </div>

        <div className="p-6 space-y-6">
          {message && (
            <div
              className={`p-4 rounded-lg ${
                message.type === 'success'
                  ? 'bg-green-50 text-green-800 border border-green-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {message.text}
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Bot Token
            </label>
            <input
              type="password"
              value={config.bot_token || ''}
              onChange={(e) =>
                setConfig({ ...config, bot_token: e.target.value || '' })
              }
              placeholder="Enter your Telegram bot token"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              Get your token from @BotFather on Telegram
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Target Channel ID
            </label>
            <input
              type="text"
              value={config.target_channel_id || ''}
              onChange={(e) =>
                setConfig({ ...config, target_channel_id: e.target.value || '' })
              }
              placeholder="@channel_username or -1001234567890"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              The channel where proxies will be forwarded (e.g., @my_channel or -1001234567890)
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Channel Signature
            </label>
            <input
              type="text"
              value={config.channel_signature || ''}
              onChange={(e) =>
                setConfig({ ...config, channel_signature: e.target.value || '' })
              }
              placeholder="@YourChannel"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              This will be inserted where {'{{signature}}'} appears in the template
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Hyperlink Text
            </label>
            <input
              type="text"
              value={config.hyperlink_text || ''}
              onChange={(e) =>
                setConfig({ ...config, hyperlink_text: e.target.value || '' })
              }
              placeholder="Connect to Proxy"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            />
            <p className="text-xs text-gray-500 mt-1">
              Custom text to display as clickable links for proxy configs (e.g., 'Connect to Proxy' or 'اتصال به پروکسی')
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Scrape Interval (seconds)
            </label>
            <div className="flex items-center space-x-4">
              <input
                type="range"
                min="30"
                max="300"
                step="10"
                value={config.scrape_interval}
                onChange={(e) =>
                  setConfig({ ...config, scrape_interval: parseInt(e.target.value) })
                }
                className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
              />
              <span className="text-sm font-medium text-gray-700 w-16 text-center">
                {config.scrape_interval}s
              </span>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Custom Proxy Template
            </label>
            <textarea
              value={config.custom_proxy_template || ''}
              onChange={(e) =>
                setConfig({ ...config, custom_proxy_template: e.target.value || '' })
              }
              rows={5}
              placeholder="{{proxy_link}}&#10;&#10;{{signature}}"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent font-mono text-sm"
            />
            <p className="text-xs text-gray-500 mt-1">
              Use {'{{proxy_link}}'} and {'{{signature}}'} placeholders
            </p>
          </div>

          <div className="flex items-center space-x-3 pt-4 border-t border-gray-200">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>

            {!config.is_active ? (
              <button
                onClick={handleStart}
                disabled={saving}
                className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Start Bot
              </button>
            ) : (
              <button
                onClick={handleStop}
                disabled={saving}
                className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Stop Bot
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
