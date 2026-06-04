import { Router, Request, Response } from 'express';
import {
  getConfig,
  updateConfig,
  getSourceChannels,
  addSourceChannel,
  removeSourceChannel,
  getActivityLogs,
  getStats,
  initializeDatabase,
  repairDatabase,
  checkDatabaseHealth,
} from './database';
import { startBot, stopBot, isBotRunning, testBotToken } from './bot-engine';
import { sanitizeChannelUsername, isValidChannelUsername } from './utils';
import { joinChannel, leaveChannel, getUserClientInfo } from './user-bot-client';

const router = Router();

router.get('/api/config', async (req: Request, res: Response) => {
  try {
    const config = await getConfig();
    if (!config) {
      return res.status(500).json({ error: 'Failed to initialize configuration' });
    }
    res.json(config);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/config', async (req: Request, res: Response) => {
  try {
    const updates = req.body;

    if (updates.bot_token) {
      const tokenTest = await testBotToken(updates.bot_token);
      if (!tokenTest.valid) {
        return res.status(400).json({ error: 'Invalid bot token: ' + tokenTest.error });
      }
    }

    const config = await updateConfig(updates);
    res.json(config);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/api/channels', async (req: Request, res: Response) => {
  try {
    const channels = await getSourceChannels();
    res.json(channels);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/channels', async (req: Request, res: Response) => {
  try {
    const { username: rawUsername } = req.body;
    const username = sanitizeChannelUsername(rawUsername);

    if (!username) {
      return res.status(400).json({ error: 'Channel username is required' });
    }

    if (!isValidChannelUsername(username)) {
      return res.status(400).json({ error: 'Invalid channel username format' });
    }

    const channel = await addSourceChannel(username);
    if (!channel) {
      return res.status(500).json({ error: 'Failed to add channel' });
    }

    res.status(201).json(channel);
  } catch (error: any) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Channel already exists' });
    }
    res.status(500).json({ error: error.message });
  }
});

router.delete('/api/channels/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const success = await removeSourceChannel(id);

    if (!success) {
      return res.status(500).json({ error: 'Failed to remove channel' });
    }

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/api/logs', async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const logs = await getActivityLogs(limit);
    res.json(logs);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/api/stats', async (req: Request, res: Response) => {
  try {
    const stats = await getStats();
    res.json(stats);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/api/status', async (req: Request, res: Response) => {
  try {
    const config = await getConfig();
    const stats = await getStats();

    res.json({
      isRunning: isBotRunning(),
      isConfigured: !!(config?.bot_token && config?.target_channel_id),
      hasChannels: stats.totalChannels > 0,
      hasTemplate: !!(config?.custom_proxy_template),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/bot/start', async (req: Request, res: Response) => {
  try {
    const config = await getConfig();
    if (!config) {
      return res.status(400).json({ error: 'Configuration not found' });
    }

    const success = await startBot(config);
    if (success) {
      res.json({ success: true, message: 'Bot started successfully' });
    } else {
      res.status(400).json({ error: 'Failed to start bot' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/bot/stop', async (req: Request, res: Response) => {
  try {
    await stopBot();
    res.json({ success: true, message: 'Bot stopped successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/bot/test-token', async (req: Request, res: Response) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ error: 'Token is required' });
    }

    const result = await testBotToken(token);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/api/debug/health', async (req: Request, res: Response) => {
  try {
    const health = await checkDatabaseHealth();
    res.json(health);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/debug/fix-db', async (req: Request, res: Response) => {
  try {
    console.log('[DEBUG] Database repair requested via API');
    const result = await repairDatabase();
    if (result.success) {
      res.json({ success: true, message: result.message });
    } else {
      res.status(500).json({ success: false, error: result.message });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/debug/init-db', async (req: Request, res: Response) => {
  try {
    console.log('[DEBUG] Database initialization requested via API');
    const success = await initializeDatabase();
    if (success) {
      res.json({ success: true, message: 'Database initialized successfully' });
    } else {
      res.status(500).json({ success: false, error: 'Failed to initialize database' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// User-bot specific endpoints
router.post('/api/userbot/join-channel', async (req: Request, res: Response) => {
  try {
    const { username } = req.body;
    if (!username) {
      return res.status(400).json({ error: 'Channel username is required' });
    }

    const success = await joinChannel(username);
    if (success) {
      res.json({ success: true, message: `Joined channel @${username}` });
    } else {
      res.status(400).json({ error: 'Failed to join channel' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/api/userbot/leave-channel', async (req: Request, res: Response) => {
  try {
    const { username } = req.body;
    if (!username) {
      return res.status(400).json({ error: 'Channel username is required' });
    }

    const success = await leaveChannel(username);
    if (success) {
      res.json({ success: true, message: `Left channel @${username}` });
    } else {
      res.status(400).json({ error: 'Failed to leave channel' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/api/userbot/info', async (req: Request, res: Response) => {
  try {
    const info = await getUserClientInfo();
    if (info) {
      res.json(info);
    } else {
      res.status(400).json({ error: 'User-bot not running' });
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
