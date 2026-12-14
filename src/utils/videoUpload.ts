import { auth } from '../firebase';

export interface UploadedVideoResult {
  filename: string;
  videoUrl: string;
  sizeBytes: number;
}

export interface UploadedVideoLibraryItem {
  filename: string;
  videoUrl: string;
  sizeBytes: number;
  uploadedAt: string;
}

const MAX_VIDEO_BYTES = 300 * 1024 * 1024;
const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.m4v', '.ogg'];

export function isSupportedVideoFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_VIDEO_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  const hasVideoMime = file.type.toLowerCase().startsWith('video/');
  return hasAllowedExt || hasVideoMime;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatVideoDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '10:00';
  const total = Math.round(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function readVideoDuration(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl);
      video.remove();
    };

    video.onloadedmetadata = () => {
      const formatted = Number.isFinite(video.duration)
        ? formatVideoDuration(video.duration)
        : null;
      cleanup();
      resolve(formatted);
    };

    video.onerror = () => {
      cleanup();
      resolve(null);
    };

    video.src = objectUrl;
  });
}

export async function uploadCourseVideoFile(
  file: File,
  onProgress?: (percent: number) => void
): Promise<UploadedVideoResult> {
  if (!isSupportedVideoFile(file)) {
    throw new Error('Unsupported file format. Choose an .mp4, .mov, .webm, .m4v, or .ogg video.');
  }
  if (file.size > MAX_VIDEO_BYTES) {
    throw new Error('Video is larger than 300 MB. Please compress or split the video.');
  }

  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Please sign in as Admin first.');
  }
  const idToken = await currentUser.getIdToken();

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/videos/upload');
    xhr.setRequestHeader('Authorization', `Bearer ${idToken}`);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name));

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      let data: { error?: string; filename?: string; videoUrl?: string; sizeBytes?: number } = {};
      try {
        data = JSON.parse(xhr.responseText || '{}');
      } catch {
        // ignore JSON parse failure
      }

      if (xhr.status >= 200 && xhr.status < 300 && data.videoUrl && data.filename) {
        onProgress?.(100);
        resolve({
          filename: data.filename,
          videoUrl: data.videoUrl,
          sizeBytes: data.sizeBytes ?? file.size,
        });
      } else {
        reject(new Error(data.error || `Upload failed with status ${xhr.status}.`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading video. Please try again.'));
    };

    xhr.onabort = () => {
      reject(new Error('Video upload was cancelled.'));
    };

    xhr.send(file);
  });
}

export async function fetchUploadedVideoLibrary(): Promise<UploadedVideoLibraryItem[]> {
  const currentUser = auth.currentUser;
  if (!currentUser) return [];
  const idToken = await currentUser.getIdToken();
  const res = await fetch('/api/videos/library', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { videos?: UploadedVideoLibraryItem[] };
  return data.videos ?? [];
}

export async function deleteUploadedVideoFileByUrl(videoUrl: string): Promise<void> {
  if (!videoUrl.startsWith('/api/videos/')) return;
  const filename = videoUrl.slice('/api/videos/'.length).split('?')[0];
  if (!filename) return;
  const currentUser = auth.currentUser;
  if (!currentUser) return;
  try {
    const idToken = await currentUser.getIdToken();
    await fetch(`/api/videos/${encodeURIComponent(filename)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    });
  } catch {
    // Best-effort server file cleanup
  }
}
