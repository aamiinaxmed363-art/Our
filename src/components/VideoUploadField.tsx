import { ChangeEvent, DragEvent, useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Film,
  FolderOpen,
  Link as LinkIcon,
  Monitor,
  Square,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  UploadedVideoLibraryItem,
  deleteUploadedVideoFileByUrl,
  fetchUploadedVideoLibrary,
  formatFileSize,
  formatVideoDuration,
  isSupportedVideoFile,
  readVideoDuration,
} from '../utils/videoUpload';

export type VideoSourceMode = 'file' | 'record' | 'library' | 'url';

interface VideoUploadFieldProps {
  selectedFile: File | null;
  onSelectFile: (file: File | null) => void;
  videoUrl: string;
  onChangeVideoUrl: (url: string) => void;
  onAutoFillMeta?: (meta: { suggestedTitle?: string; duration?: string }) => void;
  uploadProgress: number | null;
  disabled?: boolean;
  compact?: boolean;
}

export function VideoUploadField({
  selectedFile,
  onSelectFile,
  videoUrl,
  onChangeVideoUrl,
  onAutoFillMeta,
  uploadProgress,
  disabled = false,
  compact = false,
}: VideoUploadFieldProps) {
  const [mode, setMode] = useState<VideoSourceMode>('file');
  const [dragActive, setDragActive] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [libraryVideos, setLibraryVideos] = useState<UploadedVideoLibraryItem[]>([]);
  const [loadingLibrary, setLoadingLibrary] = useState(false);

  // Browser video recording state
  const [recording, setRecording] = useState(false);
  const [recordMode, setRecordMode] = useState<'camera' | 'screen'>('camera');
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recordPreviewRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordSecondsRef = useRef(0);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [selectedFile]);

  useEffect(() => {
    return () => {
      stopRecorderCleanup();
    };
  }, []);

  useEffect(() => {
    if (mode !== 'library') return;
    setLoadingLibrary(true);
    void fetchUploadedVideoLibrary()
      .then(setLibraryVideos)
      .finally(() => setLoadingLibrary(false));
  }, [mode]);

  function stopRecorderCleanup() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (recordPreviewRef.current) {
      recordPreviewRef.current.srcObject = null;
    }
  }

  const processChosenFile = async (file: File) => {
    setLocalError(null);
    if (!isSupportedVideoFile(file)) {
      setLocalError('Choose a video file (.mp4, .mov, .webm, .m4v, or .ogg).');
      return;
    }
    onSelectFile(file);
    onChangeVideoUrl('');

    const cleanName = file.name
      .replace(/\.[^/.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    const duration = await readVideoDuration(file);
    onAutoFillMeta?.({
      suggestedTitle: cleanName.length >= 2 ? cleanName : undefined,
      duration: duration ?? undefined,
    });
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processChosenFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    if (disabled) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processChosenFile(file);
    }
  };

  const handleStartRecording = async (captureSource: 'camera' | 'screen') => {
    setLocalError(null);
    if (typeof MediaRecorder === 'undefined') {
      setLocalError('Video recording is not supported in this browser. Upload a video file instead.');
      return;
    }

    try {
      let stream: MediaStream;
      if (captureSource === 'screen') {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        try {
          const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
          const combined = new MediaStream([
            ...displayStream.getVideoTracks(),
            ...micStream.getAudioTracks(),
          ]);
          displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
            micStream.getTracks().forEach((t) => t.stop());
          });
          stream = combined;
        } catch {
          stream = displayStream;
        }
      } else {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
      }

      mediaStreamRef.current = stream;
      setRecordMode(captureSource);
      chunksRef.current = [];
      recordSecondsRef.current = 0;
      setRecordSeconds(0);

      if (recordPreviewRef.current) {
        recordPreviewRef.current.srcObject = stream;
        void recordPreviewRef.current.play().catch(() => undefined);
      }

      const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const recordedType = recorder.mimeType || 'video/webm';
        const ext = recordedType.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: recordedType });
        const recordedFile = new File(
          [blob],
          `zoumforex-lesson-${new Date().toISOString().slice(0, 10)}.${ext}`,
          { type: recordedType }
        );
        const durationLabel = formatVideoDuration(recordSecondsRef.current);
        stopRecorderCleanup();
        setRecording(false);
        onSelectFile(recordedFile);
        onChangeVideoUrl('');
        onAutoFillMeta?.({ duration: durationLabel });
        setMode('file');
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setRecording(true);

      timerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
      }, 1000);
    } catch {
      stopRecorderCleanup();
      setRecording(false);
      setLocalError('Camera, screen, or microphone permission was denied.');
    }
  };

  const handleStopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopRecorderCleanup();
      setRecording(false);
    }
  };

  const handleDeleteLibraryItem = async (item: UploadedVideoLibraryItem) => {
    await deleteUploadedVideoFileByUrl(item.videoUrl);
    setLibraryVideos((prev) => prev.filter((v) => v.filename !== item.filename));
    if (videoUrl === item.videoUrl) {
      onChangeVideoUrl('');
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          disabled={disabled || recording}
          onClick={() => setMode('file')}
          className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1 text-[11px] font-semibold ${
            mode === 'file' ? 'btn-liquid-gold' : 'btn-liquid-glass'
          }`}
        >
          <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
          <span>My Video File</span>
        </button>

        <button
          type="button"
          disabled={disabled}
          onClick={() => setMode('record')}
          className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1 text-[11px] font-semibold ${
            mode === 'record' ? 'btn-liquid-gold' : 'btn-liquid-glass'
          }`}
        >
          <Camera className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Record Lesson</span>
        </button>

        <button
          type="button"
          disabled={disabled || recording}
          onClick={() => setMode('library')}
          className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1 text-[11px] font-semibold ${
            mode === 'library' ? 'btn-liquid-gold' : 'btn-liquid-glass'
          }`}
        >
          <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Uploaded Library</span>
        </button>

        <button
          type="button"
          disabled={disabled || recording}
          onClick={() => {
            onSelectFile(null);
            setMode('url');
          }}
          className={`inline-flex min-h-[34px] items-center gap-1.5 px-3 py-1 text-[11px] font-semibold ${
            mode === 'url' ? 'btn-liquid-gold' : 'btn-liquid-glass'
          }`}
        >
          <LinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Video Link</span>
        </button>
      </div>

      {/* Mode 1: Device File Upload */}
      {mode === 'file' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-xl border border-dashed p-3.5 transition-colors ${
            dragActive
              ? 'border-[var(--zf-accent)] bg-[#3B82F6]/15'
              : 'border-[var(--zf-border-strong)] bg-[var(--zf-bg-input)]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg,video/*"
            disabled={disabled}
            onChange={handleFileInput}
            className="hidden"
          />

          {selectedFile ? (
            <div className="space-y-2.5">
              {!compact && previewUrl && (
                <video
                  src={previewUrl}
                  controls
                  playsInline
                  className="aspect-video w-full rounded-lg border border-white/15 bg-black"
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-[var(--zf-text-primary)]">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--zf-accent)]" />
                    <span className="truncate">{selectedFile.name}</span>
                  </p>
                  <p className="mt-0.5 font-mono text-[11px] text-[var(--zf-text-muted)]">
                    {formatFileSize(selectedFile.size)} · Ready to upload to course
                  </p>
                </div>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onSelectFile(null)}
                  className="btn-liquid-glass px-3 py-1.5 text-[11px] font-semibold shrink-0"
                >
                  Change
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-2 text-center">
              <Film className="h-7 w-7 text-[var(--zf-accent)]" aria-hidden="true" />
              <p className="mt-2 text-xs font-semibold text-[var(--zf-text-primary)]">
                Upload a video you made from your phone or computer
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--zf-text-muted)]">
                Supports .mp4, .mov, .webm, .m4v up to 300 MB
              </p>
              <button
                type="button"
                disabled={disabled}
                onClick={() => fileInputRef.current?.click()}
                className="btn-liquid-glass mt-3 inline-flex min-h-[36px] items-center gap-2 px-4 py-1.5 text-xs font-semibold text-[var(--zf-accent)]"
              >
                <UploadCloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Choose Video File</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Record Directly in Browser */}
      {mode === 'record' && (
        <div className="space-y-3 rounded-xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-input)] p-3.5">
          <div className="relative aspect-video w-full overflow-hidden rounded-lg border border-white/15 bg-black text-white">
            <video
              ref={recordPreviewRef}
              muted
              playsInline
              autoPlay
              className="h-full w-full object-cover"
            />
            {!recording && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/75 p-4 text-center">
                <Camera className="h-7 w-7 text-blue-400" />
                <p className="mt-2 text-xs font-semibold text-white">
                  Record a trading lesson directly with your camera or chart screen
                </p>
              </div>
            )}
            {recording && (
              <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-2 rounded-full bg-black/80 px-3 py-1 font-mono text-xs font-bold text-rose-400">
                <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                <span>
                  REC {recordMode === 'screen' ? 'SCREEN' : 'CAMERA'} ·{' '}
                  {formatVideoDuration(recordSeconds)}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {!recording ? (
              <>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void handleStartRecording('camera')}
                  className="btn-liquid-gold inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold"
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span>Record Camera</span>
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => void handleStartRecording('screen')}
                  className="btn-liquid-glass inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[var(--zf-accent)]"
                >
                  <Monitor className="h-3.5 w-3.5" />
                  <span>Record Chart Screen</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-full border border-rose-300/40 bg-rose-600/90 px-4 py-1.5 text-xs font-bold text-white"
              >
                <Square className="h-3.5 w-3.5" />
                <span>Stop &amp; Attach Video ({formatVideoDuration(recordSeconds)})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mode 3: Previously Uploaded Videos Library */}
      {mode === 'library' && (
        <div className="max-h-48 space-y-2 overflow-y-auto rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] p-3">
          {loadingLibrary ? (
            <p className="text-xs text-[var(--zf-text-muted)]">Loading your uploaded videos...</p>
          ) : libraryVideos.length === 0 ? (
            <p className="text-xs text-[var(--zf-text-muted)]">
              No uploaded videos saved yet. Switch to &ldquo;My Video File&rdquo; to upload one.
            </p>
          ) : (
            libraryVideos.map((item) => {
              const selected = videoUrl === item.videoUrl;
              return (
                <div key={item.filename} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFile(null);
                      onChangeVideoUrl(item.videoUrl);
                    }}
                    className={`flex flex-1 items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      selected
                        ? 'border-[var(--zf-accent-soft)] bg-[#3B82F6]/20 text-[var(--zf-text-primary)]'
                        : 'border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] text-[var(--zf-text-secondary)] hover:border-[var(--zf-border-strong)]'
                    }`}
                  >
                    <span className="truncate font-medium">{item.filename}</span>
                    <span className="ml-2 shrink-0 font-mono text-[11px] text-[var(--zf-text-muted)]">
                      {formatFileSize(item.sizeBytes)}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete uploaded video ${item.filename}`}
                    onClick={() => void handleDeleteLibraryItem(item)}
                    className="btn-liquid-glass inline-flex h-8 w-8 shrink-0 items-center justify-center text-[var(--zf-text-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Mode 4: Optional URL Input */}
      {mode === 'url' && (
        <input
          type="text"
          value={videoUrl}
          onChange={(e) => {
            onSelectFile(null);
            onChangeVideoUrl(e.target.value);
          }}
          placeholder="Direct .mp4 link, Google Drive, Vimeo, or YouTube URL"
          className="h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
        />
      )}

      {/* Upload Progress */}
      {uploadProgress !== null && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-[var(--zf-accent)]">
            <span>Uploading video to ZoumForex...</span>
            <span>{uploadProgress}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--zf-border)]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#60A5FA] transition-all duration-150"
              style={{ width: `${uploadProgress}%` }}
            />
          </div>
        </div>
      )}

      {localError && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{localError}</p>
      )}
    </div>
  );
}
