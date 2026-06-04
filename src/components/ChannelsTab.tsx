import { useEffect, useState } from 'react';
import { SourceChannel } from '../types';

export function ChannelsTab() {
  const [channels, setChannels] = useState<SourceChannel[]>([]);
  const [loading, setLoading] = useState(true);
  const [newChannel, setNewChannel] = useState('');
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchChannels();
  }, []);

  async function fetchChannels() {
    try {
      const res = await fetch('/api/channels');
      if (res.ok) {
        const data = await res.json();
        setChannels(data);
      }
    } catch (error) {
      console.error('Failed to fetch channels:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleAdd() {
    if (!newChannel.trim()) return;

    setAdding(true);
    setMessage(null);

    try {
      const res = await fetch('/api/channels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: newChannel }),
      });

      if (res.ok) {
        const added = await res.json();
        setChannels([added, ...channels]);
        setNewChannel('');
        setMessage({ type: 'success', text: 'Channel added successfully!' });
      } else {
        const error = await res.json();
        setMessage({ type: 'error', text: error.error || 'Failed to add channel' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to add channel' });
    } finally {
      setAdding(false);
      setTimeout(() => setMessage(null), 3000);
    }
  }

  async function handleRemove(id: string, username: string) {
    if (!confirm(`Remove channel @${username}?`)) return;

    try {
      const res = await fetch(`/api/channels/${id}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        setChannels(channels.filter((c) => c.id !== id));
        setMessage({ type: 'success', text: 'Channel removed successfully!' });
      } else {
        const error = await res.json();
        setMessage({ type: 'error', text: error.error || 'Failed to remove channel' });
      }
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to remove channel' });
    }

    setTimeout(() => setMessage(null), 3000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Source Channels</h2>
          <p className="text-sm text-gray-500 mt-1">
            Manage public Telegram channels to scrape for proxy links
          </p>
        </div>

        <div className="p-6">
          {message && (
            <div
              className={`mb-4 p-4 rounded-lg ${
                message.type === 'success'
                  ? 'bg-green-50 text-green-800 border border-green-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {message.text}
            </div>
          )}

          <div className="flex items-center space-x-3 mb-6">
            <div className="flex-1">
              <input
                type="text"
                value={newChannel}
                onChange={(e) => setNewChannel(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleAdd()}
                placeholder="@channel_username or https://t.me/username"
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              />
            </div>
            <button
              onClick={handleAdd}
              disabled={adding || !newChannel.trim()}
              className="px-6 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {adding ? 'Adding...' : 'Add Channel'}
            </button>
          </div>

          {channels.length === 0 ? (
            <div className="text-center py-12 bg-gray-50 rounded-lg">
              <div className="text-gray-400 text-5xl mb-3">📡</div>
              <p className="text-gray-500">No source channels added yet</p>
              <p className="text-sm text-gray-400 mt-1">
                Add a public Telegram channel to start scraping proxy links
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {channels.map((channel) => (
                <div
                  key={channel.id}
                  className="flex items-center justify-between p-4 bg-gray-50 rounded-lg border border-gray-200 hover:border-primary-300 transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center text-primary-600 font-bold">
                      @{channel.username.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">@{channel.username}</p>
                      <p className="text-xs text-gray-500">
                        Added {new Date(channel.created_at).toLocaleDateString()}
                        {channel.last_scraped_at && (
                          <> · Last scraped {new Date(channel.last_scraped_at).toLocaleString()}</>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center space-x-3">
                    <span
                      className={`px-2 py-1 text-xs rounded-full ${
                        channel.is_active
                          ? 'bg-green-100 text-green-700'
                          : 'bg-gray-200 text-gray-600'
                      }`}
                    >
                      {channel.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <button
                      onClick={() => handleRemove(channel.id, channel.username)}
                      className="text-red-600 hover:text-red-700 text-sm font-medium"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
