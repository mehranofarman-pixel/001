import express from 'express';
import cors from 'cors';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer } from 'http';
import 'dotenv/config';
import routes from './routes';
import { initWebSocket } from './log-broadcaster';
import { getConfig, initializeDatabase, checkDatabaseHealth } from './database';
import { startBot, stopBot } from './bot-engine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Client-Info, Apikey');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(routes);

const frontendDistPath = path.join(__dirname, '..', 'dist');
app.use(express.static(frontendDistPath));

app.get('*', (req, res) => {
  if (!req.path.startsWith('/api') && !req.path.startsWith('/ws')) {
    res.sendFile(path.join(frontendDistPath, 'index.html'));
  }
});

initWebSocket(server);

async function initializeApp() {
  try {
    console.log('========================================');
    console.log('Starting Telegram Proxy Bot Server');
    console.log('========================================');

    console.log('\n[1/3] Checking database health...');
    const health = await checkDatabaseHealth();
    console.log('Database health:', JSON.stringify(health, null, 2));

    if (!health.healthy) {
      console.log('\n[2/3] Database issues detected, initializing...');
      const initSuccess = await initializeDatabase();
      if (!initSuccess) {
        console.error('Database initialization failed, but server will continue...');
      } else {
        console.log('Database initialization complete');
      }
    } else {
      console.log('[2/3] Database is healthy, skipping initialization');
    }

    console.log('\n[3/3] Loading configuration...');
    const config = await getConfig();

    if (config) {
      console.log('Configuration loaded successfully');
      if (config.is_active && config.bot_token && config.target_channel_id) {
        console.log('Auto-starting bot engine...');
        await startBot(config);
      }
    } else {
      console.log('Warning: Could not load configuration, using defaults');
    }

    server.listen(PORT, () => {
      console.log('\n========================================');
      console.log('Server Ready!');
      console.log('========================================');
      console.log(`Server running on port ${PORT}`);
      console.log(`API available at http://localhost:${PORT}/api`);
      console.log(`WebSocket available at ws://localhost:${PORT}/ws`);
      console.log(`Frontend available at http://localhost:${PORT}`);
      console.log('\nDebug Endpoints:');
      console.log(`  GET  http://localhost:${PORT}/api/debug/health`);
      console.log(`  POST http://localhost:${PORT}/api/debug/init-db`);
      console.log(`  POST http://localhost:${PORT}/api/debug/fix-db`);
    });
  } catch (error) {
    console.error('========================================');
    console.error('CRITICAL ERROR during initialization');
    console.error('========================================');
    console.error(error);
    console.error('\nServer will start anyway to allow manual fixes...');
    server.listen(PORT, () => {
      console.log(`\nServer running on port ${PORT} (degraded mode)`);
      console.log('Use /api/debug/fix-db to repair database');
    });
  }
}

process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully...');
  await stopBot();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully...');
  await stopBot();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

initializeApp();
