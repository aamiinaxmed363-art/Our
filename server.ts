import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocket, WebSocketServer } from 'ws';

interface FirebaseConfigFile {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}


const PORT = Number(process.env.PORT) || 3000;
const ADMIN_BOOTSTRAP_EMAIL = 'aamiinaxmed363@gmail.com';
const MAX_VIDEO_BYTES = 300 * 1024 * 1024; // 300 MB
const VIDEOS_DIR = path.resolve(process.cwd(), 'uploads', 'videos');
const DIST_DIR = path.resolve(process.cwd(), 'dist');

fs.mkdirSync(VIDEOS_DIR, { recursive: true });

const ALLOWED_EXT_BY_MIME: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'video/x-m4v': '.m4v',
  'video/ogg': '.ogg',
  'application/ogg': '.ogg',
};

const MIME_BY_EXT: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.ogg': 'video/ogg',
};

const SAFE_FILENAME_RE = /^[a-zA-Z0-9_-]+\.(mp4|webm|mov|m4v|ogg)$/;

function loadFirebaseConfig(): FirebaseConfigFile {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseConfigFile;
}

const firebaseConfig = loadFirebaseConfig();

interface VerifiedFirebaseAccount {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface VerifiedAdmin {
  uid: string;
  email: string;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseAccount | null> {
  if (!idToken || idToken.length > 4096) {
    return null;
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    return null;
  }

  const lookupData = (await lookupRes.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      emailVerified?: boolean;
    }>;
  };
  const account = lookupData.users?.[0];
  if (!account?.localId || !account.email) {
    return null;
  }

