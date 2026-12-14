import { FormEvent, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Bell,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  HardDrive,
  Lock,
  Mic,
  MicOff,
  Monitor,
  Play,
  Radio,
  Send,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { useZoumForex } from '../context/ZoumForexContext';
import { LiveCaptureSource, useWebRtcLive } from '../hooks/useWebRtcLive';
import { LiveRecordingItem, MembershipTier } from '../types/zoumforex';

interface LiveStreamSectionProps {
  onOpenAuth: () => void;
  onOpenUpgrade: () => void;
  requestedCapture?: { mode: LiveCaptureSource; seq: number } | null;
}

interface LiveEmbedInfo {
  kind: 'video' | 'iframe';
  src: string;
}

function normalizeLiveUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function formatRecordingDate(createdAt: unknown): string {
  if (!createdAt) return 'Recent Replay';
  if (typeof createdAt === 'object' && createdAt !== null && 'toMillis' in createdAt) {
    const millis = (createdAt as { toMillis: () => number }).toMillis();
    return new Date(millis).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  if (createdAt instanceof Date) {
    return createdAt.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return 'Recent Replay';
}

function normalizeLiveEmbed(rawUrl: string): LiveEmbedInfo | null {
  const url = normalizeLiveUrl(rawUrl);
  if (!url) return null;

  const cleanPath = url.split('?')[0].toLowerCase();
  if (
    url.startsWith('/api/videos/') ||
    cleanPath.endsWith('.mp4') ||
    cleanPath.endsWith('.webm') ||
    cleanPath.endsWith('.mov') ||
    cleanPath.endsWith('.m4v') ||
    cleanPath.endsWith('.ogg')
  ) {
    return { kind: 'video', src: url };
  }

  if (url.includes('youtube.com/watch?v=')) {
    const id = url.split('v=')[1]?.split('&')[0];
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}?autoplay=1` } : null;
  }
  if (url.includes('youtube.com/live/')) {
    const id = url.split('youtube.com/live/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}?autoplay=1` } : null;
  }
  if (url.includes('youtube.com/shorts/')) {
    const id = url.split('youtube.com/shorts/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}?autoplay=1` } : null;
  }
  if (url.includes('youtu.be/')) {
    const id = url.split('youtu.be/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}?autoplay=1` } : null;
  }
  if (url.includes('vimeo.com/') && !url.includes('player.vimeo.com')) {
    const id = url.split('vimeo.com/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://player.vimeo.com/video/${id}?autoplay=1` } : null;
  }
  if (url.includes('twitch.tv/') && !url.includes('player.twitch.tv')) {
    const channel = url.split('twitch.tv/')[1]?.split('?')[0]?.split('/')[0];
    const parent = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return channel
      ? { kind: 'iframe', src: `https://player.twitch.tv/?channel=${channel}&parent=${parent}` }
      : null;
  }

  return { kind: 'iframe', src: url };
}

export function LiveStreamSection({
  onOpenAuth,
  onOpenUpgrade,
  requestedCapture = null,
}: LiveStreamSectionProps) {
  const {
    user,
    profile,
    isAdmin,
    isPaidMember,
    liveStatus,
    liveSession,
    liveMessages,
    liveRecordings,
    adminSaveLiveRecording,
    adminDeleteLiveRecording,
    sendChatMessage,
    deleteChatMessage,
    adminSetLiveState,
  } = useZoumForex();

  const {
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
    isRecording,
    recordedBlob,
    recordedDurationSec,
    startRecording,
    stopRecording,
    clearRecordedBlob,
    uploadRecordedLive,
    remoteStream,
    viewerStatus,
    viewerError,
    remoteHasVideo,
    remoteHasAudio,
    connectViewerWatch,
  } = useWebRtcLive();

  const [alertNotice, setAlertNotice] = useState<string | null>(null);
  const [liveChatInput, setLiveChatInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);

  // Admin Live Controls state
  const [streamTitle, setStreamTitle] = useState('ZoumForex Live Market Breakdown');
  const [streamAccess, setStreamAccess] = useState<MembershipTier>('free');
  const [streamUrl, setStreamUrl] = useState('');
  const [liveBusy, setLiveBusy] = useState(false);

  // Viewer playback audio state
  const [viewerAudioMuted, setViewerAudioMuted] = useState(false);
  const [autoplayBlockedAudio, setAutoplayBlockedAudio] = useState(false);

  // Live Recording & Post-Live Save state
  const [showSaveLiveModal, setShowSaveLiveModal] = useState(false);
  const [saveLiveTitle, setSaveLiveTitle] = useState('');
  const [saveLiveAccess, setSaveLiveAccess] = useState<MembershipTier>('free');
  const [isSavingRecording, setIsSavingRecording] = useState(false);
  const [saveRecordingProgress, setSaveRecordingProgress] = useState('');
  const [saveLivePreviewUrl, setSaveLivePreviewUrl] = useState<string | null>(null);

  // Replay Viewing Modal state
  const [activeReplayModal, setActiveReplayModal] = useState<LiveRecordingItem | null>(null);
  const [replaySpeed, setReplaySpeed] = useState<number>(1);

  // Admin Manual Upload Live Recording state
  const [showAdminUploadModal, setShowAdminUploadModal] = useState(false);
  const [manualUploadFile, setManualUploadFile] = useState<File | null>(null);
  const [manualUploadTitle, setManualUploadTitle] = useState('');
  const [manualUploadAccess, setManualUploadAccess] = useState<MembershipTier>('free');
  const [manualUploadDuration, setManualUploadDuration] = useState('');
  const [isManualUploading, setIsManualUploading] = useState(false);
  const [manualUploadProgress, setManualUploadProgress] = useState('');
  const [deleteConfirmRecordingId, setDeleteConfirmRecordingId] = useState<string | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const offlinePreviewRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const lastHandledSeqRef = useRef<number>(0);

  const normalizedExternalUrl = normalizeLiveUrl(liveSession?.streamUrl || '');
  const isHostingLocalBroadcast = Boolean(isAdmin && localStream && !normalizeLiveUrl(streamUrl));
  const shouldWatchRemoteWebRtc = Boolean(
    liveStatus.isLive &&
      (liveStatus.accessLevel === 'free' || isPaidMember || isAdmin) &&
      !normalizedExternalUrl &&
      !isHostingLocalBroadcast
  );

  // Keep local stream attached to admin preview elements
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
    if (offlinePreviewRef.current) {
      offlinePreviewRef.current.srcObject = localStream;
    }
  }, [localStream, liveStatus.isLive]);

  // Attach remote stream to viewer <video> and handle autoplay unmute cleanly
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el) return;

    if (!remoteStream) {
      el.srcObject = null;
      setAutoplayBlockedAudio(false);
      return;
    }

    el.srcObject = remoteStream;
    el.muted = viewerAudioMuted;

    const tryPlay = async () => {
      try {
        await el.play();
        setAutoplayBlockedAudio(false);
      } catch {
        // Browser blocked unmuted autoplay until user clicks -> play muted and prompt user to unmute
        el.muted = true;
        setViewerAudioMuted(true);
        setAutoplayBlockedAudio(true);
        await el.play().catch(() => undefined);
      }
    };

    void tryPlay();
  }, [remoteStream]);

  // Keep viewer mute toggle synced with video element
  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = viewerAudioMuted;
    }
  }, [viewerAudioMuted]);

  // Sync admin live fields with Firestore
  useEffect(() => {
    if (liveStatus.isLive) {
      setStreamTitle(liveStatus.title);
      setStreamAccess(liveStatus.accessLevel);
    }
  }, [liveStatus.isLive, liveStatus.title, liveStatus.accessLevel]);

  useEffect(() => {
    if (liveSession?.streamUrl !== undefined) {
      setStreamUrl(liveSession.streamUrl);
    }
  }, [liveSession?.streamUrl]);

  // Connect viewer WebRTC socket when watching direct browser broadcast
  useEffect(() => {
    if (!shouldWatchRemoteWebRtc) {
      return;
    }
    const userKey = `${user?.uid || 'anon'}-${isPaidMember ? 'paid' : 'free'}-${isAdmin ? 'adm' : 'mem'}`;
    return connectViewerWatch(true, userKey);
  }, [shouldWatchRemoteWebRtc, user?.uid, isPaidMember, isAdmin, connectViewerWatch]);

  // If Admin started live or refreshed page while live and then turns on camera/screen/mic, auto-connect host signaling
  useEffect(() => {
    if (isAdmin && liveStatus.isLive && localStream && !normalizeLiveUrl(streamUrl) && !hostSignalingActive) {
      void connectHostSignal(streamAccess);
    }
  }, [isAdmin, liveStatus.isLive, localStream, streamUrl, hostSignalingActive, connectHostSignal, streamAccess]);

  // Handle requested capture mode triggered from AdminDashboardModal
  useEffect(() => {
    if (!requestedCapture || requestedCapture.seq === lastHandledSeqRef.current) return;
    lastHandledSeqRef.current = requestedCapture.seq;
    if (isAdmin) {
      void handleStartBroadcastSource(requestedCapture.mode, true);
    }
  }, [requestedCapture, isAdmin]);

  const canWatchCurrentLive =
    liveStatus.accessLevel === 'free' || isPaidMember || isAdmin;

  const handleEnableAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setAlertNotice('In-website live alerts are active whenever you are browsing ZoumForex.');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setAlertNotice('Browser & in-website notifications enabled for live sessions.');
    } else {
      setAlertNotice('In-website LIVE NOW alerts are enabled while this tab is open.');
    }
  };

  // Maintain live preview object URL for post-live replay modal
  useEffect(() => {
    if (!recordedBlob) {
      setSaveLivePreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(recordedBlob);
    setSaveLivePreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [recordedBlob]);

  const handleStartBroadcastSource = async (
    mode: LiveCaptureSource,
    alsoGoLive = false
  ) => {
    setAlertNotice(null);
    const stream = await startCapture(mode);
    if (!stream) return;

    // Clear external URL so direct browser audio/video broadcast reaches all viewers
    setStreamUrl('');

    if (alsoGoLive || liveStatus.isLive) {
      setLiveBusy(true);
      try {
        startRecording(stream);
        await connectHostSignal(streamAccess);
        await adminSetLiveState({
          isLive: true,
          title: streamTitle,
          accessLevel: streamAccess,
          streamUrl: '',
        });
        setAlertNotice(
          mode === 'screen'
            ? 'You are LIVE NOW sharing your chart screen and microphone audio. Recording is ACTIVE for absent members.'
            : mode === 'audio'
            ? 'You are LIVE NOW with voice microphone audio. Recording is ACTIVE for absent members.'
            : 'You are LIVE NOW with camera video and microphone audio. Recording is ACTIVE for absent members.'
        );
      } catch (err) {
        setAlertNotice(
          err instanceof Error ? err.message : 'Could not publish live state.'
        );
      } finally {
        setLiveBusy(false);
      }
    } else {
      setAlertNotice(
        'Camera & microphone ready! Click "Go Live" whenever you want members to see & hear you.'
      );
    }
  };

  const handleGoLive = async () => {
    setLiveBusy(true);
    setAlertNotice(null);
    try {
      const cleanExternalUrl = normalizeLiveUrl(streamUrl);

      if (!cleanExternalUrl) {
        // Direct browser audio/video live mode: ensure mic/camera capture is active!
        let activeStream = localStream;
        if (!activeStream) {
          activeStream = await startCapture('camera');
        }
        if (!activeStream) {
          setLiveBusy(false);
          return;
        }
        startRecording(activeStream);
        await connectHostSignal(streamAccess);
      } else {
        // Switching to external embed URL -> stop direct browser host signaling
        disconnectHostSignal();
      }

      await adminSetLiveState({
        isLive: true,
        title: streamTitle,
        accessLevel: streamAccess,
        streamUrl: cleanExternalUrl,
      });

      setAlertNotice(
        cleanExternalUrl
          ? 'You are LIVE NOW with your external stream link.'
          : 'You are LIVE NOW! Recording is active and will be saved for absent members.'
      );
    } catch (err) {
      setAlertNotice(
        err instanceof Error ? err.message : 'Unable to start live stream. Verify admin sign-in.'
      );
    } finally {
      setLiveBusy(false);
    }
  };

  const handleEndLive = async () => {
    setLiveBusy(true);
    setAlertNotice(null);
    try {
      const hadRecording = isRecording || recordedDurationSec > 0 || Boolean(recordedBlob);
      stopRecording();
      disconnectHostSignal();
      stopCapture();
      await adminSetLiveState({
        isLive: false,
        title: liveStatus.title,
        accessLevel: liveStatus.accessLevel,
        streamUrl: '',
      });
      setAlertNotice('Live stream ended.');
      if (hadRecording) {
        setSaveLiveTitle(streamTitle || liveStatus.title || 'ZoumForex Live Market Breakdown');
        setSaveLiveAccess(streamAccess || liveStatus.accessLevel || 'free');
        setShowSaveLiveModal(true);
      }
    } catch (err) {
      setAlertNotice(err instanceof Error ? err.message : 'Unable to end live stream.');
    } finally {
      setLiveBusy(false);
    }
  };

  const handleConfirmSaveLiveRecording = async () => {
    setIsSavingRecording(true);
    setSaveRecordingProgress('Uploading live recording to media storage...');
    try {
      const res = await uploadRecordedLive();
      if (!res) {
        throw new Error('No live recording was captured.');
      }
      setSaveRecordingProgress('Publishing replay for members...');
      await adminSaveLiveRecording({
        title: saveLiveTitle.trim() || 'ZoumForex Live Market Breakdown',
        videoUrl: res.videoUrl,
        accessLevel: saveLiveAccess,
        duration: res.duration || `${Math.floor(recordedDurationSec / 60).toString().padStart(2, '0')}:${(recordedDurationSec % 60).toString().padStart(2, '0')}`,
        hostName: profile?.displayName || 'Aamiin Axmed · ZoumForex Desk',
      });
      clearRecordedBlob();
      setShowSaveLiveModal(false);
      setAlertNotice('Live recording saved! Absent members can now watch the replay anytime.');
    } catch (err) {
      setAlertNotice(err instanceof Error ? err.message : 'Could not save live recording.');
    } finally {
      setIsSavingRecording(false);
      setSaveRecordingProgress('');
    }
  };

  const handleDiscardLiveRecording = () => {
    clearRecordedBlob();
    setShowSaveLiveModal(false);
  };

  const handleAdminManualUpload = async (e: FormEvent) => {
    e.preventDefault();
    if (!manualUploadFile) return;
    setIsManualUploading(true);
    setManualUploadProgress('Uploading video recording...');
    try {
      const token = (await auth.currentUser?.getIdToken().catch(() => '')) ?? '';
      if (!token) throw new Error('Admin authorization required.');

      const res = await fetch('/api/videos/upload', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': manualUploadFile.type || 'video/mp4',
          'x-file-name': encodeURIComponent(manualUploadFile.name),
        },
        body: manualUploadFile,
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errJson.error || 'Failed to upload video file.');
      }

      const json = (await res.json()) as { videoUrl: string };
      setManualUploadProgress('Publishing replay for members...');

      await adminSaveLiveRecording({
        title: manualUploadTitle.trim() || 'Recorded Live Market Session',
        videoUrl: json.videoUrl,
        accessLevel: manualUploadAccess,
        duration: manualUploadDuration.trim() || '30:00',
        hostName: profile?.displayName || 'Aamiin Axmed · ZoumForex Desk',
      });

      setShowAdminUploadModal(false);
      setManualUploadFile(null);
      setManualUploadTitle('');
      setManualUploadDuration('');
      setAlertNotice('Replay published successfully for members!');
    } catch (err) {
      setAlertNotice(err instanceof Error ? err.message : 'Failed to publish recording.');
    } finally {
      setIsManualUploading(false);
      setManualUploadProgress('');
    }
  };

  const handleDeleteRecording = async (id: string) => {
    try {
      await adminDeleteLiveRecording(id);
      setDeleteConfirmRecordingId(null);
      setAlertNotice('Recording deleted from archive.');
    } catch (err) {
      setAlertNotice(err instanceof Error ? err.message : 'Failed to delete recording.');
    }
  };

  const handleWatchReplay = (item: LiveRecordingItem) => {
    if (item.accessLevel === 'premium' && !isPaidMember && !isAdmin) {
      if (!user || !user.emailVerified) {
        onOpenAuth();
      } else {
        onOpenUpgrade();
      }
      return;
    }
    setReplaySpeed(1);
    setActiveReplayModal(item);
  };

  const handleUnmuteViewerAudio = () => {
    const el = remoteVideoRef.current;
    if (el) {
      el.muted = false;
      el.volume = 1;
      void el.play().catch(() => undefined);
    }
    setViewerAudioMuted(false);
    setAutoplayBlockedAudio(false);
  };

  const handleToggleViewerMute = () => {
    const next = !viewerAudioMuted;
    if (remoteVideoRef.current) {
      remoteVideoRef.current.muted = next;
      if (!next) {
        remoteVideoRef.current.volume = 1;
        void remoteVideoRef.current.play().catch(() => undefined);
      }
    }
    setViewerAudioMuted(next);
    setAutoplayBlockedAudio(false);
  };

  const handleSendLiveChat = async (e: FormEvent) => {
    e.preventDefault();
    setChatError(null);
    if (!liveChatInput.trim()) return;
    try {
      await sendChatMessage(liveChatInput, 'live');
      setLiveChatInput('');
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  const activeLocalVideoTrack = localStream?.getVideoTracks().some((t) => t.enabled) ?? false;

  return (
    <section
      id="live"
      className="border-b border-[var(--zf-border)] bg-[var(--zf-bg-canvas)] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-[var(--zf-accent)]">
              Section 04 · Live Desk (No Fixed Schedule)
            </p>
            <h2
              className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[var(--zf-text-primary)] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              Unscheduled live market sessions.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
              There is no fixed timetable—the ZoumForex mentor goes live with camera, chart screen,
              and voice commentary whenever market structure sets up.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleEnableAlerts()}
            className="btn-liquid-glass inline-flex min-h-[44px] items-center gap-2 px-5 py-2 text-xs font-semibold text-[var(--zf-accent)] whitespace-nowrap shrink-0"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
            <span>Enable Live Alerts</span>
          </button>
        </div>

        {alertNotice && (
          <p role="status" className="mt-4 text-xs font-medium text-[var(--zf-accent)]">
            {alertNotice}
          </p>
        )}

        {/* Admin Live Studio Controls */}
        {isAdmin && (
          <div className="mt-8 rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-accent-box)] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--zf-border)] pb-4">
              <div>
                <p className="font-mono text-xs font-bold text-[var(--zf-accent)]">
                  ADMIN LIVE STUDIO
                </p>
                <p className="mt-0.5 text-sm text-[var(--zf-text-secondary)]">
                  Broadcast live video &amp; voice directly from your camera, chart screen, or
                  microphone—or paste an external stream link.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                {isRecording && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3 py-1 font-mono text-xs font-semibold text-rose-500 animate-pulse">
                    <span className="h-2 w-2 rounded-full bg-rose-500" />
                    <span>
                      REC {Math.floor(recordedDurationSec / 60).toString().padStart(2, '0')}:
                      {(recordedDurationSec % 60).toString().padStart(2, '0')}
                    </span>
                    <span className="hidden sm:inline text-[10px] text-rose-400 font-normal">
                      · Waa la duubayaa si loo keydiyo
                    </span>
                  </span>
                )}
                {liveStatus.isLive && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--zf-border)] bg-[var(--zf-bg-card)] px-3 py-1 font-mono text-xs font-semibold text-[var(--zf-text-primary)] tabular-nums">
                    <Users className="h-3.5 w-3.5 text-[var(--zf-accent)]" aria-hidden="true" />
                    <span>{viewerCount} watching</span>
                  </span>
                )}
                <span className="font-mono text-xs font-semibold text-[var(--zf-text-primary)]">
                  Status: {liveStatus.isLive ? 'LIVE NOW' : 'Offline'}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="live-title-input"
                  className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                >
                  Stream Title
                </label>
                <input
                  id="live-title-input"
                  type="text"
                  value={streamTitle}
                  onChange={(e) => setStreamTitle(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="live-access-select"
                  className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                >
                  Viewer Access
                </label>
                <select
                  id="live-access-select"
                  value={streamAccess}
                  onChange={(e) => setStreamAccess(e.target.value as MembershipTier)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                >
                  <option value="free">Free (All Visitors &amp; Members)</option>
                  <option value="premium">Premium Members Only</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="live-url-input"
                  className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                >
                  Optional External URL (Leave blank for Camera/Mic)
                </label>
                <input
                  id="live-url-input"
                  type="text"
                  value={streamUrl}
                  onChange={(e) => setStreamUrl(e.target.value)}
                  placeholder="Optional: YouTube Live / Twitch / Vimeo"
                  className="mt-1.5 h-11 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>
            </div>

            {/* Direct Broadcast Media Source Buttons */}
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={liveBusy}
                onClick={() => void handleStartBroadcastSource('camera', true)}
                className={`${
                  captureSource === 'camera' && localStream
                    ? 'btn-liquid-gold font-bold'
                    : 'btn-liquid-glass font-semibold'
                } inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs whitespace-nowrap`}
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                <span>
                  {captureSource === 'camera' && localStream
                    ? 'Camera + Mic Active'
                    : 'Go Live: Camera + Mic'}
                </span>
              </button>

              <button
                type="button"
                disabled={liveBusy}
                onClick={() => void handleStartBroadcastSource('screen', true)}
                className={`${
                  captureSource === 'screen' && localStream
                    ? 'btn-liquid-gold font-bold'
                    : 'btn-liquid-glass font-semibold'
                } inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs whitespace-nowrap`}
              >
                <Monitor className="h-4 w-4" aria-hidden="true" />
                <span>
                  {captureSource === 'screen' && localStream
                    ? 'Chart Screen + Mic Active'
                    : 'Go Live: Chart Screen + Mic'}
                </span>
              </button>

              <button
                type="button"
                disabled={liveBusy}
                onClick={() => void handleStartBroadcastSource('audio', true)}
                className={`${
                  captureSource === 'audio' && localStream
                    ? 'btn-liquid-gold font-bold'
                    : 'btn-liquid-glass font-semibold'
                } inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs whitespace-nowrap`}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                <span>
                  {captureSource === 'audio' && localStream
                    ? 'Voice Mic Active'
                    : 'Go Live: Voice Only'}
                </span>
              </button>

              {localStream && (
                <>
                  <button
                    type="button"
                    onClick={toggleMicMute}
                    className={`inline-flex min-h-[42px] items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                      micMuted
                        ? 'border-rose-400/50 bg-rose-600/90 text-white'
                        : 'btn-liquid-glass'
                    }`}
                  >
                    {micMuted ? (
                      <MicOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Mic className="h-4 w-4 text-[var(--zf-accent)]" aria-hidden="true" />
                    )}
                    <span>{micMuted ? 'Mic Muted (Click to Unmute)' : 'Mute Mic'}</span>
                  </button>

                  {localStream.getVideoTracks().length > 0 && (
                    <button
                      type="button"
                      onClick={toggleVideoMuted}
                      className="btn-liquid-glass inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-semibold"
                    >
                      {videoMuted ? (
                        <VideoOff className="h-4 w-4 text-rose-500" aria-hidden="true" />
                      ) : (
                        <Video className="h-4 w-4 text-[var(--zf-accent)]" aria-hidden="true" />
                      )}
                      <span>{videoMuted ? 'Turn Video On' : 'Pause Video'}</span>
                    </button>
                  )}
                </>
              )}
            </div>

            {/* Live Mic Audio Meter + Main Go Live / End Live Buttons */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--zf-border)] pt-4">
              <div className="flex flex-wrap items-center gap-3">
                {!liveStatus.isLive ? (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={liveBusy}
                    onClick={() => void handleGoLive()}
                    className="btn-liquid-gold inline-flex min-h-[44px] items-center gap-2 px-6 py-2.5 text-sm font-bold disabled:opacity-60"
                  >
                    <Radio className="h-4 w-4" aria-hidden="true" />
                    <span>{liveBusy ? 'Starting Live...' : 'Go Live Now'}</span>
                  </motion.button>
                ) : (
                  <>
                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={liveBusy}
                      onClick={() => void handleGoLive()}
                      className="btn-liquid-gold inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs font-bold disabled:opacity-60"
                    >
                      <Radio className="h-4 w-4" aria-hidden="true" />
                      <span>Update Live Details</span>
                    </motion.button>
                    <button
                      type="button"
                      disabled={liveBusy}
                      onClick={() => void handleEndLive()}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-rose-300/40 bg-rose-600/90 px-6 py-2.5 text-sm font-bold text-white backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_8px_22px_rgba(225,29,72,0.28)] transition-all hover:bg-rose-600 disabled:opacity-60"
                    >
                      <VideoOff className="h-4 w-4" aria-hidden="true" />
                      <span>End Live Stream</span>
                    </button>
                    {(recordedBlob || isRecording || recordedDurationSec > 0) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSaveLiveTitle(streamTitle || liveStatus.title || 'ZoumForex Live Market Breakdown');
                          setSaveLiveAccess(streamAccess || liveStatus.accessLevel || 'free');
                          setShowSaveLiveModal(true);
                        }}
                        className="btn-liquid-glass inline-flex min-h-[44px] items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[var(--zf-accent)]"
                      >
                        <HardDrive className="h-4 w-4" aria-hidden="true" />
                        <span>Save Live Replay</span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {localStream && (
                <div className="flex items-center gap-3 rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] px-3.5 py-2">
                  <Mic
                    className={`h-4 w-4 shrink-0 ${
                      micMuted ? 'text-rose-500' : 'text-[var(--zf-accent)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="w-28">
                    <div className="flex items-center justify-between text-[10px] font-mono text-[var(--zf-text-muted)]">
                      <span>{micMuted ? 'MIC MUTED' : 'MIC LIVE'}</span>
                      <span className="tabular-nums">{micMuted ? 0 : micLevel}%</span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--zf-border)]">
                      <div
                        className={`h-full rounded-full transition-all duration-100 ${
                          micMuted ? 'bg-rose-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${micMuted ? 0 : Math.max(4, micLevel)}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {hostError && (
              <div
                role="alert"
                className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs font-medium text-rose-600 dark:text-rose-300"
              >
                <span>{hostError}</span>
                {hostBlockedInIframe && typeof window !== 'undefined' && (
                  <a
                    href={`${window.location.origin}/#live`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-liquid-gold inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Live Studio in New Tab</span>
                  </a>
                )}
              </div>
            )}

            {localStream && !liveStatus.isLive && (
              <div className="mt-4 max-w-sm overflow-hidden rounded-xl border border-[var(--zf-border-strong)] bg-black">
                <video
                  ref={offlinePreviewRef}
                  autoPlay
                  muted
                  playsInline
                  className="aspect-video w-full object-cover"
                />
              </div>
            )}
          </div>
        )}

        {/* Member / Public Live Room View */}
        <div className="mt-8">
          {!liveStatus.isLive ? (
            <div className="rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-8 text-center sm:p-12">
              <Radio className="mx-auto h-9 w-9 text-[var(--zf-text-muted)]" aria-hidden="true" />
              <h3 className="mt-4 font-display text-2xl font-bold text-[var(--zf-text-primary)]">
                Not live right now
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[var(--zf-text-muted)]">
                The desk is currently offline. Enable live alerts above so you are notified the
                moment the mentor goes live.
              </p>
            </div>
          ) : !canWatchCurrentLive ? (
            <div className="rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-8 text-center sm:p-12">
              <Lock className="mx-auto h-9 w-9 text-[var(--zf-accent)]" aria-hidden="true" />
              <p className="mt-3 font-mono text-xs font-bold text-rose-600 dark:text-rose-400">
                LIVE NOW · PREMIUM MEMBERS ONLY
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold text-[var(--zf-text-primary)]">
                {liveStatus.title}
              </h3>
              <p className="mx-auto mt-2 max-w-md text-sm text-[var(--zf-text-secondary)]">
                This live session is restricted to paid ZoumForex members. Sign in with a paid
                account or upgrade to watch and hear the live broadcast.
              </p>
              <button
                type="button"
                onClick={!user || !user.emailVerified ? onOpenAuth : onOpenUpgrade}
                className="btn-liquid-gold mt-6 inline-flex min-h-[44px] items-center justify-center px-6 py-2.5 text-sm font-bold"
              >
                {!user || !user.emailVerified ? 'Sign In to Check Access' : 'Unlock Premium Live'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Video / Audio Player (7 cols) */}
              <div className="overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--zf-border)] px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded bg-rose-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                      LIVE NOW
                    </span>
                    <h3 className="font-display text-sm font-bold text-[var(--zf-text-primary)] sm:text-base">
                      {liveStatus.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-[var(--zf-text-muted)]">
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Users className="h-3.5 w-3.5 text-[var(--zf-accent)]" aria-hidden="true" />
                      {viewerCount}
                    </span>
                    <span>
                      {liveStatus.accessLevel === 'premium' ? 'Premium Stream' : 'Free Stream'}
                    </span>
                  </div>
                </div>

                <div className="relative aspect-video w-full bg-black text-white">
                  {isHostingLocalBroadcast ? (
                    <>
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className={`h-full w-full ${
                          captureSource === 'screen' ? 'object-contain' : 'object-cover'
                        } ${activeLocalVideoTrack ? '' : 'opacity-0'}`}
                      />
                      {!activeLocalVideoTrack && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                          <Mic className="h-10 w-10 text-emerald-400 animate-pulse" aria-hidden="true" />
                          <p className="mt-3 font-display text-base font-bold text-white">
                            Voice Broadcast Live · {liveStatus.hostName}
                          </p>
                          <p className="mt-1 text-xs text-slate-300">
                            {micMuted
                              ? 'Your microphone is muted. Click "Mic Muted" above to speak.'
                              : 'Your microphone voice is streaming live to viewers.'}
                          </p>
                        </div>
                      )}
                      <div className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full bg-black/75 px-3 py-1.5 text-[11px] font-medium text-white">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            hostSignalingActive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                          }`}
                        />
                        <span>
                          {hostSignalingActive
                            ? `Broadcasting Live (${viewerCount} connected) · Local preview muted to prevent echo`
                            : 'Connecting broadcast server...'}
                        </span>
                      </div>
                    </>
                  ) : normalizedExternalUrl ? (
                    (() => {
                      const liveEmbed = normalizeLiveEmbed(normalizedExternalUrl);
                      if (!liveEmbed) return null;
                      return liveEmbed.kind === 'video' ? (
                        <video
                          key={liveEmbed.src}
                          src={liveEmbed.src}
                          controls
                          autoPlay
                          playsInline
                          className="h-full w-full"
                        />
                      ) : (
                        <iframe
                          key={liveEmbed.src}
                          src={liveEmbed.src}
                          title={liveStatus.title}
                          allow="camera; microphone; fullscreen; display-capture; autoplay"
                          allowFullScreen
                          className="h-full w-full"
                        />
                      );
                    })()
                  ) : remoteStream ? (
                    <>
                      <video
                        ref={remoteVideoRef}
                        autoPlay
                        playsInline
                        controls={remoteHasVideo}
                        className={`h-full w-full object-contain ${
                          remoteHasVideo ? '' : 'opacity-0'
                        }`}
                      />
                      {!remoteHasVideo && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
                          <Radio className="h-10 w-10 text-blue-400 animate-pulse" aria-hidden="true" />
                          <p className="mt-3 font-display text-base font-bold text-white">
                            Live Voice Broadcast · {liveStatus.hostName}
                          </p>
                          <p className="mt-1 text-xs text-slate-300">
                            {remoteHasAudio
                              ? 'Mentor is speaking live.'
                              : 'Mentor microphone is currently muted.'}
                          </p>
                        </div>
                      )}

                      {/* Unmute prompt if browser blocked autoplay audio */}
                      {(autoplayBlockedAudio || viewerAudioMuted) && (
                        <button
                          type="button"
                          onClick={handleUnmuteViewerAudio}
                          className="btn-liquid-gold absolute top-1/2 left-1/2 z-20 inline-flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 px-5 py-3 text-sm font-bold shadow-2xl"
                        >
                          <Volume2 className="h-5 w-5" aria-hidden="true" />
                          <span>Tap to Hear Live Audio</span>
                        </button>
                      )}

                      <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleToggleViewerMute}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-black/75 px-3 py-1.5 text-xs font-semibold text-white hover:bg-black"
                        >
                          {viewerAudioMuted ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5 text-rose-400" aria-hidden="true" />
                              <span>Sound Muted</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                              <span>Live Sound On</span>
                            </>
                          )}
                        </button>
                      </div>
                    </>
                  ) : isAdmin ? (
                    <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                      <Camera className="h-9 w-9 text-blue-400" aria-hidden="true" />
                      <p className="mt-3 font-display text-base font-bold text-white">
                        Live Room Ready — Start Your Camera or Mic
                      </p>
                      <p className="mt-1 max-w-md text-xs text-slate-300">
                        Your room is marked LIVE NOW, but no camera, screen, or mic stream is
                        active yet. Click below to broadcast video and voice now:
                      </p>
                      <div className="mt-4 flex flex-wrap justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => void handleStartBroadcastSource('camera', true)}
                          className="btn-liquid-gold inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-bold"
                        >
                          <Camera className="h-4 w-4" aria-hidden="true" />
                          <span>Start Camera + Mic</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStartBroadcastSource('screen', true)}
                          className="btn-liquid-glass inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-semibold text-white"
                        >
                          <Monitor className="h-4 w-4" aria-hidden="true" />
                          <span>Share Chart Screen + Mic</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleStartBroadcastSource('audio', true)}
                          className="btn-liquid-glass inline-flex min-h-[40px] items-center gap-2 px-4 py-2 text-xs font-semibold text-white"
                        >
                          <Mic className="h-4 w-4" aria-hidden="true" />
                          <span>Voice Only</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                      <Radio className="h-9 w-9 text-blue-400 animate-pulse" aria-hidden="true" />
                      <p className="mt-3 font-display text-base font-bold text-white">
                        {viewerStatus === 'denied'
                          ? 'Premium Live Access Required'
                          : viewerStatus === 'error'
                          ? 'Reconnecting to Live Broadcast...'
                          : viewerStatus === 'connecting'
                          ? 'Connecting to Live Audio & Video...'
                          : `Waiting for ${liveStatus.hostName} to start camera or mic...`}
                      </p>
                      <p className="mt-1 max-w-md text-xs text-slate-300">
                        {viewerError ||
                          'Audio and video will appear automatically as soon as the mentor activates their camera, chart screen, or microphone.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* In-Page Live Chat (5 cols) */}
              <div className="flex h-[420px] flex-col rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] lg:col-span-5">
                <div className="border-b border-[var(--zf-border)] px-5 py-3.5">
                  <h3 className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                    Live Stream Chat
                  </h3>
                  <p className="text-xs text-[var(--zf-text-muted)]">
                    Real-time chat during the live broadcast
                  </p>
                </div>

                <div className="flex-1 space-y-3 overflow-y-auto p-4">
                  {!user || !user.emailVerified ? (
                    <div className="flex h-full flex-col items-center justify-center text-center">
                      <p className="text-sm text-[var(--zf-text-secondary)]">
                        Sign in to read and send live stream messages.
                      </p>
                      <button
                        type="button"
                        onClick={onOpenAuth}
                        className="btn-liquid-gold mt-3 inline-flex min-h-[44px] items-center justify-center px-5 py-2 text-xs font-bold"
                      >
                        Sign In
                      </button>
                    </div>
                  ) : liveMessages.length === 0 ? (
                    <p className="text-center text-xs text-[var(--zf-text-muted)]">
                      No messages in this live stream yet. Start the discussion below.
                    </p>
                  ) : (
                    liveMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] px-3.5 py-2.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--zf-text-primary)]">
                            {msg.authorName}{' '}
                            <span className="ml-1 font-mono text-[11px] font-normal text-[var(--zf-accent)]">
                              · {msg.authorTier}
                            </span>
                          </span>
                          {(isAdmin || msg.authorId === user.uid) && (
                            <button
                              type="button"
                              aria-label="Delete message"
                              onClick={() => void deleteChatMessage(msg.id)}
                              className="text-[var(--zf-text-muted)] hover:text-rose-500"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1 text-[var(--zf-text-secondary)]">{msg.text}</p>
                      </div>
                    ))
                  )}
                </div>

                {user && user.emailVerified && (
                  <form
                    onSubmit={(e) => void handleSendLiveChat(e)}
                    className="border-t border-[var(--zf-border)] p-3"
                  >
                    {chatError && (
                      <p className="mb-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                        {chatError}
                      </p>
                    )}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={liveChatInput}
                        onChange={(e) => setLiveChatInput(e.target.value)}
                        placeholder="Write a message in live chat..."
                        maxLength={600}
                        className="h-10 flex-1 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Send live chat message"
                        className="btn-liquid-gold inline-flex h-10 w-10 shrink-0 items-center justify-center"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Past Live Recordings & Replays Gallery (Duubistii Live-yada Hore) */}
        <div id="live-replays" className="mt-16 border-t border-[var(--zf-border)] pt-12">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <span className="font-mono text-xs font-semibold text-[var(--zf-accent)] uppercase tracking-wider">
                ARCHIVE &amp; ON-DEMAND REPLAYS · DUUBISTII LIVE-YADA HORE
              </span>
              <h3 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight text-[var(--zf-text-primary)] sm:text-3xl">
                Past Live Market Replays
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
                Dhamaan xubnaha iyo ardayda aan tooska ula socon karin fadhigii live-ka ahaa waxay halkan ka daawan karaan fadhiyadii oo dhan oo buuxa (Watch full recordings of previous live mentor desk sessions anytime).
              </p>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setShowAdminUploadModal(true)}
                className="btn-liquid-gold inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
              >
                <UploadCloud className="h-4 w-4" aria-hidden="true" />
                <span>Soo Geli Live Duuban</span>
              </button>
            )}
          </div>

          {liveRecordings.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-8 text-center sm:p-12">
              <Film className="mx-auto h-10 w-10 text-[var(--zf-text-muted)]" aria-hidden="true" />
              <h4 className="mt-4 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                Weli ma jiraan live-yo hore oo la keydiyay
              </h4>
              <p className="mx-auto mt-2 max-w-md text-sm text-[var(--zf-text-muted)]">
                Marka uu baruhu qabto fadhi live ah oo uu soo gabagabeeyo, duubista ayaa toos halkan ugu soo bixi doonta si ay u daawadaan xubnihii ka maqnaa 24/7.
              </p>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {liveRecordings.map((recording) => {
                const isLocked = recording.accessLevel === 'premium' && !isPaidMember && !isAdmin;
                return (
                  <div
                    key={recording.id}
                    className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] transition-all duration-300 hover:border-[var(--zf-border-strong)] hover:shadow-2xl"
                  >
                    {/* Thumbnail Box */}
                    <div
                      onClick={() => handleWatchReplay(recording)}
                      className="relative aspect-video w-full cursor-pointer overflow-hidden bg-gradient-to-br from-neutral-950 via-zinc-900 to-black"
                    >
                      {/* Subtle pattern background */}
                      <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(#e6c278_1px,transparent_1px)] [background-size:16px_16px]" />

                      {/* Play Button Icon */}
                      <div className="absolute inset-0 flex items-center justify-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[var(--zf-accent)]/80 bg-[var(--zf-accent)]/20 text-[var(--zf-accent)] backdrop-blur-md shadow-lg shadow-[var(--zf-accent)]/25 transition-transform duration-300 group-hover:scale-110">
                          {isLocked ? (
                            <Lock className="h-5 w-5 text-amber-400" />
                          ) : (
                            <Play className="h-5 w-5 fill-current ml-0.5" />
                          )}
                        </div>
                      </div>

                      {/* Tier Tag */}
                      <div className="absolute top-3 left-3">
                        {recording.accessLevel === 'premium' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-amber-300 backdrop-blur-md">
                            <Lock className="h-2.5 w-2.5" />
                            <span>PREMIUM REPLAY</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300 backdrop-blur-md">
                            <Sparkles className="h-2.5 w-2.5" />
                            <span>FREE REPLAY</span>
                          </span>
                        )}
                      </div>

                      {/* Duration Tag */}
                      <div className="absolute bottom-3 right-3">
                        <span className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-black/80 px-2 py-0.5 font-mono text-[11px] font-medium text-white/95 backdrop-blur-md">
                          <Clock className="h-3 w-3 text-[var(--zf-accent)]" />
                          <span>{recording.duration}</span>
                        </span>
                      </div>
                    </div>

                    {/* Card Content */}
                    <div className="flex flex-1 flex-col justify-between p-5">
                      <div>
                        <h4
                          onClick={() => handleWatchReplay(recording)}
                          className="cursor-pointer font-display text-base font-bold text-[var(--zf-text-primary)] transition-colors group-hover:text-[var(--zf-accent)] line-clamp-2"
                        >
                          {recording.title}
                        </h4>
                        <div className="mt-2.5 flex flex-wrap items-center gap-3 text-xs text-[var(--zf-text-muted)]">
                          <span>Host: {recording.hostName || 'Aamiin Axmed'}</span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Calendar className="h-3 w-3" />
                            <span>{formatRecordingDate(recording.createdAt)}</span>
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-[var(--zf-border)] pt-3.5">
                        <button
                          type="button"
                          onClick={() => handleWatchReplay(recording)}
                          className={`${
                            isLocked
                              ? 'btn-liquid-glass text-amber-400'
                              : 'btn-liquid-gold'
                          } inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold`}
                        >
                          {isLocked ? (
                            <>
                              <Lock className="h-3.5 w-3.5" />
                              <span>Unlock Replay</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5 fill-current" />
                              <span>Daawo Duubista</span>
                            </>
                          )}
                        </button>

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setDeleteConfirmRecordingId(recording.id)}
                            aria-label="Delete live recording"
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--zf-border)] text-[var(--zf-text-muted)] hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Save Live Recording Post-Session Modal */}
      {showSaveLiveModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[var(--zf-border)] pb-4">
              <div>
                <span className="font-mono text-[10px] font-bold text-[var(--zf-accent)] uppercase tracking-wider">
                  Live Stream Ended · Duubistii Live-ka
                </span>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                  Save Recording for Absent Members?
                </h3>
                <p className="mt-1 text-xs text-[var(--zf-text-secondary)]">
                  Ma rabtaa in aad keydiso fadhigan si ay u daawadaan ardayda iyo xubnaha ka maqnaa live-ka?
                </p>
              </div>
              <button
                type="button"
                onClick={handleDiscardLiveRecording}
                disabled={isSavingRecording}
                className="text-[var(--zf-text-muted)] hover:text-[var(--zf-text-primary)]"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Video preview if available */}
            {saveLivePreviewUrl && (
              <div className="mt-4 overflow-hidden rounded-xl border border-[var(--zf-border)] bg-black">
                <video
                  src={saveLivePreviewUrl}
                  controls
                  playsInline
                  className="aspect-video w-full object-cover"
                />
              </div>
            )}

            <div className="mt-4 space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] px-4 py-2.5 text-xs">
                <span className="text-[var(--zf-text-secondary)]">Recorded Duration (Muddada la duubay):</span>
                <span className="font-mono font-bold text-[var(--zf-accent)]">
                  {Math.floor(recordedDurationSec / 60).toString().padStart(2, '0')}:
                  {(recordedDurationSec % 60).toString().padStart(2, '0')}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--zf-text-secondary)]">
                  Replay Title (Cinwaanka Duubista)
                </label>
                <input
                  type="text"
                  value={saveLiveTitle}
                  onChange={(e) => setSaveLiveTitle(e.target.value)}
                  maxLength={140}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                  placeholder="e.g. EURUSD London Breakout &amp; Risk Management Breakdown"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--zf-text-secondary)]">
                  Viewer Access Level (Yaa daawan kara?)
                </label>
                <select
                  value={saveLiveAccess}
                  onChange={(e) => setSaveLiveAccess(e.target.value as MembershipTier)}
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                >
                  <option value="free">Free (All Members &amp; Visitors / Qof walba)</option>
                  <option value="premium">Premium Only (Xubnaha VIP-da)</option>
                </select>
              </div>

              {saveRecordingProgress && (
                <div className="flex items-center gap-2 rounded-lg bg-[var(--zf-accent)]/10 border border-[var(--zf-accent)]/30 px-3.5 py-2 text-xs font-medium text-[var(--zf-accent)]">
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--zf-accent)] border-t-transparent" />
                  <span>{saveRecordingProgress}</span>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--zf-border)] pt-4">
              <button
                type="button"
                disabled={isSavingRecording}
                onClick={handleDiscardLiveRecording}
                className="btn-liquid-glass px-4 py-2 text-xs font-semibold text-rose-400 hover:text-rose-300"
              >
                Discard / Ha Keydin
              </button>
              <button
                type="button"
                disabled={isSavingRecording}
                onClick={() => void handleConfirmSaveLiveRecording()}
                className="btn-liquid-gold inline-flex items-center gap-2 px-5 py-2 text-xs font-bold disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{isSavingRecording ? 'Saving...' : 'Save & Publish Replay / Keydi oo Daabac'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Replay Watch Modal */}
      {activeReplayModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 sm:p-6 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="relative flex max-h-[95vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[var(--zf-border)] px-5 py-3.5">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <span className="rounded bg-[var(--zf-accent)]/20 border border-[var(--zf-accent)]/40 px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--zf-accent)] whitespace-nowrap">
                  REPLAY
                </span>
                <h3 className="truncate font-display text-sm font-bold text-[var(--zf-text-primary)] sm:text-base">
                  {activeReplayModal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveReplayModal(null)}
                className="rounded-lg p-1 text-[var(--zf-text-muted)] hover:bg-[var(--zf-bg-elevated)] hover:text-[var(--zf-text-primary)]"
                aria-label="Close replay modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Video Player */}
            <div className="relative aspect-video w-full bg-black">
              <video
                src={activeReplayModal.videoUrl}
                controls
                autoPlay
                playsInline
                className="h-full w-full object-contain"
                ref={(el) => {
                  if (el) {
                    el.playbackRate = replaySpeed;
                  }
                }}
              />
            </div>

            {/* Modal Controls & Details */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] px-5 py-3">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--zf-text-secondary)]">
                <span className="inline-flex items-center gap-1 font-mono">
                  <Clock className="h-3.5 w-3.5 text-[var(--zf-accent)]" />
                  <span>{activeReplayModal.duration}</span>
                </span>
                <span className="text-[var(--zf-border-strong)]">|</span>
                <span>Host: {activeReplayModal.hostName}</span>
                <span className="text-[var(--zf-border-strong)]">|</span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="h-3.5 w-3.5 text-[var(--zf-accent)]" />
                  <span>{formatRecordingDate(activeReplayModal.createdAt)}</span>
                </span>
              </div>

              {/* Playback Speed Selector */}
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] text-[var(--zf-text-muted)]">SPEED:</span>
                {[0.75, 1, 1.25, 1.5, 2].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setReplaySpeed(spd)}
                    className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold transition-colors ${
                      replaySpeed === spd
                        ? 'bg-[var(--zf-accent)] text-black'
                        : 'border border-[var(--zf-border)] text-[var(--zf-text-secondary)] hover:text-[var(--zf-text-primary)]'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[var(--zf-bg-card)] px-5 py-3 text-xs text-[var(--zf-text-secondary)]">
              <p className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--zf-accent)] shrink-0" />
                <span>
                  <strong>Duubistii Live-ka:</strong> Fadhigan waxaa loo keydiyay ardayda iyo xubnaha ka maqnaa live-ka si ay wakhti kasta u daawadaan.
                </span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Admin Manual Upload Modal */}
      {showAdminUploadModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md animate-in fade-in duration-200"
        >
          <div className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-[var(--zf-border)] pb-4">
              <div>
                <span className="font-mono text-[10px] font-bold text-[var(--zf-accent)] uppercase tracking-wider">
                  Admin Live Replays Desk
                </span>
                <h3 className="mt-1 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                  Upload Past Live Recording
                </h3>
                <p className="mt-1 text-xs text-[var(--zf-text-secondary)]">
                  Soo geli video fadhi live ah oo hore loo duubay si ay xubnuhu u daawadaan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAdminUploadModal(false)}
                disabled={isManualUploading}
                className="text-[var(--zf-text-muted)] hover:text-[var(--zf-text-primary)]"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleAdminManualUpload(e)} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--zf-text-secondary)]">
                  Video File (MP4, WebM, MOV)
                </label>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  required
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setManualUploadFile(file);
                    if (file && !manualUploadTitle) {
                      setManualUploadTitle(file.name.replace(/\.[^/.]+$/, ''));
                    }
                  }}
                  className="mt-1 block w-full text-xs text-[var(--zf-text-primary)] file:mr-3 file:rounded-lg file:border-0 file:bg-[var(--zf-accent)]/20 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[var(--zf-accent)] hover:file:bg-[var(--zf-accent)]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--zf-text-secondary)]">
                  Recording Title
                </label>
                <input
                  type="text"
                  required
                  value={manualUploadTitle}
                  onChange={(e) => setManualUploadTitle(e.target.value)}
                  placeholder="e.g. New York Session Market Structure Live"
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--zf-text-secondary)]">
                    Access Level
                  </label>
                  <select
                    value={manualUploadAccess}
                    onChange={(e) => setManualUploadAccess(e.target.value as MembershipTier)}
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                  >
                    <option value="free">Free (All Members)</option>
                    <option value="premium">Premium Only</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--zf-text-secondary)]">
                    Duration (e.g. 35:20)
                  </label>
                  <input
                    type="text"
                    value={manualUploadDuration}
                    onChange={(e) => setManualUploadDuration(e.target.value)}
                    placeholder="30:00"
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                  />
                </div>
              </div>

              {manualUploadProgress && (
                <div className="flex items-center gap-2 rounded-lg bg-[var(--zf-accent)]/10 border border-[var(--zf-accent)]/30 px-3.5 py-2 text-xs font-medium text-[var(--zf-accent)]">
                  <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--zf-accent)] border-t-transparent" />
                  <span>{manualUploadProgress}</span>
                </div>
              )}

              <div className="mt-6 flex items-center justify-end gap-3 border-t border-[var(--zf-border)] pt-4">
                <button
                  type="button"
                  onClick={() => setShowAdminUploadModal(false)}
                  disabled={isManualUploading}
                  className="btn-liquid-glass px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isManualUploading || !manualUploadFile}
                  className="btn-liquid-gold inline-flex items-center gap-2 px-5 py-2 text-xs font-bold disabled:opacity-60"
                >
                  <UploadCloud className="h-4 w-4" />
                  <span>{isManualUploading ? 'Uploading...' : 'Upload &amp; Publish'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmRecordingId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-5 shadow-2xl">
            <h4 className="font-display text-base font-bold text-[var(--zf-text-primary)]">
              Delete Recording?
            </h4>
            <p className="mt-2 text-xs text-[var(--zf-text-secondary)]">
              Ma hubtaa in aad tirtirto duubistan? Ardayda iyo xubnuhu ma awoodi doonaan in ay dib u daawadaan.
            </p>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteConfirmRecordingId(null)}
                className="btn-liquid-glass px-3.5 py-1.5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteRecording(deleteConfirmRecordingId)}
                className="rounded-full bg-rose-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
