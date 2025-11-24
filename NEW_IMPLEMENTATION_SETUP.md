# New Implementation Setup Guide

This guide explains how to use the new PeerJS + Socket.io implementation.

## Architecture

- **Frontend (React)**: Uses PeerJS for peer-to-peer video calling
- **Backend (Node.js)**: Uses Socket.io to receive audio and send to Google Cloud Speech-to-Text
- **Google Cloud**: Transcribes the remote user's speech

## Quick Start

### Step 1: Set Up Backend Server

**You need a Google Cloud Service Account Key (JSON file) for authentication.**

1. **Create a Service Account Key:**
   - Follow the detailed guide in `SERVICE_ACCOUNT_SETUP.md`
   - Or quick steps:
     - Go to [Google Cloud Console](https://console.cloud.google.com/)
     - Create a Service Account with "Cloud Speech Client" role
     - Download the JSON key file
     - Save it as `service-account-key.json` in the project root

2. **Start the backend server:**
   ```bash
   npm run server
   ```

   You should see:
   ```
   🚀 Backend Server Running
   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   📍 Server: http://localhost:8080
   🔐 Auth: ✅ Service Account Key (service-account-key.json)
   ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
   ```

**Alternative (Testing Only):**
If you want to test quickly without a Service Account, you can use an API key:
```bash
export GOOGLE_SPEECH_API_KEY=your_api_key_here
```
⚠️ This is less secure and not recommended for production.

### Step 2: Start Frontend

In a **new terminal**:
```bash
npm run dev
```

### Step 3: Connect Two Devices

1. **Device 1 (Caller):**
   - Open the app (e.g., `http://localhost:5173`)
   - Copy your Peer ID
   - Select the language the other person speaks
   - Share your Peer ID with Device 2

2. **Device 2 (Receiver):**
   - Open the app
   - Paste Device 1's Peer ID
   - Click the call button

3. **Device 1:**
   - Answer the incoming call

4. **Both devices should now:**
   - See each other's video
   - Hear each other's audio
   - See real-time transcripts (from Device 2's speech)

## How It Works

1. **PeerJS** establishes a peer-to-peer WebRTC connection for video/audio
2. **MediaRecorder** captures the remote user's audio stream
3. **Socket.io** sends audio chunks to the backend server
4. **Backend** forwards audio to Google Cloud Speech-to-Text
5. **Backend** sends transcripts back to the frontend via Socket.io
6. **Frontend** displays transcripts and translates them

## Configuration

### Backend URL

The frontend connects to the backend at `http://localhost:8080` by default.

To change it, set the environment variable:
```bash
export VITE_BACKEND_URL=http://your-server:8080
```

Or edit `src/App.jsx`:
```javascript
const BACKEND_URL = 'http://your-server:8080';
```

### For Production

1. **Deploy backend server** to a cloud service (Heroku, Railway, Render, etc.)
2. **Update frontend** to point to your deployed backend URL
3. **Use HTTPS/WSS** for secure connections
4. **Add authentication** to prevent abuse
5. **Set up rate limiting** to control costs

## Troubleshooting

### "Failed to connect to backend"

- Make sure the backend server is running (`npm run server`)
- Check that the backend URL is correct
- Check browser console for connection errors

### "No transcripts appearing"

- Check that `GOOGLE_SPEECH_API_KEY` is set in the backend
- Check backend server logs for errors
- Make sure the remote user is speaking
- Check browser console for Socket.io errors

### "Peer not available"

- Make sure both devices have internet access (PeerJS needs internet)
- Check that the Peer ID is correct
- Try refreshing both pages and generating a new Peer ID

### Audio not working

- Check browser permissions for microphone
- Make sure both devices have granted microphone access
- Check that the remote user's microphone is working

## Differences from Old Implementation

### Old Implementation:
- Used WebRTCManager wrapper
- Client-side speech recognition (limited to Web Speech API)
- More complex setup

### New Implementation:
- Direct PeerJS usage (simpler)
- Backend-based speech recognition (Google Cloud)
- Better real-time performance
- Supports more languages

## Next Steps

- [ ] Set up Google Cloud API key
- [ ] Start backend server
- [ ] Start frontend
- [ ] Test with two devices
- [ ] Deploy to production (optional)

## Production Deployment

### Backend Deployment

1. **Deploy to Heroku/Railway/Render:**
   ```bash
   # Example for Heroku
   heroku create your-app-name
   heroku config:set GOOGLE_SPEECH_API_KEY=your_key
   git push heroku main
   ```

2. **Update frontend:**
   - Set `VITE_BACKEND_URL` to your deployed backend URL
   - Rebuild: `npm run build`

### Security Considerations

- ✅ Never expose API keys in client-side code
- ✅ Use environment variables for sensitive data
- ✅ Add authentication to backend
- ✅ Implement rate limiting
- ✅ Use HTTPS/WSS in production
- ✅ Restrict CORS to your frontend domain

