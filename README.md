# Telora - Real-time Video Translation Platform

A video calling platform with real-time speech translation using WebRTC (PeerJS) and Google Cloud Speech-to-Text.

## 🚀 Quick Start Guide

### Prerequisites

- **Node.js** (v16 or higher)
- **npm** (comes with Node.js)
- **Google Cloud Account** (for Speech-to-Text API)

### Step 1: Install Dependencies

```bash
npm install
```

This will install all required dependencies including:
- React & Vite (frontend)
- Express & Socket.io (backend)
- PeerJS (WebRTC)
- Google Cloud Speech SDK

### Step 2: Set Up Google Cloud Speech-to-Text

You need a Google Cloud Service Account Key to enable speech recognition.

**Option A: Service Account Key (Recommended for Production)**

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable the **Cloud Speech-to-Text API**:
   - Go to "APIs & Services" → "Library"
   - Search for "Cloud Speech-to-Text API"
   - Click "Enable"
4. Go to **IAM & Admin** → **Service Accounts**
5. Click "Create Service Account"
6. Give it a name (e.g., "telora-speech-service")
7. Grant the role: **"Cloud Speech Client"**
8. Click "Done"
9. Click on the created service account
10. Go to the "Keys" tab
11. Click "Add Key" → "Create new key"
12. Select "JSON" format
13. Download the JSON file
14. Save it as `google-credentials.json` in the project root directory (same folder as `server.js`)

**Option B: API Key (Testing Only)**

For quick testing, you can use an API key:
```bash
# Windows PowerShell
$env:GOOGLE_SPEECH_API_KEY="your_api_key_here"

# Windows CMD
set GOOGLE_SPEECH_API_KEY=your_api_key_here

# Linux/Mac
export GOOGLE_SPEECH_API_KEY=your_api_key_here
```

⚠️ **Security Note**: Never commit `google-credentials.json` to version control. It's already in `.gitignore`.

For detailed setup instructions, see [SERVICE_ACCOUNT_SETUP.md](./SERVICE_ACCOUNT_SETUP.md).

### Step 3: Start the Backend Server

Open a terminal and run:

```bash
npm run server
```

You should see:
```
🚀 Backend Server Running
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📍 Server: http://localhost:8080
🔐 Auth: ✅ Service Account Key (google-credentials.json)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

Keep this terminal running!

### Step 4: Start the Frontend

Open a **new terminal** and run:

```bash
npm run dev
```

The app will open at `http://localhost:5173` (or another port if 5173 is busy).

### Step 5: Make a Call

To test the video call functionality, you need **two devices or browser windows**:

1. **Device 1 (Caller):**
   - Open the app in your browser
   - Note your **Peer ID** (shown on the screen)
   - Select the language the other person will speak
   - Share your Peer ID with Device 2

2. **Device 2 (Receiver):**
   - Open the app in another browser/device
   - Paste Device 1's Peer ID in the input field
   - Click the call button

3. **Device 1:**
   - Click **Answer** when the incoming call notification appears

4. **Both devices:**
   - You should now see each other's video
   - Speak in the selected language to see real-time transcripts and translations

## 📋 Available Scripts

- `npm run dev` - Start the frontend development server
- `npm run build` - Build the frontend for production
- `npm run preview` - Preview the production build
- `npm run server` - Start the backend server (port 8080)
- `npm run lint` - Run ESLint to check code quality

## 🏗️ Architecture

- **Frontend (React)**: Uses PeerJS for peer-to-peer video calling
- **Backend (Node.js)**: Receives audio via Socket.io and sends to Google Cloud Speech-to-Text
- **PeerJS**: Handles WebRTC connections between clients
- **Socket.io**: Real-time communication between frontend and backend
- **Google Cloud Speech-to-Text**: Transcribes audio in real-time

## 🔧 Configuration

### Backend URL

The frontend connects to `http://localhost:8080` by default.

To change it:
- Set environment variable: `VITE_BACKEND_URL=http://your-server:8080`
- Or edit `src/App.jsx` line 24

### Supported Languages

Currently supports:
- 🇪🇸 Spanish
- 🇫🇷 French
- 🇯🇵 Japanese
- 🇩🇪 German
- 🇨🇳 Chinese
- 🇮🇹 Italian

The app translates from these languages to English.

## 🐛 Troubleshooting

### Backend won't start
- Make sure port 8080 is not in use
- Check that `google-credentials.json` exists (or set `GOOGLE_SPEECH_API_KEY`)
- Look for error messages in the terminal

### "Failed to connect to backend"
- Ensure the backend server is running (`npm run server`)
- Check the browser console for connection errors
- Verify `BACKEND_URL` in `src/App.jsx` matches your backend server

### No transcripts appearing
- Verify Google Cloud credentials are set up correctly
- Check backend logs for errors
- Make sure the remote user is speaking clearly
- Check that the correct language is selected

### "Peer not available" error
- Both devices need internet access (PeerJS uses peer servers)
- Verify the Peer ID is correct
- Try refreshing both pages
- Check firewall settings

### Camera/Microphone not working
- Grant browser permissions for camera/microphone
- Check browser settings
- Try a different browser (Chrome or Firefox recommended)
- Ensure no other apps are using the camera/microphone

### Video not displaying
- Check browser console for errors
- Ensure WebRTC is supported in your browser
- Try refreshing the page
- On mobile, ensure the app is using HTTPS (production) or localhost

## 🌐 Production Deployment

### Backend Deployment

Deploy to services like:
- **Heroku**: `heroku create your-app && git push heroku main`
- **Railway**: Connect your GitHub repo
- **Render**: Create a new Web Service

Set environment variables:
- `GOOGLE_APPLICATION_CREDENTIALS` or `GOOGLE_SPEECH_API_KEY`
- `PORT` (optional, defaults to 8080)

### Frontend Deployment

1. Update `VITE_BACKEND_URL` to your deployed backend URL
2. Build: `npm run build`
3. Deploy the `dist` folder to:
   - Vercel
   - Netlify
   - Cloudflare Pages
   - Or any static hosting service

### Security Checklist

- ✅ Use HTTPS/WSS in production
- ✅ Restrict CORS to your frontend domain
- ✅ Never expose API keys in client-side code
- ✅ Add authentication to prevent abuse
- ✅ Implement rate limiting to control costs
- ✅ Keep dependencies up to date

## 📚 Additional Resources

- [PeerJS Documentation](https://peerjs.com/docs)
- [Google Cloud Speech-to-Text](https://cloud.google.com/speech-to-text/docs)
- [Socket.io Documentation](https://socket.io/docs/v4/)
- [NEW_IMPLEMENTATION_SETUP.md](./NEW_IMPLEMENTATION_SETUP.md) - Detailed implementation guide

## 📝 License

This project is provided as-is for educational purposes.

## 🤝 Contributing

Feel free to submit issues or pull requests to improve the project!