  return {
    uid: account.localId,
    email: account.email.toLowerCase(),
    emailVerified: Boolean(account.emailVerified),
  };
}

async function fetchUserFirestoreAccess(
  uid: string,
  idToken: string
): Promise<{ role: string; membershipTier: string } | null> {
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const userDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/users/${encodeURIComponent(uid)}`;

  const docRes = await fetch(userDocUrl, {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!docRes.ok) {
    return null;
  }

  const docJson = (await docRes.json()) as {
    fields?: {
      role?: { stringValue?: string };
      membershipTier?: { stringValue?: string };
    };
  };

  return {
    role: docJson.fields?.role?.stringValue || 'member',
    membershipTier: docJson.fields?.membershipTier?.stringValue || 'free',
  };
}

async function verifyAdminToken(idToken: string): Promise<VerifiedAdmin | null> {
  const account = await verifyFirebaseIdToken(idToken);
  if (!account || !account.emailVerified) {
    return null;
  }

  if (account.email === ADMIN_BOOTSTRAP_EMAIL) {
    return { uid: account.uid, email: account.email };
  }

  const profile = await fetchUserFirestoreAccess(account.uid, idToken);
  if (profile?.role === 'admin') {
    return { uid: account.uid, email: account.email };
  }

  return null;
}

async function verifyPaidMemberToken(idToken: string): Promise<boolean> {
  const account = await verifyFirebaseIdToken(idToken);
  if (!account || !account.emailVerified) {
    return false;
  }
  if (account.email === ADMIN_BOOTSTRAP_EMAIL) {
    return true;
  }
  const profile = await fetchUserFirestoreAccess(account.uid, idToken);
  return profile?.role === 'admin' || profile?.membershipTier === 'premium';
}

async function verifyAdminFromRequest(req: Request): Promise<VerifiedAdmin | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  return verifyAdminToken(idToken);
}

function resolveVideoExtension(rawName: string, contentType: string): string | null {
  const extFromName = path.extname(rawName).toLowerCase();
  if (extFromName && MIME_BY_EXT[extFromName]) {
    return extFromName;
  }
  const cleanMime = contentType.split(';')[0].trim().toLowerCase();
  return ALLOWED_EXT_BY_MIME[cleanMime] ?? null;
}

function resolveConfinedVideoPath(filename: string): string | null {
  if (!SAFE_FILENAME_RE.test(filename)) {
    return null;
  }
  const resolved = path.resolve(VIDEOS_DIR, filename);
  if (!resolved.startsWith(VIDEOS_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // List uploaded videos (admin only)
  app.get('/api/videos/library', async (req: Request, res: Response) => {
    try {
      const admin = await verifyAdminFromRequest(req);
      if (!admin) {
        res.status(403).json({ error: 'Admin verification required.' });
        return;
      }

      const entries = await fs.promises.readdir(VIDEOS_DIR);
      const files = await Promise.all(
        entries
          .filter((name) => SAFE_FILENAME_RE.test(name))
          .map(async (name) => {
            const fullPath = resolveConfinedVideoPath(name);
            if (!fullPath) return null;
            const stat = await fs.promises.stat(fullPath);
            return {
              filename: name,
              videoUrl: `/api/videos/${name}`,
              sizeBytes: stat.size,
              uploadedAt: stat.mtime.toISOString(),
            };
          })
      );

      const validFiles = files
        .filter((f): f is NonNullable<typeof f> => f !== null)
        .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));

      res.json({ videos: validFiles });
    } catch (error) {
      console.error('Failed to list videos:', error);
      res.status(500).json({ error: 'Unable to load uploaded videos.' });
    }
  });

  // Upload self-made video file (admin only)
  app.post('/api/videos/upload', async (req: Request, res: Response) => {
    let admin: VerifiedAdmin | null = null;
    try {
      admin = await verifyAdminFromRequest(req);
    } catch (err) {
      console.error('Auth verification failed during video upload:', err);
      res.status(500).json({ error: 'Unable to verify admin credentials.' });
      return;
    }

    if (!admin) {
      res.status(403).json({ error: 'Only verified ZoumForex admins can upload course videos.' });
      return;
    }

    const rawHeaderName = String(req.headers['x-file-name'] || 'lesson.mp4');
    let decodedName = 'lesson.mp4';
    try {
      decodedName = decodeURIComponent(rawHeaderName);
    } catch {
      decodedName = rawHeaderName;
    }

    const contentType = String(req.headers['content-type'] || 'video/mp4');
    const ext = resolveVideoExtension(decodedName, contentType);
    if (!ext) {
      res.status(400).json({
        error: 'Unsupported video format. Please upload .mp4, .mov, .webm, .m4v, or .ogg.',
      });
      return;
    }

    const declaredLength = Number(req.headers['content-length'] || 0);
    if (declaredLength > MAX_VIDEO_BYTES) {
      res.status(413).json({ error: 'Video file exceeds the 300 MB upload limit.' });
      return;
    }

    const finalFilename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    const finalPath = resolveConfinedVideoPath(finalFilename);
    if (!finalPath) {
      res.status(500).json({ error: 'Failed to prepare video destination.' });
      return;
    }

    const tempPath = `${finalPath}.part`;
    const writeStream = fs.createWriteStream(tempPath);
    let receivedBytes = 0;
    let settled = false;

    const cleanupTemp = () => {
      if (fs.existsSync(tempPath)) {
        fs.unlink(tempPath, () => undefined);
      }
    };

    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      receivedBytes += chunk.length;
      if (receivedBytes > MAX_VIDEO_BYTES) {
        settled = true;
        req.destroy();
        writeStream.destroy();
        cleanupTemp();
        if (!res.headersSent) {
          res.status(413).json({ error: 'Video file exceeds the 300 MB upload limit.' });
        }
      }
    });

    req.on('aborted', () => {
      if (settled) return;
      settled = true;
      writeStream.destroy();
      cleanupTemp();
    });

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      console.error('Upload request stream error:', err);
      writeStream.destroy();
      cleanupTemp();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Video upload interrupted.' });
      }
    });

    writeStream.on('error', (err) => {
      if (settled) return;
      settled = true;
      console.error('Video write error:', err);
      cleanupTemp();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Could not save uploaded video.' });
      }
    });

    writeStream.on('finish', async () => {
      if (settled) return;
      if (receivedBytes < 64) {
        settled = true;
        cleanupTemp();
        res.status(400).json({ error: 'Uploaded video file was empty.' });
        return;
      }
      try {
        await fs.promises.rename(tempPath, finalPath);
        settled = true;
        res.status(201).json({
          filename: finalFilename,
          videoUrl: `/api/videos/${finalFilename}`,
          sizeBytes: receivedBytes,
        });
      } catch (err) {
        settled = true;
        console.error('Failed to finalize video file:', err);
        cleanupTemp();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Could not finalize uploaded video.' });
        }
      }
    });

    req.pipe(writeStream);
  });

  // Stream uploaded video with HTTP Range (206 Partial Content) support
  app.get('/api/videos/:filename', async (req: Request, res: Response) => {
    const filename = String(req.params.filename || '');
    const filePath = resolveConfinedVideoPath(filename);
    if (!filePath) {
      res.status(400).json({ error: 'Invalid video filename.' });
      return;
    }

    try {
      const stat = await fs.promises.stat(filePath);
      const fileSize = stat.size;
      const ext = path.extname(filename).toLowerCase();
      const contentType = MIME_BY_EXT[ext] || 'video/mp4';
      const rangeHeader = req.headers.range;

      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');

      if (rangeHeader) {
        const match = /^bytes=(\d+)-(\d*)$/.exec(rangeHeader);
        if (!match) {
          res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
          return;
        }
        const start = Number(match[1]);
        const requestedEnd = match[2] ? Number(match[2]) : fileSize - 1;
        const end = Math.min(requestedEnd, fileSize - 1);

        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
          res.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
          return;
        }

        const chunkSize = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
        res.setHeader('Content-Length', String(chunkSize));

        const stream = fs.createReadStream(filePath, { start, end });
        stream.on('error', (err) => {
          console.error('Range video stream error:', err);
          if (!res.headersSent) res.status(500).end();
        });
        stream.pipe(res);
      } else {
        res.status(200);
        res.setHeader('Content-Length', String(fileSize));
        const stream = fs.createReadStream(filePath);
        stream.on('error', (err) => {
          console.error('Video stream error:', err);
          if (!res.headersSent) res.status(500).end();
        });
        stream.pipe(res);
      }
    } catch {
      res.status(404).json({ error: 'Video file not found.' });
    }
  });

  // Delete an uploaded video file (admin only)
  app.delete('/api/videos/:filename', async (req: Request, res: Response) => {
    try {
      const admin = await verifyAdminFromRequest(req);
      if (!admin) {
        res.status(403).json({ error: 'Admin verification required.' });
        return;
      }
      const filename = String(req.params.filename || '');
      const filePath = resolveConfinedVideoPath(filename);
      if (!filePath) {
        res.status(400).json({ error: 'Invalid video filename.' });
        return;
      }
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
      res.json({ deleted: true });
    } catch (error) {
      console.error('Failed to delete video file:', error);
      res.status(500).json({ error: 'Unable to delete video file.' });
    }
  });

  // Error fallback for /api/*
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error.' });
    }
  });

  // Mount Vite dev middleware in dev, or serve dist/ in production
  const useProdStatic =
    process.env.NODE_ENV === 'production' && fs.existsSync(path.join(DIST_DIR, 'index.html'));

  if (useProdStatic) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const httpServer = http.createServer(app);

  // WebRTC Signaling WebSocket Hub (/ws/live)
  interface ViewerEntry {
    id: string;
    ws: WebSocket;
    isPaid: boolean;
  }

  let hostSocket: WebSocket | null = null;
  let hostBroadcasting = false;
  let hostAccessLevel: 'free' | 'premium' = 'free';
  let hostHasVideo = false;
  let hostHasAudio = false;
  const viewers = new Map<string, ViewerEntry>();
  const socketToViewerId = new Map<WebSocket, string>();

  const sendJson = (ws: WebSocket | null, payload: Record<string, unknown>) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  const isViewerEligible = (entry: ViewerEntry) =>
    hostAccessLevel === 'free' || entry.isPaid;

  const eligibleViewerCount = () => {
    let count = 0;
    viewers.forEach((v) => {
      if (isViewerEligible(v)) count += 1;
    });
    return count;
  };

  const broadcastViewerCount = () => {
    const viewerCount = eligibleViewerCount();
    sendJson(hostSocket, { type: 'host:viewer-count', viewerCount });
    viewers.forEach((v) => {
      if (isViewerEligible(v)) {
        sendJson(v.ws, { type: 'live:viewer-count', viewerCount });
      }
    });
  };

  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });

  httpServer.on('upgrade', (req, socket, head) => {
    const reqPath = (req.url || '').split('?')[0];
    if (reqPath === '/ws/live') {
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req);
      });
    }
  });

  const pingInterval = setInterval(() => {
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    });
  }, 25000);

  wss.on('close', () => clearInterval(pingInterval));

  wss.on('connection', (ws) => {
    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const msgType = typeof msg.type === 'string' ? msg.type : '';

      if (msgType === 'host:start') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const admin = await verifyAdminToken(token).catch(() => null);
        if (!admin) {
          sendJson(ws, {
            type: 'error',
            message: 'Admin sign-in verification is required to broadcast live.',
          });
          return;
        }

        if (hostSocket && hostSocket !== ws) {
          sendJson(hostSocket, {
            type: 'host:replaced',
            message: 'Broadcast moved to another admin session.',
          });
          hostSocket.close();
        }

        hostSocket = ws;
        hostBroadcasting = true;
        hostAccessLevel = msg.accessLevel === 'premium' ? 'premium' : 'free';
        hostHasVideo = Boolean(msg.hasVideo);
        hostHasAudio = Boolean(msg.hasAudio);

        sendJson(ws, {
          type: 'host:ready',
          viewerCount: eligibleViewerCount(),
        });

        viewers.forEach((entry) => {
          if (isViewerEligible(entry)) {
            sendJson(entry.ws, {
              type: 'live:broadcast-started',
              hasVideo: hostHasVideo,
              hasAudio: hostHasAudio,
              viewerCount: eligibleViewerCount(),
            });
            sendJson(hostSocket, { type: 'viewer:joined', viewerId: entry.id });
          } else {
            sendJson(entry.ws, {
              type: 'viewer:denied',
              message: 'This live broadcast is for Premium members only.',
            });
          }
        });
        broadcastViewerCount();
        return;
      }

      if (msgType === 'host:media-state' && ws === hostSocket) {
        if (msg.accessLevel === 'free' || msg.accessLevel === 'premium') {
          hostAccessLevel = msg.accessLevel;
        }
        hostHasVideo = Boolean(msg.hasVideo);
        hostHasAudio = Boolean(msg.hasAudio);
        viewers.forEach((entry, viewerId) => {
          if (isViewerEligible(entry)) {
            sendJson(entry.ws, {
              type: 'live:media-state',
              hasVideo: hostHasVideo,
              hasAudio: hostHasAudio,
            });
          } else {
            sendJson(entry.ws, {
              type: 'viewer:denied',
              message: 'This live session is restricted to Premium paid members.',
            });
            viewers.delete(viewerId);
            socketToViewerId.delete(entry.ws);
            sendJson(hostSocket, { type: 'viewer:left', viewerId });
          }
        });
        broadcastViewerCount();
        return;
      }

      if (msgType === 'host:stop' && ws === hostSocket) {
        hostBroadcasting = false;
        hostHasVideo = false;
        hostHasAudio = false;
        viewers.forEach((entry) => {
          sendJson(entry.ws, { type: 'live:broadcast-stopped' });
        });
        return;
      }

      if (msgType === 'viewer:join') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const isPaid = token ? await verifyPaidMemberToken(token).catch(() => false) : false;

        // Clean up prior registration on same socket if re-joining
        const existingId = socketToViewerId.get(ws);
        if (existingId) {
          viewers.delete(existingId);
          socketToViewerId.delete(ws);
          if (hostSocket && hostBroadcasting) {
            sendJson(hostSocket, { type: 'viewer:left', viewerId: existingId });
          }
        }

        const viewerId = crypto.randomUUID();
        const entry: ViewerEntry = { id: viewerId, ws, isPaid };

        if (hostBroadcasting && !isViewerEligible(entry)) {
          sendJson(ws, {
            type: 'viewer:denied',
            message: 'This live session is restricted to Premium paid members.',
          });
          return;
        }

        viewers.set(viewerId, entry);
        socketToViewerId.set(ws, viewerId);

        sendJson(ws, {
          type: 'viewer:registered',
          viewerId,
          hostBroadcasting,
          hasVideo: hostHasVideo,
          hasAudio: hostHasAudio,
          viewerCount: eligibleViewerCount(),
        });

        if (hostBroadcasting && hostSocket && hostSocket.readyState === WebSocket.OPEN) {
          sendJson(hostSocket, { type: 'viewer:joined', viewerId });
        }
        broadcastViewerCount();
        return;
      }

      if (msgType === 'rtc:offer' && ws === hostSocket) {
        const viewerId = typeof msg.viewerId === 'string' ? msg.viewerId : '';
        const target = viewers.get(viewerId);
        if (target && isViewerEligible(target)) {
          sendJson(target.ws, { type: 'rtc:offer', sdp: msg.sdp });
        }
        return;
      }

      if (msgType === 'rtc:answer') {
        const viewerId = socketToViewerId.get(ws);
        if (viewerId && hostSocket && hostBroadcasting) {
          sendJson(hostSocket, { type: 'rtc:answer', viewerId, sdp: msg.sdp });
        }
        return;
      }

      if (msgType === 'rtc:ice') {
        if (ws === hostSocket) {
          const viewerId = typeof msg.viewerId === 'string' ? msg.viewerId : '';
          const target = viewers.get(viewerId);
          if (target) {
            sendJson(target.ws, { type: 'rtc:ice', candidate: msg.candidate });
          }
        } else {
          const viewerId = socketToViewerId.get(ws);
          if (viewerId && hostSocket) {
            sendJson(hostSocket, {
              type: 'rtc:ice',
              viewerId,
              candidate: msg.candidate,
            });
          }
        }
      }
    });

    ws.on('close', () => {
      if (ws === hostSocket) {
        hostSocket = null;
        hostBroadcasting = false;
        hostHasVideo = false;
        hostHasAudio = false;
        viewers.forEach((entry) => {
          sendJson(entry.ws, { type: 'live:broadcast-stopped' });
        });
        return;
      }

      const viewerId = socketToViewerId.get(ws);
      if (viewerId) {
        socketToViewerId.delete(ws);
        viewers.delete(viewerId);
        if (hostSocket && hostSocket.readyState === WebSocket.OPEN) {
          sendJson(hostSocket, { type: 'viewer:left', viewerId });
        }
        broadcastViewerCount();
      }
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ZoumForex server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
