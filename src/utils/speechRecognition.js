/**
 * Cloud Speech Recognition Service
 * 
 * This module handles speech recognition for remote audio streams using cloud services.
 * Currently supports Google Cloud Speech-to-Text, but can be extended for other services.
 */

// Configuration - Set your API key in environment variables or here
const SPEECH_CONFIG = {
  provider: 'google', // 'google', 'aws', 'azure', 'deepgram'
  google: {
    apiKey: import.meta.env.VITE_GOOGLE_SPEECH_API_KEY || '',
    languageCode: 'en-US', // Will be set dynamically
    sampleRateHertz: 16000,
    encoding: 'LINEAR16',
  },
  // Add other providers here as needed
};

/**
 * Initialize speech recognition for a remote audio stream
 * @param {MediaStream} audioStream - The remote audio stream from WebRTC
 * @param {string} languageCode - Language code (e.g., 'es-ES', 'fr-FR', 'ja-JP')
 * @param {Function} onTranscript - Callback when transcript is received
 * @param {Function} onError - Error callback
 * @returns {Object} - Object with stop() method to stop recognition
 */
export async function initializeRemoteSpeechRecognition(
  audioStream,
  languageCode,
  onTranscript,
  onError
) {
  if (SPEECH_CONFIG.provider === 'google') {
    return initializeGoogleSpeechRecognition(
      audioStream,
      languageCode,
      onTranscript,
      onError
    );
  } else {
    throw new Error(`Speech provider ${SPEECH_CONFIG.provider} not implemented`);
  }
}

/**
 * Google Cloud Speech-to-Text implementation
 */
async function initializeGoogleSpeechRecognition(
  audioStream,
  languageCode,
  onTranscript,
  onError
) {
  if (!SPEECH_CONFIG.google.apiKey) {
    throw new Error(
      'Google Speech API key not found. Set VITE_GOOGLE_SPEECH_API_KEY environment variable.'
    );
  }

  // Create audio context
  const audioContext = new (window.AudioContext || window.webkitAudioContext)({
    sampleRate: SPEECH_CONFIG.google.sampleRateHertz,
  });

  // Create media stream source
  const source = audioContext.createMediaStreamSource(audioStream);

  // Create script processor for audio chunks
  const processor = audioContext.createScriptProcessor(4096, 1, 1);
  
  // Buffer for audio chunks (send every ~1-2 seconds)
  let audioBuffer = [];
  let lastSendTime = Date.now();
  const SEND_INTERVAL = 1500; // Send every 1.5 seconds for better accuracy
  const MIN_BUFFER_SIZE = 16000; // Minimum samples before sending (1 second at 16kHz)

  processor.onaudioprocess = (event) => {
    const inputData = event.inputBuffer.getChannelData(0);
    // Convert Float32Array to Int16Array for Google Speech API
    const int16Data = convertFloat32ToInt16(inputData);
    audioBuffer.push(...Array.from(int16Data));
    
    const now = Date.now();
    const bufferSize = audioBuffer.length;
    
    // Send if we have enough data and enough time has passed
    if (bufferSize >= MIN_BUFFER_SIZE && (now - lastSendTime >= SEND_INTERVAL)) {
      const chunkToSend = audioBuffer.slice();
      audioBuffer = []; // Clear buffer
      lastSendTime = now;

      // Send asynchronously without blocking
      sendToGoogleSpeechAPI(chunkToSend, languageCode, onTranscript, onError).catch((error) => {
        console.error('Speech recognition error:', error);
        if (onError) onError(error);
      });
    }
  };

  source.connect(processor);
  processor.connect(audioContext.destination);

  return {
    stop: () => {
      processor.disconnect();
      source.disconnect();
      audioContext.close();
    },
  };
}

/**
 * Convert Float32Array to Int16Array for Google Speech API
 */
function convertFloat32ToInt16(float32Array) {
  const int16Array = new Int16Array(float32Array.length);
  for (let i = 0; i < float32Array.length; i++) {
    // Clamp values to [-1, 1] and convert to 16-bit integer
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return int16Array;
}

/**
 * Send audio chunk to Google Cloud Speech-to-Text API
 */
async function sendToGoogleSpeechAPI(audioData, languageCode, onTranscript, onError) {
  // Convert Int16Array to base64
  const base64Audio = int16ArrayToBase64(audioData);

  const response = await fetch(
    `https://speech.googleapis.com/v1/speech:recognize?key=${SPEECH_CONFIG.google.apiKey}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        config: {
          encoding: SPEECH_CONFIG.google.encoding,
          sampleRateHertz: SPEECH_CONFIG.google.sampleRateHertz,
          languageCode: languageCode,
          enableAutomaticPunctuation: true,
          model: 'latest_long', // Use latest_long for better accuracy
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
    if (transcript && transcript.trim()) {
      onTranscript(transcript.trim());
    }
  }
}

/**
 * Convert Int16Array to base64 string
 */
function int16ArrayToBase64(int16Array) {
  const bytes = new Uint8Array(int16Array.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Alternative: Use Google Speech-to-Text Streaming API (better for real-time)
 * This requires a more complex setup with WebSocket-like connection
 */
export async function initializeGoogleStreamingSpeechRecognition(
  audioStream,
  languageCode,
  onTranscript,
  onError
) {
  // This would use the streaming API which is better for real-time
  // but requires more complex setup. For now, we'll use the recognize API.
  // TODO: Implement streaming API for better real-time performance
  throw new Error('Streaming API not yet implemented. Use initializeRemoteSpeechRecognition instead.');
}

