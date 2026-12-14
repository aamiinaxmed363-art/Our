import { useCallback, useEffect, useRef, useState } from 'react';
import { auth } from '../firebase';
import { MembershipTier } from '../types/zoumforex';

export type LiveCaptureSource = 'camera' | 'screen' | 'audio';
export type ViewerRtcStatus =
  | 'idle'
  | 'connecting'
  | 'waiting-host'
  | 'live'
  | 'denied'
  | 'error';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

function getLiveWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/live`;
}

export function useWebRtcLive() {
  // Host local media state
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [captureSource, setCaptureSource] = useState<LiveCaptureSource | null>(null);
  const [micMuted, setMicMuted] = useState(false);
  const [videoMuted, setVideoMuted] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [hostSignalingActive, setHostSignalingActive] = useState(false);
  const [hostError, setHostError] = useState<string | null>(null);
  const [hostBlockedInIframe, setHostBlockedInIframe] = useState(false);
  const [viewerCount, setViewerCount] = useState(0);

  // Live session recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedDurationSec, setRecordedDurationSec] = useState(0);

  // Viewer remote media state
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [viewerStatus, setViewerStatus] = useState<ViewerRtcStatus>('idle');
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [remoteHasAudio, setRemoteHasAudio] = useState(false);

  // Refs for host connections
  const localStreamRef = useRef<MediaStream | null>(null);
  const hostWsRef = useRef<WebSocket | null>(null);
  const hostPeersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const hostIceQueuesRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const hostAccessRef = useRef<MembershipTier>('free');
  const hostShouldRunRef = useRef(false);
  const hostReconnectTimerRef = useRef<number | null>(null);

  // Refs for live session recorder
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  // Refs for mic level meter
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterTimerRef = useRef<number | null>(null);

  // Refs for viewer connection
  const viewerWsRef = useRef<WebSocket | null>(null);
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerIceQueueRef = useRef<RTCIceCandidateInit[]>([]);
  const viewerReconnectTimerRef = useRef<number | null>(null);

  const stopMicMeter = useCallback(() => {
    if (meterTimerRef.current !== null) {
      window.clearInterval(meterTimerRef.current);
      meterTimerRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const startMicMeter = useCallback(
    (stream: MediaStream) => {
      stopMicMeter();
      const audioTracks = stream.getAudioTracks();
      if (audioTracks.length === 0 || typeof AudioContext === 'undefined') {
        return;
      }
      try {
        const ctx = new AudioContext();
        if (ctx.state === 'suspended') {
          void ctx.resume().catch(() => undefined);
        }
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        audioCtxRef.current = ctx;

        meterTimerRef.current = window.setInterval(() => {
          const activeTrack = localStreamRef.current?.getAudioTracks()[0];
          if (!activeTrack || !activeTrack.enabled || activeTrack.readyState !== 'live') {
            setMicLevel(0);
            return;
          }
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            sum += data[i];
          }
          const avg = sum / data.length;
          setMicLevel(Math.min(100, Math.round((avg / 90) * 100)));
        }, 120);
      } catch {
        setMicLevel(0);
      }
    },
    [stopMicMeter]
  );

  const sendHostJson = useCallback((payload: Record<string, unknown>) => {
    const ws = hostWsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const createOrOfferHostPeer = useCallback(
    async (viewerId: string) => {
      const stream = localStreamRef.current;
      if (!stream) return;

      const existing = hostPeersRef.current.get(viewerId);
      if (existing) {
        existing.close();
        hostPeersRef.current.delete(viewerId);
      }

      const pc = new RTCPeerConnection(RTC_CONFIG);
      hostPeersRef.current.set(viewerId, pc);
      hostIceQueuesRef.current.set(viewerId, []);

      stream.getTracks().forEach((track) => {
        pc.addTrack(track, stream);
      });

      pc.onicecandidate = (ev) => {
        if (ev.candidate) {
          sendHostJson({
            type: 'rtc:ice',
            viewerId,
            candidate: ev.candidate.toJSON(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          pc.close();
          if (hostPeersRef.current.get(viewerId) === pc) {
            hostPeersRef.current.delete(viewerId);
          }
        }
      };

      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendHostJson({
          type: 'rtc:offer',
          viewerId,
          sdp: pc.localDescription,
        });
      } catch (err) {
        console.error('Host createOffer failed:', err);
      }
    },
    [sendHostJson]
  );

  const syncStreamToExistingPeers = useCallback(
    async (newStream: MediaStream) => {
      const hasVideo = newStream.getVideoTracks().some((t) => t.enabled);
      const hasAudio = newStream.getAudioTracks().some((t) => t.enabled);
      sendHostJson({
        type: 'host:media-state',
        accessLevel: hostAccessRef.current,
        hasVideo,
        hasAudio,
      });

      const peerEntries = Array.from(hostPeersRef.current.entries());
      for (const [viewerId] of peerEntries) {
        await createOrOfferHostPeer(viewerId);
      }
    },
    [createOrOfferHostPeer, sendHostJson]
  );

  const startCapture = useCallback(
    async (mode: LiveCaptureSource): Promise<MediaStream | null> => {
      setHostError(null);
      setHostBlockedInIframe(false);
      const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setHostBlockedInIframe(isInIframe);
        setHostError(
          isInIframe
            ? 'Your preview frame blocked camera/microphone access. Open ZoumForex in its own browser tab to go live.'
            : 'This browser blocked camera/microphone access. Make sure you are on HTTPS or localhost.'
        );
        return null;
      }

      let nextStream: MediaStream | null = null;
      let actualMode: LiveCaptureSource = mode;

      try {
        if (mode === 'screen') {
          if (!navigator.mediaDevices.getDisplayMedia) {
            setHostError('Screen sharing is not supported in this browser.');
            return null;
          }
          const screenStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: true,
          });
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
            const tracks = [
              ...screenStream.getVideoTracks(),
              ...micStream.getAudioTracks(),
            ];
            if (tracks.filter((t) => t.kind === 'audio').length === 0) {
              screenStream.getAudioTracks().forEach((t) => tracks.push(t));
            }
            nextStream = new MediaStream(tracks);
          } catch {
            nextStream = screenStream;
          }
        } else if (mode === 'camera') {
          try {
            nextStream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 1280 }, height: { ideal: 720 } },
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
            });
          } catch (camErr) {
            const camErrName = camErr instanceof DOMException ? camErr.name : '';
            if (camErrName === 'OverconstrainedError') {
              try {
                nextStream = await navigator.mediaDevices.getUserMedia({
                  video: true,
                  audio: true,
                });
              } catch {
                // Fall through to mic-only fallback below
              }
            }

            if (!nextStream) {
              // If camera is unavailable/busy/denied, try microphone-only so audience can still hear them
              try {
                nextStream = await navigator.mediaDevices.getUserMedia({
                  audio: {
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true,
                  },
                });
                actualMode = 'audio';
                setHostError(
                  camErrName === 'NotFoundError'
                    ? 'No camera detected — connected with live microphone voice only.'
                    : 'Camera unavailable — connected with live microphone voice only.'
                );
              } catch {
                throw camErr;
              }
            }
          }
        } else {
          nextStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        }
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        const detail = err instanceof Error ? err.message : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
          if (isInIframe) {
            setHostBlockedInIframe(true);
            setHostError(
              `Embedded preview blocked ${
                mode === 'screen' ? 'screen share' : 'camera/microphone'
              } (${detail || name}). Click "Open Live Studio in New Tab" below, or refresh the preview.`
            );
          } else if (detail.toLowerCase().includes('system')) {
            setHostError(
              `Chrome allowed the site, but your computer/phone OS is blocking Chrome from using the ${
                mode === 'screen' ? 'screen recorder' : 'camera/microphone'
              }. Enable Chrome in your system Privacy settings and retry.`
            );
          } else {
            setHostError(
              `Permission denied (${detail || name}). Check the lock/tune icon next to the browser URL bar and allow Camera & Microphone.`
            );
          }
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          setHostError('No microphone or camera device found on this device.');
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          setHostError(
            'Your camera or microphone is currently being used by another app or tab. Close it and try again.'
          );
        } else {
          setHostError(
            `Could not access microphone or camera (${detail || name || 'Unknown error'}).`
          );
        }
        return null;
      }

      if (!nextStream) return null;

      // Stop previous tracks cleanly after new stream succeeds
      const previous = localStreamRef.current;
      if (previous && previous !== nextStream) {
        previous.getTracks().forEach((t) => t.stop());
      }

      // If screen share ends via browser "Stop sharing" pill, clean up state
      if (actualMode === 'screen') {
        const videoTrack = nextStream.getVideoTracks()[0];
        if (videoTrack) {
          videoTrack.onended = () => {
            if (localStreamRef.current === nextStream) {
              setVideoMuted(true);
            }
          };
        }
      }

      localStreamRef.current = nextStream;
      setLocalStream(nextStream);
      setCaptureSource(actualMode);
      setMicMuted(false);
      setVideoMuted(nextStream.getVideoTracks().length === 0);
      startMicMeter(nextStream);

      if (hostWsRef.current?.readyState === WebSocket.OPEN) {
        await syncStreamToExistingPeers(nextStream);
      }

      return nextStream;
    },
    [startMicMeter, syncStreamToExistingPeers]
  );

  const startRecording = useCallback((stream: MediaStream) => {
    if (typeof MediaRecorder === 'undefined') return;
    try {
      recordedChunksRef.current = [];
      let mimeType = 'video/webm;codecs=vp8,opus';
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = MediaRecorder.isTypeSupported('video/webm')
          ? 'video/webm'
          : MediaRecorder.isTypeSupported('video/mp4')
          ? 'video/mp4'
          : '';
      }
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };
      recorder.onstop = () => {
        if (recordedChunksRef.current.length > 0) {
          const type = recorder.mimeType || 'video/webm';
          const blob = new Blob(recordedChunksRef.current, { type });
          setRecordedBlob(blob);
        }
      };
      recorder.start(1000);
      setIsRecording(true);
      setRecordedDurationSec(0);
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
      }
      recordTimerRef.current = window.setInterval(() => {
        setRecordedDurationSec((prev) => prev + 1);
      }, 1000);
    } catch (e) {
      console.warn('MediaRecorder not available or failed to start:', e);
    }
  }, []);

  const stopRecording = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {}
    }
    setIsRecording(false);
  }, []);

  const clearRecordedBlob = useCallback(() => {
    setRecordedBlob(null);
    recordedChunksRef.current = [];
    setRecordedDurationSec(0);
  }, []);

  const uploadRecordedLive = useCallback(
    async (
      customBlob?: Blob
    ): Promise<{ videoUrl: string; duration: string } | null> => {
      let blobToUpload = customBlob || recordedBlob;
      if (!blobToUpload && recordedChunksRef.current.length > 0) {
        const type = mediaRecorderRef.current?.mimeType || 'video/webm';
        blobToUpload = new Blob(recordedChunksRef.current, { type });
      }
      if (!blobToUpload) return null;

      const token = (await auth.currentUser?.getIdToken().catch(() => '')) ?? '';
      if (!token) throw new Error('Admin authorization required to upload recording.');

      const filename = `live-recording-${Date.now()}.webm`;
      const res = await fetch('/api/videos/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': blobToUpload.type || 'video/webm',
          'x-file-name': encodeURIComponent(filename),
        },
        body: blobToUpload,
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || 'Failed to upload live recording.');
      }

      const json = (await res.json()) as { videoUrl: string };
      const mins = Math.floor(recordedDurationSec / 60);
      const secs = recordedDurationSec % 60;
      const durationStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

      return {
        videoUrl: json.videoUrl,
        duration: durationStr,
      };
    },
    [recordedBlob, recordedDurationSec]
  );

  const stopCapture = useCallback(() => {
    stopRecording();
    stopMicMeter();
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setCaptureSource(null);
    setMicMuted(false);
    setVideoMuted(false);
  }, [stopMicMeter, stopRecording]);

  const disconnectHostSignal = useCallback(() => {
    hostShouldRunRef.current = false;
    if (hostReconnectTimerRef.current !== null) {
      window.clearTimeout(hostReconnectTimerRef.current);
      hostReconnectTimerRef.current = null;
    }
    if (hostWsRef.current) {
      if (hostWsRef.current.readyState === WebSocket.OPEN) {
        hostWsRef.current.send(JSON.stringify({ type: 'host:stop' }));
      }
      hostWsRef.current.close();
      hostWsRef.current = null;
    }
    hostPeersRef.current.forEach((pc) => pc.close());
    hostPeersRef.current.clear();
    hostIceQueuesRef.current.clear();
    setHostSignalingActive(false);
    setViewerCount(0);
  }, []);

  const connectHostSignal = useCallback(
    async (accessLevel: MembershipTier) => {
      hostAccessRef.current = accessLevel;
      hostShouldRunRef.current = true;

      if (hostReconnectTimerRef.current !== null) {
        window.clearTimeout(hostReconnectTimerRef.current);
        hostReconnectTimerRef.current = null;
      }

      const token = await auth.currentUser?.getIdToken().catch(() => '') ?? '';
      if (!token) {
        setHostError('Please sign in with your admin account to broadcast live.');
        return;
      }

      // If already open, update media state and accessLevel
      if (hostWsRef.current && hostWsRef.current.readyState === WebSocket.OPEN) {
        const s = localStreamRef.current;
        sendHostJson({
          type: 'host:start',
          token,
          accessLevel,
          hasVideo: Boolean(s?.getVideoTracks().some((t) => t.enabled)),
          hasAudio: Boolean(s?.getAudioTracks().some((t) => t.enabled)),
        });
        return;
      }

      if (hostWsRef.current) {
        hostWsRef.current.close();
        hostWsRef.current = null;
      }

      const ws = new WebSocket(getLiveWsUrl());
      hostWsRef.current = ws;

      ws.onopen = () => {
        const s = localStreamRef.current;
        ws.send(
          JSON.stringify({
            type: 'host:start',
            token,
            accessLevel: hostAccessRef.current,
            hasVideo: Boolean(s?.getVideoTracks().some((t) => t.enabled)),
            hasAudio: Boolean(s?.getAudioTracks().some((t) => t.enabled)),
          })
        );
      };

      ws.onmessage = async (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const msgType = typeof msg.type === 'string' ? msg.type : '';

        if (msgType === 'host:ready') {
          setHostSignalingActive(true);
          setViewerCount(Number(msg.viewerCount || 0));
          return;
        }

        if (msgType === 'host:viewer-count') {
          setViewerCount(Number(msg.viewerCount || 0));
          return;
        }

        if (msgType === 'viewer:joined' && typeof msg.viewerId === 'string') {
          await createOrOfferHostPeer(msg.viewerId);
          return;
        }

        if (msgType === 'viewer:left' && typeof msg.viewerId === 'string') {
          const pc = hostPeersRef.current.get(msg.viewerId);
          if (pc) {
            pc.close();
            hostPeersRef.current.delete(msg.viewerId);
          }
          hostIceQueuesRef.current.delete(msg.viewerId);
          return;
        }

        if (
          msgType === 'rtc:answer' &&
          typeof msg.viewerId === 'string' &&
          msg.sdp
        ) {
          const pc = hostPeersRef.current.get(msg.viewerId);
          if (!pc) return;
          try {
            await pc.setRemoteDescription(
              new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
            );
            const queued = hostIceQueuesRef.current.get(msg.viewerId) ?? [];
            hostIceQueuesRef.current.set(msg.viewerId, []);
            for (const c of queued) {
              await pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => undefined);
            }
          } catch (err) {
            console.error('Host setRemoteDescription failed:', err);
          }
          return;
        }

        if (
          msgType === 'rtc:ice' &&
          typeof msg.viewerId === 'string' &&
          msg.candidate
        ) {
          const pc = hostPeersRef.current.get(msg.viewerId);
          if (!pc) return;
          const candidate = msg.candidate as RTCIceCandidateInit;
          if (!pc.remoteDescription) {
            const q = hostIceQueuesRef.current.get(msg.viewerId) ?? [];
            q.push(candidate);
            hostIceQueuesRef.current.set(msg.viewerId, q);
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
          }
          return;
        }

        if (msgType === 'error' && typeof msg.message === 'string') {
          setHostError(msg.message);
        }
      };

      ws.onclose = () => {
        if (hostWsRef.current === ws) {
          hostWsRef.current = null;
        }
        setHostSignalingActive(false);
        if (hostShouldRunRef.current && localStreamRef.current) {
          hostReconnectTimerRef.current = window.setTimeout(() => {
            void connectHostSignal(hostAccessRef.current);
          }, 2500);
        }
      };
    },
    [createOrOfferHostPeer, sendHostJson]
  );

  const toggleMicMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const tracks = stream.getAudioTracks();
    if (tracks.length === 0) {
      setHostError('No microphone audio track attached. Click "Camera + Mic" or "Voice Only".');
      return;
    }
    const nextMuted = !micMuted;
    tracks.forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    sendHostJson({
      type: 'host:media-state',
      accessLevel: hostAccessRef.current,
      hasVideo: stream.getVideoTracks().some((t) => t.enabled),
      hasAudio: !nextMuted,
    });
  }, [micMuted, sendHostJson]);

  const toggleVideoMuted = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const tracks = stream.getVideoTracks();
    if (tracks.length === 0) return;
    const nextOff = !videoMuted;
    tracks.forEach((t) => {
      t.enabled = !nextOff;
    });
    setVideoMuted(nextOff);
    sendHostJson({
      type: 'host:media-state',
      accessLevel: hostAccessRef.current,
      hasVideo: !nextOff,
      hasAudio: stream.getAudioTracks().some((t) => t.enabled),
    });
  }, [sendHostJson, videoMuted]);

  // Viewer lifecycle controller
  const stopViewerWatch = useCallback(() => {
    if (viewerReconnectTimerRef.current !== null) {
      window.clearTimeout(viewerReconnectTimerRef.current);
      viewerReconnectTimerRef.current = null;
    }
    if (viewerWsRef.current) {
      viewerWsRef.current.close();
      viewerWsRef.current = null;
    }
    if (viewerPcRef.current) {
      viewerPcRef.current.close();
      viewerPcRef.current = null;
    }
    viewerIceQueueRef.current = [];
    setRemoteStream(null);
    setRemoteHasVideo(false);
    setRemoteHasAudio(false);
    setViewerStatus('idle');
    setViewerError(null);
  }, []);

  const connectViewerWatch = useCallback((enabled: boolean, userKey: string) => {
    stopViewerWatch();
    if (!enabled) return;

    let disposed = false;

    const openSocket = async () => {
      if (disposed) return;
      setViewerStatus('connecting');
      setViewerError(null);
      const token = await auth.currentUser?.getIdToken().catch(() => '') ?? '';
      if (disposed) return;

      const ws = new WebSocket(getLiveWsUrl());
      viewerWsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'viewer:join', token }));
      };

      ws.onmessage = async (event) => {
        if (disposed) return;
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }

        const msgType = typeof msg.type === 'string' ? msg.type : '';

        if (msgType === 'viewer:denied') {
          setViewerStatus('denied');
          setViewerError(
            typeof msg.message === 'string'
              ? msg.message
              : 'Premium membership required to watch this live stream.'
          );
          return;
        }

        if (msgType === 'viewer:registered') {
          setViewerCount(Number(msg.viewerCount || 0));
          setRemoteHasVideo(Boolean(msg.hasVideo));
          setRemoteHasAudio(Boolean(msg.hasAudio));
          setViewerStatus(msg.hostBroadcasting ? 'connecting' : 'waiting-host');
          return;
        }

        if (msgType === 'live:viewer-count') {
          setViewerCount(Number(msg.viewerCount || 0));
          return;
        }

        if (msgType === 'live:broadcast-started') {
          setRemoteHasVideo(Boolean(msg.hasVideo));
          setRemoteHasAudio(Boolean(msg.hasAudio));
          setViewerStatus('connecting');
          return;
        }

        if (msgType === 'live:media-state') {
          setRemoteHasVideo(Boolean(msg.hasVideo));
          setRemoteHasAudio(Boolean(msg.hasAudio));
          return;
        }

        if (msgType === 'live:broadcast-stopped') {
          if (viewerPcRef.current) {
            viewerPcRef.current.close();
            viewerPcRef.current = null;
          }
          viewerIceQueueRef.current = [];
          setRemoteStream(null);
          setRemoteHasVideo(false);
          setRemoteHasAudio(false);
          setViewerStatus('waiting-host');
          return;
        }

        if (msgType === 'rtc:offer' && msg.sdp) {
          if (viewerPcRef.current) {
            viewerPcRef.current.close();
            viewerPcRef.current = null;
          }
          viewerIceQueueRef.current = [];

          const pc = new RTCPeerConnection(RTC_CONFIG);
          viewerPcRef.current = pc;

          const incomingStream = new MediaStream();

          pc.ontrack = (ev) => {
            if (ev.streams && ev.streams[0]) {
              setRemoteStream(ev.streams[0]);
            } else {
              incomingStream.addTrack(ev.track);
              setRemoteStream(new MediaStream(incomingStream.getTracks()));
            }
            setViewerStatus('live');
          };

          pc.onicecandidate = (ev) => {
            if (ev.candidate && ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'rtc:ice',
                  candidate: ev.candidate.toJSON(),
                })
              );
            }
          };

          pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') {
              setViewerStatus('live');
            } else if (pc.connectionState === 'failed') {
              setViewerStatus('error');
              setViewerError('Live media connection interrupted. Reconnecting...');
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'viewer:join', token }));
              }
            }
          };

          try {
            await pc.setRemoteDescription(
              new RTCSessionDescription(msg.sdp as RTCSessionDescriptionInit)
            );
            for (const queued of viewerIceQueueRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(queued)).catch(() => undefined);
            }
            viewerIceQueueRef.current = [];
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: 'rtc:answer',
                  sdp: pc.localDescription,
                })
              );
            }
          } catch (err) {
            console.error('Viewer RTC handshake failed:', err);
            setViewerStatus('error');
            setViewerError('Could not connect live audio/video stream.');
          }
          return;
        }

        if (msgType === 'rtc:ice' && msg.candidate) {
          const pc = viewerPcRef.current;
          const candidate = msg.candidate as RTCIceCandidateInit;
          if (!pc || !pc.remoteDescription) {
            viewerIceQueueRef.current.push(candidate);
          } else {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => undefined);
          }
        }
      };

      ws.onclose = () => {
        if (viewerWsRef.current === ws) {
          viewerWsRef.current = null;
        }
        if (!disposed) {
          viewerReconnectTimerRef.current = window.setTimeout(() => {
            void openSocket();
          }, 3000);
        }
      };
    };

    void openSocket();

    // Keep unused userKey referenced to satisfy dependencies cleanly
    void userKey;

    return () => {
      disposed = true;
      stopViewerWatch();
    };
  }, [stopViewerWatch]);

  // Global cleanup on unmount
  useEffect(() => {
    return () => {
      disconnectHostSignal();
      stopCapture();
      stopViewerWatch();
    };
  }, [disconnectHostSignal, stopCapture, stopViewerWatch]);

  return {
    // Host
    localStream,
    captureSource,
    micMuted,
    videoMuted,
    micLevel,
    hostSignalingActive,
    hostError,
    hostBlockedInIframe,
    viewerCount,
    startCapture,
    stopCapture,
    connectHostSignal,
    disconnectHostSignal,
    toggleMicMute,
    toggleVideoMuted,

    // Recording
    isRecording,
    recordedBlob,
    recordedDurationSec,
    startRecording,
    stopRecording,
    clearRecordedBlob,
    uploadRecordedLive,

    // Viewer
    remoteStream,
    viewerStatus,
    viewerError,
    remoteHasVideo,
    remoteHasAudio,
    connectViewerWatch,
    stopViewerWatch,
  };
}
