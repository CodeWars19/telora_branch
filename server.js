/**
 * Backend Server for Google Cloud Speech-to-Text
 * 
 * This server receives audio from the frontend via Socket.io and sends it to
 * Google Cloud Speech-to-Text API for transcription.
 * 
 * Setup:
 * 1. Install dependencies: npm install @google-cloud/speech socket.io express cors
 * 2. Create a Service Account in Google Cloud Console
 * 3. Download the Service Account Key JSON file
 * 4. Save it as 'google-credentials.json' in this directory
 *    OR set GOOGLE_APPLICATION_CREDENTIALS environment variable to the JSON file path
 * 5. Run: node server.js
 * 
 * ⚠️ SECURITY WARNING: Never commit google-credentials.json to GitHub or share it publicly!
 *    It gives full access to your Google Cloud account resources.
 *    The file is already in .gitignore - verify it's not tracked: git status
 * 
 * Alternative (less secure, for testing only):
 * - Set GOOGLE_SPEECH_API_KEY environment variable (uses REST API with API key)
 */

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { SpeechClient } from '@google-cloud/speech';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*', // In production, restrict this to your frontend URL
    methods: ['GET', 'POST']
  }
});

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 8080;

// Initialize Google Cloud Speech client
let speechClient = null;
let useApiKey = false;
const GOOGLE_SPEECH_API_KEY = process.env.GOOGLE_SPEECH_API_KEY || '';

// Try to use Service Account Key (recommended)
// First check for environment variable, then default to google-credentials.json
const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || 
                       path.join(__dirname, 'google-credentials.json');

if (fs.existsSync(credentialsPath)) {
  try {
    // Use credentialsPath - Google Cloud SDK handles both absolute and relative paths
    speechClient = new SpeechClient({
      keyFilename: credentialsPath
    });
    console.log(`✅ Using Service Account Key: ${credentialsPath}`);
  } catch (error) {
    console.error('❌ Error loading Service Account Key:', error.message);
    console.error('   Please check that the file exists and is valid JSON.');
  }
} else if (GOOGLE_SPEECH_API_KEY) {
  // Fallback to API key (less secure, for testing only)
  useApiKey = true;
  console.warn('⚠️  Using API Key (less secure). For production, use Service Account Key.');
  console.warn('   Place google-credentials.json in the project root directory.');
} else {
  console.warn('⚠️  WARNING: No authentication method found.');
  console.warn(`   Looking for credentials at: ${credentialsPath}`);
  console.warn('   Option 1 (Recommended): Place google-credentials.json in the project root');
  console.warn('   Option 2: Set GOOGLE_APPLICATION_CREDENTIALS=/path/to/google-credentials.json');
  console.warn('   Option 3 (Testing only): Set GOOGLE_SPEECH_API_KEY=your_api_key');
  console.warn('   Speech recognition will not work without authentication.');
  console.warn('');
  console.warn('   Quick setup:');
  console.warn('   1. Go to Google Cloud Console');
  console.warn('   2. Create a Service Account with "Cloud Speech Client" role');
  console.warn('   3. Download the JSON key file');
  console.warn(`   4. Save it as "google-credentials.json" in: ${__dirname}`);
}

// Store active streams per socket
const activeStreams = new Map();

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  
  let currentLanguageCode = 'es-ES';
  let audioBuffer = [];

  socket.on('start-stream', (data) => {
    console.log('Starting stream for:', socket.id, 'Language:', data.languageCode);
    currentLanguageCode = data.languageCode || 'es-ES';
    audioBuffer = [];
    activeStreams.set(socket.id, { languageCode: currentLanguageCode, buffer: [] });
  });

  socket.on('audio-data', async (base64Audio) => {
    if (!GOOGLE_SPEECH_API_KEY) {
      // Mock transcription if no API key
      return;
    }

    try {
      // Add audio to buffer
      audioBuffer.push(base64Audio);
      
      // Process every 1 second of audio (approximately)
      if (audioBuffer.length >= 4) { // 4 chunks * 250ms = 1 second
        const audioToProcess = audioBuffer.join('');
        audioBuffer = []; // Clear buffer
        
        // Send to Google Cloud Speech-to-Text
        const transcript = await transcribeAudio(audioToProcess, currentLanguageCode);
        
        if (transcript) {
          socket.emit('transcript-data', {
            text: transcript,
            isFinal: true
          });
        }
      }
    } catch (error) {
      console.error('Error processing audio:', error);
      socket.emit('error', { message: 'Failed to process audio' });
    }
  });

  socket.on('end-stream', () => {
    console.log('Ending stream for:', socket.id);
    activeStreams.delete(socket.id);
    audioBuffer = [];
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
    activeStreams.delete(socket.id);
  });
});

/**
 * Transcribe audio using Google Cloud Speech-to-Text API
 */
async function transcribeAudio(base64Audio, languageCode) {
  if (!speechClient && !useApiKey) {
    console.warn('No authentication configured. Cannot transcribe audio.');
    return null;
  }

  try {
    if (speechClient) {
      // Use Google Cloud client library with Service Account (recommended)
      const audioBytes = Buffer.from(base64Audio, 'base64');
      
      const request = {
        audio: {
          content: audioBytes,
        },
        config: {
          encoding: 'WEBM_OPUS',
          sampleRateHertz: 48000, // WebM Opus typically uses 48kHz
          languageCode: languageCode,
          enableAutomaticPunctuation: true,
          model: 'latest_long',
        },
      };

      const [response] = await speechClient.recognize(request);
      
      if (response.results && response.results.length > 0) {
        const transcript = response.results[0].alternatives[0].transcript;
        return transcript.trim();
      }
      
      return null;
    } else if (useApiKey) {
      // Fallback: Use REST API with API key (less secure, for testing)
      const response = await fetch(
        `https://speech.googleapis.com/v1/speech:recognize?key=${GOOGLE_SPEECH_API_KEY}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            config: {
              encoding: 'WEBM_OPUS',
              sampleRateHertz: 48000,
              languageCode: languageCode,
              enableAutomaticPunctuation: true,
              model: 'latest_long',
            },
            audio: {
              content: base64Audio,
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Google Speech API error: ${error.error?.message || 'Unknown error'}`);
      }

      const result = await response.json();
      
      if (result.results && result.results.length > 0) {
        const transcript = result.results[0].alternatives[0].transcript;
        return transcript.trim();
      }
      
      return null;
    }
  } catch (error) {
    console.error('Transcription error:', error);
    throw error;
  }
}

httpServer.listen(PORT, () => {
  console.log('\n🚀 Backend Server Running');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`📍 Server: http://localhost:${PORT}`);
  if (speechClient) {
    const keyPath = credentialsPath === path.join(__dirname, 'google-credentials.json') 
      ? 'google-credentials.json' 
      : credentialsPath;
    console.log(`🔐 Auth: ✅ Service Account Key (${keyPath})`);
  } else if (useApiKey) {
    console.log(`🔑 Auth: ⚠️  API Key (less secure, testing only)`);
  } else {
    console.log(`🔐 Auth: ❌ Not configured`);
    console.log(`   📁 Expected location: ${credentialsPath}`);
  }
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
});

