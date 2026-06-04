/**
 * Telegram User-Bot Session Generator
 * 
 * This script generates a session string for the user-bot to use.
 * Run this once to authenticate, then copy the session string to your config.
 * 
 * Usage:
 *   1. npm install telegram input
 *   2. Edit the credentials below
 *   3. node scripts/generate-session.js
 *   4. Enter the code from Telegram
 *   5. Copy the session string to your bot config
 */

const { TelegramClient } = require('telegram');
const { StringSession } = require('telegram/sessions');
const input = require('input');

// ⚠️ EDIT THESE VALUES
const API_ID = 12345678; // Your API ID from my.telegram.org
const API_HASH = 'your_api_hash_here'; // Your API Hash from my.telegram.org
const PHONE_NUMBER = '+1234567890'; // Your phone number with country code

(async () => {
  console.log('🔐 Telegram User-Bot Session Generator\n');
  
  if (API_ID === 12345678 || API_HASH === 'your_api_hash_here') {
    console.error('❌ Please edit the script and add your real API credentials!');
    console.error('   Get them from: https://my.telegram.org/auth\n');
    process.exit(1);
  }

  const session = new StringSession(''); // Empty session = new login
  const client = new TelegramClient(session, API_ID, API_HASH, {
    connectionRetries: 5,
  });

  console.log('📱 Connecting to Telegram...\n');

  try {
    await client.start({
      phoneNumber: async () => PHONE_NUMBER,
      password: async () => {
        // Called if 2FA is enabled
        return await input.text('🔒 Enter your 2FA password: ');
      },
      phoneCode: async () => {
        // Called to get the login code
        return await input.text('💬 Enter the code you received in Telegram: ');
      },
      onError: (err) => {
        console.error('❌ Authentication error:', err.message);
      },
    });

    console.log('\n✅ Successfully authenticated!\n');
    
    const sessionString = client.session.save();
    console.log('📋 Your session string:\n');
    console.log('─'.repeat(80));
    console.log(sessionString);
    console.log('─'.repeat(80));
    
    console.log('\n📝 Next steps:');
    console.log('   1. Copy the session string above');
    console.log('   2. Update your bot config via POST /api/config:');
    console.log('      {');
    console.log('        "use_userbot": true,');
    console.log(`        "user_api_id": ${API_ID},`);
    console.log(`        "user_api_hash": "${API_HASH}",`);
    console.log(`        "user_phone_number": "${PHONE_NUMBER}",`);
    console.log('        "user_session_string": "<PASTE_SESSION_STRING_HERE>"');
    console.log('      }');
    console.log('   3. Start your bot!\n');

    await client.disconnect();
    console.log('👋 Disconnected. Session saved!\n');
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.error('   Please check your credentials and try again.\n');
    process.exit(1);
  }
})();
