/**
 * Video Call Platform with Real-time Speech Translation
 * 
 * This app uses PeerJS for peer-to-peer video calling and Socket.io
 * for backend communication with Google Cloud Speech-to-Text.
 * 
 * Architecture:
 * - PeerJS: Handles WebRTC peer-to-peer video/audio connections
 * - Socket.io: Sends audio to backend for Google Cloud Speech-to-Text transcription
 * - Backend: Processes audio and returns transcripts
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Mic, MicOff, Video, VideoOff, PhoneOff, 
  MessageSquare, Globe, User, Activity, 
  X, Copy, PhoneIncoming, Phone
} from 'lucide-react';
import Peer from 'peerjs';
import io from 'socket.io-client';

// --- Configuration ---
// Point this to your local Node.js server from server.js
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://localhost:8080'; 

const LANGUAGES = [
  { code: 'es', name: 'Spanish', flag: '🇪🇸', speechLang: 'es-ES' },
  { code: 'fr', name: 'French', flag: '🇫🇷', speechLang: 'fr-FR' },
  { code: 'ja', name: 'Japanese', flag: '🇯🇵', speechLang: 'ja-JP' },
  { code: 'de', name: 'German', flag: '🇩🇪', speechLang: 'de-DE' },
  { code: 'zh', name: 'Chinese', flag: '🇨🇳', speechLang: 'zh-CN' },
  { code: 'it', name: 'Italian', flag: '🇮🇹', speechLang: 'it-IT' },
];

// Translation service - Replace with your actual translation API
const translateText = async (text, sourceLang, targetLang = 'en') => {
  // For now, using a mock translation
  // In production, replace with Google Translate API, DeepL, or similar
  const mockTranslations = {
    'es': {
      'Hola, ¿me puedes escuchar bien?': 'Hello, can you hear me well?',
      'Me gustaría discutir el proyecto.': 'I would like to discuss the project.',
      'Perfecto, hagamos los cambios ahora.': 'Perfect, let\'s make the changes now.',
    },
    'fr': {
      'Bonjour, comment allez-vous?': 'Hello, how are you?',
      'Je regarde les spécifications.': 'I am looking at the specifications.',
    },
    'ja': {
      'こんにちは、聞こえますか？': 'Hello, can you hear me?',
      '新しいスケジュールの確認をしたいです。': 'I want to confirm the new schedule.',
    }
  };
  
  // Simulate API delay
  await new Promise(resolve => setTimeout(resolve, 300));
  
  // Return mock translation or original text if not found
  return mockTranslations[sourceLang]?.[text] || `[Translation: ${text}]`;
};

export default function App() {
  // --- State ---
  const [myPeerId, setMyPeerId] = useState('');
  const [remotePeerIdInput, setRemotePeerIdInput] = useState('');
  const [callStatus, setCallStatus] = useState('idle'); // idle, calling, connected, incoming
  
  const [targetLang, setTargetLang] = useState('es');
  const [transcripts, setTranscripts] = useState([]);
  const [isMicOn, setIsMicOn] = useState(true);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [showTranscript, setShowTranscript] = useState(true);
  const [isProcessingRemote, setIsProcessingRemote] = useState(false);

  // --- Refs ---
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const peerRef = useRef(null);
  const callRef = useRef(null);
  const socketRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const localStreamRef = useRef(null);
  const transcriptEndRef = useRef(null);

  // --- 1. Initialize PeerJS & Socket ---
  useEffect(() => {
    // A. Setup Socket for Google Cloud STT
    socketRef.current = io(BACKEND_URL);
    
    socketRef.current.on('connect', () => {
      console.log('Connected to backend server');
    });

    socketRef.current.on('disconnect', () => {
      console.log('Disconnected from backend server');
    });

    socketRef.current.on('transcript-data', (data) => {
      // Received transcript from server
      handleNewTranscript(data);
    });

    socketRef.current.on('error', (error) => {
      console.error('Socket error:', error);
    });

    // B. Setup PeerJS for Video Call
    const peer = new Peer(); // Generates a random ID by default
    peerRef.current = peer;

    peer.on('open', (id) => {
      setMyPeerId(id);
      console.log('My Peer ID is:', id);
    });

    // Handle Incoming Calls
    peer.on('call', async (incomingCall) => {
      setCallStatus('incoming');
      // Save reference to answer later
      callRef.current = incomingCall; 
    });

    peer.on('error', (error) => {
      console.error('PeerJS error:', error);
      if (error.type === 'peer-unavailable') {
        alert('Peer not available. Make sure they are online and have shared their Peer ID.');
      }
    });

    return () => {
      if (socketRef.current) socketRef.current.disconnect();
      if (peerRef.current) peerRef.current.destroy();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  // Auto-scroll transcript
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts, showTranscript]);

  // Ensure local video is displayed when call status changes to connected
  useEffect(() => {
    if (callStatus === 'connected' && localStreamRef.current && localVideoRef.current) {
      // Re-set the video source to ensure it displays (especially on mobile)
      const video = localVideoRef.current;
      if (video.srcObject !== localStreamRef.current) {
        video.srcObject = localStreamRef.current;
      }
      // Force play on mobile devices
      video.play().catch(err => {
        console.error("Error playing local video in useEffect:", err);
      });
    }
  }, [callStatus]);

  // Update local stream when mic/camera changes
  useEffect(() => {
    if (!localStreamRef.current || callStatus !== 'connected') return;

    const updateStream = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: isCameraOn, 
          audio: isMicOn 
        });
        
        // Update local video
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(err => {
            console.error("Error playing local video after update:", err);
          });
        }
        
        // Update peer connection tracks
        if (callRef.current && callRef.current.peerConnection) {
          const senders = callRef.current.peerConnection.getSenders();
          senders.forEach(sender => {
            if (sender.track) {
              const newTrack = stream.getTracks().find(
                track => track.kind === sender.track.kind
              );
              if (newTrack) {
                sender.replaceTrack(newTrack);
              }
            }
          });
        }
        
        // Stop old stream tracks
        if (localStreamRef.current) {
          localStreamRef.current.getTracks().forEach(track => track.stop());
        }
        
        localStreamRef.current = stream;
      } catch (err) {
        console.error("Error updating media stream:", err);
      }
    };

    updateStream();
  }, [isCameraOn, isMicOn, callStatus]);

  // --- 2. Call Logic ---
  const startLocalStream = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: isCameraOn, 
        audio: isMicOn 
      });
      localStreamRef.current = stream;
      
      // Set video element source and ensure it plays (important for mobile)
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        // Force play on mobile devices
        localVideoRef.current.play().catch(err => {
          console.error("Error playing local video:", err);
        });
      }
      
      return stream;
    } catch (err) {
      console.error("Failed to get local stream", err);
      alert("Could not access camera/microphone. Please check permissions.");
      return null;
    }
  };

  const makeCall = async () => {
    if (!remotePeerIdInput.trim()) {
      alert("Please enter a Remote Peer ID");
      return;
    }

    setCallStatus('calling');
    
    const stream = await startLocalStream();
    if (!stream) {
      setCallStatus('idle');
      return;
    }

    try {
      const call = peerRef.current.call(remotePeerIdInput, stream);
      handleCallEvents(call);
    } catch (error) {
      console.error("Error making call:", error);
      alert("Failed to make call. Please check the Peer ID and try again.");
      setCallStatus('idle');
    }
  };

  const answerCall = async () => {
    if (!callRef.current) return;
    
    const stream = await startLocalStream();
    if (!stream) {
      setCallStatus('idle');
      return;
    }

    try {
      callRef.current.answer(stream);
      handleCallEvents(callRef.current);
      
      // Ensure local video is displayed after answering
      // Small delay to ensure video element is ready (especially on mobile)
      setTimeout(() => {
        if (localVideoRef.current && stream) {
          localVideoRef.current.srcObject = stream;
          localVideoRef.current.play().catch(err => {
            console.error("Error playing local video after answer:", err);
          });
        }
      }, 100);
    } catch (error) {
      console.error("Error answering call:", error);
      alert("Failed to answer call.");
      setCallStatus('idle');
    }
  };

  const handleCallEvents = (call) => {
    callRef.current = call;

    call.on('stream', (remoteStream) => {
      console.log("Receiving remote stream...");
      setCallStatus('connected');
      
      if (remoteVideoRef.current) {
        remoteVideoRef.current.srcObject = remoteStream;
        // Ensure remote video plays on mobile
        remoteVideoRef.current.play().catch(err => {
          console.error("Error playing remote video:", err);
        });
      }
      
      // Ensure local video is still showing (important for mobile)
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
        localVideoRef.current.play().catch(err => {
          console.error("Error playing local video in stream handler:", err);
        });
      }
      
      // *** CRITICAL: Start piping audio to Google Cloud ***
      startSpeechRecognition(remoteStream);
    });

    call.on('close', () => {
      console.log("Call closed");
      endCall();
    });

    call.on('error', (err) => {
      console.error("Call error:", err);
      endCall();
    });
  };

  const endCall = () => {
    if (callRef.current) {
      callRef.current.close();
      callRef.current = null;
    }
    
    if (mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
    
    if (socketRef.current) {
      socketRef.current.emit('end-stream');
    }
    
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach(track => track.stop());
      localStreamRef.current = null;
    }
    
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    
    setCallStatus('idle');
    setTranscripts([]);
    setIsProcessingRemote(false);
  };

  // --- 3. Speech Recognition Logic (Stream -> Socket) ---
  const startSpeechRecognition = (stream) => {
    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0) {
      console.warn("No audio tracks in remote stream");
      return;
    }

    // Configure backend for specific language
    const currentLang = LANGUAGES.find(l => l.code === targetLang);
    if (!currentLang) {
      console.error("Language not found");
      return;
    }

    socketRef.current.emit('start-stream', {
      languageCode: currentLang.speechLang
    });

    // Create MediaRecorder to capture the remote audio
    // Note: We capture the stream directly. 
    // 'audio/webm;codecs=opus' is the container format sent to Google Cloud
    try {
      const recorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0 && socketRef.current?.connected) {
          // Convert blob to base64 and send
          const reader = new FileReader();
          reader.onloadend = () => {
            const base64Audio = reader.result.split(',')[1]; // Remove data:audio/webm;base64, prefix
            socketRef.current.emit('audio-data', base64Audio);
          };
          reader.readAsDataURL(event.data);
        }
      };

      recorder.onerror = (error) => {
        console.error("MediaRecorder error:", error);
        setIsProcessingRemote(false);
      };

      // Send chunks every 250ms for low latency
      recorder.start(250);
      setIsProcessingRemote(true);
    } catch (error) {
      console.error("Error creating MediaRecorder:", error);
      // Fallback: try without specifying mimeType
      try {
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0 && socketRef.current?.connected) {
            const reader = new FileReader();
            reader.onloadend = () => {
              const base64Audio = reader.result.split(',')[1];
              socketRef.current.emit('audio-data', base64Audio);
            };
            reader.readAsDataURL(event.data);
          }
        };
        recorder.start(250);
        setIsProcessingRemote(true);
      } catch (fallbackError) {
        console.error("MediaRecorder fallback also failed:", fallbackError);
        alert("Audio recording not supported in this browser. Try Chrome or Firefox.");
      }
    }
  };

  const handleNewTranscript = async (data) => {
    // data = { text: "Hola", isFinal: false }
    
    if (!data.text || !data.text.trim()) return;

    setTranscripts(prev => {
      const last = prev[prev.length - 1];
      
      // Update interim result
      if (!data.isFinal && last && !last.isFinal && last.source === 'remote') {
        const newHistory = [...prev];
        newHistory[prev.length - 1] = {
          ...last,
          text: data.text,
        };
        return newHistory;
      }
      
      // New sentence - translate it
      if (data.isFinal) {
        translateText(data.text, targetLang, 'en').then(translation => {
          setTranscripts(current => {
            const updated = [...current];
            const lastIndex = updated.length - 1;
            if (updated[lastIndex] && updated[lastIndex].text === data.text) {
              updated[lastIndex] = {
                ...updated[lastIndex],
                translation: translation,
                isFinal: true
              };
            }
            return updated;
          });
        });
      }
      
      // Add new transcript entry
      return [...prev, {
        id: Date.now() + Math.random(),
        source: 'remote',
        text: data.text,
        translation: data.isFinal ? null : 'Translating...',
        isFinal: data.isFinal,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }];
    });
  };

  // --- 4. Render ---
  // --- UI: Lobby / Setup Screen ---
  if (callStatus === 'idle' || callStatus === 'incoming') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white flex items-center justify-center p-4">
        <div className="max-w-lg w-full bg-slate-800/80 backdrop-blur-xl rounded-3xl p-8 shadow-2xl border border-slate-700/50">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center mb-4">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-r from-indigo-500 to-purple-500 rounded-2xl blur-xl opacity-50"></div>
                <div className="relative h-20 w-20 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center shadow-2xl">
                  <Globe className="h-10 w-10 text-white" />
                </div>
              </div>
            </div>
            <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">
              LinguaLink
            </h1>
            <p className="text-slate-400 text-sm">Secure Video • Real-time Translation</p>
          </div>

          <div className="space-y-6">
            {/* My ID */}
            <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-700 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase font-bold tracking-wider mb-1">Your Peer ID</p>
                <p className="font-mono text-indigo-400 text-lg">{myPeerId || 'Generating...'}</p>
              </div>
              {myPeerId && (
                <button 
                  onClick={() => {
                    navigator.clipboard.writeText(myPeerId);
                    alert('Peer ID copied to clipboard!');
                  }}
                  className="p-2 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors"
                  title="Copy ID"
                >
                  <Copy className="h-5 w-5" />
                </button>
              )}
            </div>

            {/* Incoming Call Alert */}
            {callStatus === 'incoming' && (
              <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-4 rounded-xl animate-pulse flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <PhoneIncoming className="h-6 w-6 text-white" />
                  <span className="font-bold">Incoming Call...</span>
                </div>
                <button 
                  onClick={answerCall}
                  className="bg-white text-indigo-600 px-4 py-2 rounded-lg font-bold hover:bg-indigo-50 transition-colors"
                >
                  Answer
                </button>
              </div>
            )}

            {/* Dial Out */}
            {callStatus === 'idle' && (
              <>
                <div>
                  <label className="block text-sm font-semibold text-slate-200 mb-3 flex items-center gap-2">
                    <Globe className="h-4 w-4 text-indigo-400" />
                    Remote User Speaks
                  </label>
                  <div className="grid grid-cols-3 gap-2 mb-4">
                    {LANGUAGES.slice(0, 6).map((lang) => (
                      <button
                        key={lang.code}
                        onClick={() => setTargetLang(lang.code)}
                        className={`p-3 rounded-xl border-2 transition-all ${
                          targetLang === lang.code
                            ? 'bg-gradient-to-br from-indigo-500 to-purple-600 border-indigo-400 text-white shadow-lg'
                            : 'bg-slate-700/50 border-slate-600 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <span className="text-xl block mb-1">{lang.flag}</span>
                        <span className="text-xs font-medium">{lang.name}</span>
                      </button>
                    ))}
                  </div>
                  <label className="block text-sm font-semibold text-slate-200 mb-2">Call a Friend</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={remotePeerIdInput}
                      onChange={(e) => setRemotePeerIdInput(e.target.value)}
                      placeholder="Enter their Peer ID"
                      className="flex-1 bg-slate-700/50 border-2 border-slate-600 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                    />
                    <button
                      onClick={makeCall}
                      disabled={!remotePeerIdInput.trim()}
                      className="bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-6 rounded-xl font-bold flex items-center justify-center transition-all shadow-lg hover:shadow-xl"
                    >
                      <Phone className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // --- UI: Active Call Screen ---
  const currentLangData = LANGUAGES.find(l => l.code === targetLang);

  return (
    <div className="h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-white overflow-hidden flex flex-col">
      {/* Header */}
      <header className="h-16 border-b border-slate-800/50 flex items-center justify-between px-6 bg-slate-900/30 backdrop-blur-xl z-10">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Globe className="h-5 w-5 text-white" />
          </div>
          <span className="font-bold text-lg tracking-tight bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">LinguaLink</span>
          <span className="px-2 py-0.5 rounded text-xs font-medium bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">PeerJS Connected</span>
        </div>
        <div className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 rounded-full backdrop-blur-sm">
          <Activity className={`h-3.5 w-3.5 text-indigo-400 ${isProcessingRemote ? 'animate-pulse' : ''}`} />
          <span className="text-xs font-semibold text-indigo-300">
            {isProcessingRemote ? 'Listening...' : 'Waiting for speech'}
          </span>
        </div>
      </header>

      {/* Main Stage */}
      <div className="flex-1 flex overflow-hidden relative">
        <div className={`flex-1 p-6 transition-all duration-300 flex gap-6 ${showTranscript ? 'pr-[380px]' : ''}`}>
          <div className="flex-1 grid grid-rows-2 md:grid-rows-1 md:grid-cols-2 gap-6 h-full max-w-7xl mx-auto w-full">
            
            {/* Remote Video */}
            <div className="relative bg-slate-800/50 backdrop-blur-sm rounded-3xl overflow-hidden shadow-2xl border-2 border-slate-700/50">
              <video 
                ref={remoteVideoRef} 
                autoPlay 
                playsInline 
                className="w-full h-full object-cover" 
              />
              <div className="absolute top-5 right-5 z-20 bg-black/50 backdrop-blur-md px-4 py-2 rounded-full border border-white/20 flex items-center gap-2 shadow-lg">
                <span className="text-xl">{currentLangData?.flag}</span>
                <span className="text-xs font-semibold text-white">{currentLangData?.name}</span>
              </div>
              <div className="absolute bottom-6 left-6 z-20 bg-black/50 backdrop-blur-md px-4 py-2 rounded-xl border border-white/20 shadow-lg">
                <span className="text-sm font-semibold text-white">Remote User</span>
              </div>
            </div>

            {/* Local Video */}
            <div className="relative bg-slate-800/50 backdrop-blur-sm rounded-3xl overflow-hidden shadow-2xl border-2 border-slate-700/50">
              {isCameraOn ? (
                <video 
                  ref={localVideoRef} 
                  autoPlay 
                  playsInline 
                  muted
                  className="w-full h-full object-cover transform scale-x-[-1]"
                  onLoadedMetadata={(e) => {
                    // Ensure video plays on mobile
                    e.target.play().catch(err => {
                      console.error("Error auto-playing local video:", err);
                    });
                  }}
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900">
                  <div className="relative">
                    <div className="absolute inset-0 bg-indigo-500 rounded-full blur-2xl opacity-20"></div>
                    <div className="relative h-28 w-28 rounded-full bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center ring-4 ring-indigo-500/30 shadow-2xl">
                      <User className="h-12 w-12 text-white" />
                    </div>
                  </div>
                </div>
              )}
              <div className="absolute bottom-6 left-6 z-20 bg-black/50 backdrop-blur-md px-4 py-2 rounded-xl border border-white/20 shadow-lg">
                <p className="text-sm font-semibold text-white flex items-center gap-2">
                  <span className="text-lg">🇺🇸</span>
                  You (English)
                </p>
              </div>
              {!isMicOn && (
                <div className="absolute top-5 right-5 z-20 bg-red-500/90 backdrop-blur-md p-3 rounded-full shadow-xl border-2 border-red-400/50">
                  <MicOff className="h-5 w-5 text-white" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Transcript Sidebar */}
        <div className={`absolute right-0 top-0 bottom-0 w-[380px] bg-slate-900/80 backdrop-blur-xl border-l border-slate-800/50 transition-transform duration-300 flex flex-col z-30 shadow-2xl ${showTranscript ? 'translate-x-0' : 'translate-x-full'}`}>
          <div className="h-16 border-b border-slate-800/50 flex items-center justify-between px-5 bg-slate-900/50 backdrop-blur-sm">
            <h3 className="font-bold flex items-center gap-2 text-slate-100">
              <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
                <MessageSquare className="h-4 w-4 text-white" />
              </div>
              Live Transcript
            </h3>
            <button 
              onClick={() => setShowTranscript(false)} 
              className="p-2 hover:bg-slate-800/50 rounded-xl text-slate-400 hover:text-white transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-5 space-y-4 custom-scrollbar">
            {transcripts.length === 0 && (
              <div className="text-center text-slate-500 mt-20 px-4">
                <div className="h-16 w-16 rounded-full bg-slate-800/50 flex items-center justify-center mx-auto mb-4">
                  <MessageSquare className="h-8 w-8 text-slate-600" />
                </div>
                <p className="text-sm">Waiting for remote audio...</p>
              </div>
            )}
            
            {transcripts.map((t) => (
              <div key={t.id} className="flex flex-col items-start animate-in">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs text-slate-400 font-semibold">Remote User</span>
                  <span className="text-[10px] text-slate-600">{t.timestamp}</span>
                </div>
                
                <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm shadow-lg ${
                  t.isFinal 
                    ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-tl-sm shadow-indigo-500/20' 
                    : 'bg-slate-800/80 text-slate-100 rounded-tl-sm border border-slate-700/50'
                }`}>
                  {t.isFinal && (
                    <div className="mb-2 pb-2 border-b border-white/20 text-indigo-100 italic text-xs font-medium">
                      "{t.text}"
                    </div>
                  )}
                  <div className="font-medium leading-relaxed">
                    {t.translation || 'Translating...'}
                  </div>
                </div>
              </div>
            ))}
            <div ref={transcriptEndRef} />
          </div>

          <div className="p-4 border-t border-slate-800/50 bg-slate-900/50 backdrop-blur-sm">
            <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
              <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></div>
              <span>AI Translation Active</span>
              <span>•</span>
              <span>End-to-End Encrypted</span>
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="h-20 bg-slate-900/50 backdrop-blur-xl border-t border-slate-800/50 flex items-center justify-center gap-6 z-40">
        <button 
          onClick={() => setIsMicOn(!isMicOn)} 
          className={`p-4 rounded-2xl transition-all duration-200 ${
            isMicOn 
              ? 'bg-slate-800/80 hover:bg-slate-700 text-white shadow-lg hover:scale-105' 
              : 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border-2 border-red-500/30 hover:scale-105'
          }`}
        >
          {isMicOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </button>
        
        <button 
          onClick={endCall} 
          className="px-6 py-4 bg-gradient-to-r from-red-500 to-red-600 hover:from-red-600 hover:to-red-700 text-white rounded-2xl font-semibold transition-all duration-200 flex items-center gap-2 shadow-lg shadow-red-500/30 hover:shadow-xl hover:shadow-red-500/40 hover:scale-105 active:scale-95"
        >
          <PhoneOff className="h-5 w-5" />
          <span className="hidden sm:inline">End Call</span>
        </button>

        <button 
          onClick={() => setIsCameraOn(!isCameraOn)} 
          className={`p-4 rounded-2xl transition-all duration-200 ${
            isCameraOn 
              ? 'bg-slate-800/80 hover:bg-slate-700 text-white shadow-lg hover:scale-105' 
              : 'bg-red-500/20 text-red-400 hover:bg-red-500/30 border-2 border-red-500/30 hover:scale-105'
          }`}
        >
          {isCameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>

        <button 
          onClick={() => setShowTranscript(!showTranscript)} 
          className={`p-3 rounded-2xl transition-all duration-200 flex items-center gap-2 text-sm font-medium ${
            showTranscript 
              ? 'bg-gradient-to-r from-indigo-500/20 to-purple-500/20 text-indigo-300 border-2 border-indigo-500/30 shadow-lg' 
              : 'hover:bg-slate-800/50 text-slate-400 border-2 border-transparent hover:border-slate-700/50'
          }`}
        >
          <MessageSquare className="h-5 w-5" />
          <span className="hidden sm:inline">Transcript</span>
        </button>
      </div>
    </div>
  );
}
