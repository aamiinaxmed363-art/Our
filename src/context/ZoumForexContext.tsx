import {
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import {
  ChatMessageItem,
  CoachingRequestItem,
  CourseItem,
  CourseLessonItem,
  LiveRecordingItem,
  LiveSessionDoc,
  LiveStatusDoc,
  MembershipTier,
  SupportTicketItem,
  UserProfile,
} from '../types/zoumforex';
import { PLACEHOLDER_COURSES } from '../data/placeholders';

interface LiveNotificationToast {
  id: string;
  title: string;
  accessLevel: MembershipTier;
}

interface ZoumForexContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isPaidMember: boolean;
  courses: CourseItem[];
  usingPlaceholderCourses: boolean;
  liveStatus: LiveStatusDoc;
  liveSession: LiveSessionDoc | null;
  liveToast: LiveNotificationToast | null;
  dismissLiveToast: () => void;
  communityMessages: ChatMessageItem[];
  liveMessages: ChatMessageItem[];
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  logout: () => Promise<void>;
  fetchCourseLessons: (courseId: string) => Promise<CourseLessonItem[]>;
  sendChatMessage: (
    text: string,
    channel: 'community' | 'live',
    imageUrl?: string
  ) => Promise<void>;
  deleteChatMessage: (messageId: string) => Promise<void>;
  submitCoachingRequest: (payload: {
    fullName: string;
    email: string;
    topic: string;
    preferredSchedule: string;
  }) => Promise<void>;
  submitSupportTicket: (payload: {
    fullName: string;
    email: string;
    subject: string;
    message: string;
  }) => Promise<void>;
  adminSetLiveState: (payload: {
    isLive: boolean;
    title: string;
    accessLevel: MembershipTier;
    streamUrl: string;
  }) => Promise<void>;
  adminAddCourse: (payload: {
    title: string;
    description: string;
    tier: MembershipTier;
    priceUsd: number;
    level: string;
    durationLabel: string;
  }) => Promise<string>;
  adminDeleteCourse: (courseId: string) => Promise<void>;
  adminAddLesson: (payload: {
    courseId: string;
    title: string;
    videoUrl: string;
    duration: string;
    order: number;
    isFreePreview: boolean;
  }) => Promise<void>;
  adminDeleteLesson: (courseId: string, lessonId: string) => Promise<void>;
  adminSeedPlaceholderCourses: () => Promise<CourseItem[]>;
  adminFetchMembers: () => Promise<UserProfile[]>;
  adminUpdateMemberTier: (uid: string, tier: MembershipTier) => Promise<void>;
  adminFetchCoachingRequests: () => Promise<CoachingRequestItem[]>;
  adminFetchSupportTickets: () => Promise<SupportTicketItem[]>;
  liveRecordings: LiveRecordingItem[];
  adminSaveLiveRecording: (payload: {
    title: string;
    videoUrl: string;
    accessLevel: MembershipTier;
    duration: string;
    hostName?: string;
  }) => Promise<string>;
  adminDeleteLiveRecording: (recordingId: string) => Promise<void>;
}

const DEFAULT_LIVE_STATUS: LiveStatusDoc = {
  isLive: false,
  title: 'ZoumForex Market Stream',
  accessLevel: 'free',
  hostName: 'ZoumForex Desk',
};

const ZoumForexContext = createContext<ZoumForexContextValue | null>(null);

export function ZoumForexProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [rawCourses, setRawCourses] = useState<CourseItem[]>([]);
  const [liveStatus, setLiveStatus] = useState<LiveStatusDoc>(DEFAULT_LIVE_STATUS);
  const [liveSession, setLiveSession] = useState<LiveSessionDoc | null>(null);
  const [liveToast, setLiveToast] = useState<LiveNotificationToast | null>(null);
  const [communityMessages, setCommunityMessages] = useState<ChatMessageItem[]>([]);
  const [liveMessages, setLiveMessages] = useState<ChatMessageItem[]>([]);
  const [liveRecordings, setLiveRecordings] = useState<LiveRecordingItem[]>([]);

  const prevIsLiveRef = useRef<boolean | null>(null);

  const isAdmin = Boolean(
    user?.emailVerified &&
      (user.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase() ||
        profile?.role === 'admin')
  );
  const isPaidMember = Boolean(isAdmin || profile?.membershipTier === 'premium');

  // 1. Auth listener & user profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser || !firebaseUser.emailVerified) {
        setProfile(null);
        return;
      }

      const userRef = doc(db, 'users', firebaseUser.uid);
      const adminMatch =
        firebaseUser.email?.toLowerCase() === ADMIN_BOOTSTRAP_EMAIL.toLowerCase();
      try {
        const snap = await getDoc(userRef);
        if (!snap.exists()) {
          await setDoc(userRef, {
            uid: firebaseUser.uid,
            displayName:
              firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Member',
            email: firebaseUser.email || '',
            membershipTier: adminMatch ? 'premium' : 'free',
            role: adminMatch ? 'admin' : 'member',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else if (
          adminMatch &&
          (snap.data().role !== 'admin' || snap.data().membershipTier !== 'premium')
        ) {
          await updateDoc(userRef, {
            role: 'admin',
            membershipTier: 'premium',
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
      }
    });

    return unsub;
  }, []);

  // 2. Live listener on authenticated user's profile
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setProfile(null);
      return;
    }

    const userPath = `users/${user.uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, userPath)
    );

    return unsub;
  }, [authReady, user?.uid, user?.emailVerified]);

  // 3. Public Course Catalog listener
  useEffect(() => {
    const coursesQuery = query(
      collection(db, 'courses'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      coursesQuery,
      (snap) => {
        const list: CourseItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CourseItem, 'id'>),
        }));
        setRawCourses(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'courses')
    );

    return unsub;
  }, []);

  // 4. Public Live Status listener + instant live notification trigger
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'liveStatus', 'current'),
      (snap) => {
        const nextStatus: LiveStatusDoc = snap.exists()
          ? (snap.data() as LiveStatusDoc)
          : DEFAULT_LIVE_STATUS;

        if (prevIsLiveRef.current === false && nextStatus.isLive) {
          setLiveToast({
            id: String(Date.now()),
            title: nextStatus.title,
            accessLevel: nextStatus.accessLevel,
          });
          if (typeof window !== 'undefined' && 'Notification' in window) {
            if (Notification.permission === 'granted') {
              new Notification('ZoumForex is LIVE NOW', {
                body: nextStatus.title,
              });
            }
          }
        }
        prevIsLiveRef.current = nextStatus.isLive;
        setLiveStatus(nextStatus);
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'liveStatus/current')
    );

    return unsub;
  }, []);

  // 5. Protected Live Session details (streamUrl) gated by accessLevel
  useEffect(() => {
    if (!liveStatus.isLive) {
      setLiveSession(null);
      return;
    }

    const canAccessStream =
      liveStatus.accessLevel === 'free' || isPaidMember || isAdmin;

    if (!canAccessStream) {
      setLiveSession(null);
      return;
    }

    const unsub = onSnapshot(
      doc(db, 'liveSession', 'current'),
      (snap) => {
        if (snap.exists()) {
          setLiveSession(snap.data() as LiveSessionDoc);
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'liveSession/current')
    );

    return unsub;
  }, [liveStatus.isLive, liveStatus.accessLevel, isPaidMember, isAdmin]);

  // 6. Real-time Community Chat listener (auth-gated)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      setCommunityMessages([]);
      return;
    }

    const chatQuery = query(
      collection(db, 'chatMessages'),
      where('channel', '==', 'community'),
      limit(150)
    );
    const unsub = onSnapshot(
      chatQuery,
      (snap) => {
        const msgs = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessageItem, 'id'>),
          }))
          .sort((a, b) => {
            const aTime = a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
            const bTime = b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
            return aTime - bTime;
          });
        setCommunityMessages(msgs);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'chatMessages')
    );

    return unsub;
  }, [authReady, user?.uid, user?.emailVerified]);

  // 7. Real-time Live Stream Chat listener (auth + stream access gated)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !liveStatus.isLive) {
      setLiveMessages([]);
      return;
    }
    const canReadLive =
      liveStatus.accessLevel === 'free' || isPaidMember || isAdmin;
    if (!canReadLive) {
      setLiveMessages([]);
      return;
    }

    const liveChatQuery = query(
      collection(db, 'chatMessages'),
      where('channel', '==', 'live'),
      limit(150)
    );
    const unsub = onSnapshot(
      liveChatQuery,
      (snap) => {
        const msgs = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ChatMessageItem, 'id'>),
          }))
          .sort((a, b) => {
            const aTime = a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
            const bTime = b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
            return aTime - bTime;
          });
        setLiveMessages(msgs);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'chatMessages')
    );

    return unsub;
  }, [authReady, user?.uid, user?.emailVerified, liveStatus.isLive, liveStatus.accessLevel, isPaidMember, isAdmin]);

  // 8. Public Live Recordings / Replays listener
  useEffect(() => {
    const recordingsQuery = query(
      collection(db, 'liveRecordings'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const unsub = onSnapshot(
      recordingsQuery,
      (snap) => {
        const list: LiveRecordingItem[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveRecordingItem, 'id'>),
        }));
        setLiveRecordings(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'liveRecordings')
    );

    return unsub;
  }, []);

  const usingPlaceholderCourses = rawCourses.length === 0;
  const courses = useMemo(
    () => (rawCourses.length > 0 ? rawCourses : PLACEHOLDER_COURSES),
    [rawCourses]
  );

  // Auth methods
  const signInWithGoogle = async () => {
    await signInWithPopup(auth, googleProvider);
  };

  const signInWithEmail = async (email: string, pass: string) => {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    if (!cred.user.emailVerified) {
      await sendEmailVerification(cred.user);
      throw new Error(
        'Please verify your email address first. A verification link was sent to your inbox.'
      );
    }
  };

  const signUpWithEmail = async (name: string, email: string, pass: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    await updateProfile(cred.user, { displayName: name });
    await sendEmailVerification(cred.user);
    throw new Error(
      'Account created! Please check your email and click the verification link before signing in.'
    );
  };

  const logout = async () => {
    await signOut(auth);
  };

  // Lessons
  const fetchCourseLessons = async (courseId: string): Promise<CourseLessonItem[]> => {
    const path = `courses/${courseId}/lessons`;
    try {
      const q = query(collection(db, path), orderBy('order', 'asc'), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CourseLessonItem, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  };

  // Chat
  const sendChatMessage = async (
    text: string,
    channel: 'community' | 'live',
    imageUrl?: string
  ) => {
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in with a verified account to post messages.');
    }
    const cleanText = text.trim().slice(0, 600);
    const cleanImageUrl = imageUrl ? imageUrl.trim().slice(0, 500) : '';
    if (!cleanText && !cleanImageUrl) return;

    const tierLabel: 'free' | 'premium' | 'admin' = isAdmin
      ? 'admin'
      : isPaidMember
      ? 'premium'
      : 'free';

    try {
      await addDoc(collection(db, 'chatMessages'), {
        authorId: user.uid,
        authorName:
          (profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Member').slice(
            0,
            80
          ),
        authorTier: tierLabel,
        text: cleanText,
        channel,
        ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'chatMessages');
    }
  };

  const deleteChatMessage = async (messageId: string) => {
    try {
      await deleteDoc(doc(db, 'chatMessages', messageId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `chatMessages/${messageId}`);
    }
  };

  // Coaching & Support
  const submitCoachingRequest = async (payload: {
    fullName: string;
    email: string;
    topic: string;
    preferredSchedule: string;
  }) => {
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in to submit a 1-on-1 coaching request.');
    }
    try {
      await addDoc(collection(db, 'coachingRequests'), {
        userId: user.uid,
        fullName: payload.fullName.trim().slice(0, 80),
        email: payload.email.trim().slice(0, 160),
        topic: payload.topic.trim().slice(0, 200),
        preferredSchedule: payload.preferredSchedule.trim().slice(0, 120),
        status: 'pending',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'coachingRequests');
    }
  };

  const submitSupportTicket = async (payload: {
    fullName: string;
    email: string;
    subject: string;
    message: string;
  }) => {
    if (!user || !user.emailVerified) {
      throw new Error('Please sign in to submit a support ticket.');
    }
    try {
      await addDoc(collection(db, 'supportTickets'), {
        userId: user.uid,
        fullName: payload.fullName.trim().slice(0, 80),
        email: payload.email.trim().slice(0, 160),
        subject: payload.subject.trim().slice(0, 140),
        message: payload.message.trim().slice(0, 1000),
        status: 'open',
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'supportTickets');
    }
  };

  // Admin Operations
  const adminSetLiveState = async (payload: {
    isLive: boolean;
    title: string;
    accessLevel: MembershipTier;
    streamUrl: string;
  }) => {
    if (!user || !isAdmin) throw new Error('Admin access required.');
    const trimmedTitle = payload.title.trim().slice(0, 140);
    const cleanTitle =
      trimmedTitle.length >= 2 ? trimmedTitle : 'ZoumForex Live Market Session';
    const rawHost = (profile?.displayName || 'ZoumForex Admin').trim().slice(0, 80);
    const hostName = rawHost.length >= 2 ? rawHost : 'ZoumForex Admin';

    try {
      await setDoc(doc(db, 'liveSession', 'current'), {
        isLive: payload.isLive,
        title: cleanTitle,
        accessLevel: payload.accessLevel,
        streamUrl: payload.streamUrl.trim().slice(0, 500),
        hostName,
        startedBy: user.uid,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'liveStatus', 'current'), {
        isLive: payload.isLive,
        title: cleanTitle,
        accessLevel: payload.accessLevel,
        hostName,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'liveStatus/current');
    }
  };

  const adminAddCourse = async (payload: {
    title: string;
    description: string;
    tier: MembershipTier;
    priceUsd: number;
    level: string;
    durationLabel: string;
  }): Promise<string> => {
    if (!user || !isAdmin) throw new Error('Admin access required.');
    const title = payload.title.trim().slice(0, 120);
    const description = payload.description.trim().slice(0, 800);
    const level = payload.level.trim().slice(0, 60) || 'All Levels';
    const durationLabel = payload.durationLabel.trim().slice(0, 60) || 'Self-Paced';

    if (title.length < 2) {
      throw new Error('Course title must be at least 2 characters.');
    }
    if (description.length < 5) {
      throw new Error('Course description must be at least 5 characters.');
    }
    if (level.length < 2 || durationLabel.length < 2) {
      throw new Error('Level and duration must be at least 2 characters.');
    }

    try {
      const ref = await addDoc(collection(db, 'courses'), {
        title,
        description,
        tier: payload.tier,
        priceUsd: payload.tier === 'free' ? 0 : Math.max(0, Number(payload.priceUsd) || 0),
        level,
        durationLabel,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return ref.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'courses');
    }
  };

  const adminDeleteCourse = async (courseId: string) => {
    if (!isAdmin) throw new Error('Admin access required.');
    try {
      await deleteDoc(doc(db, 'courses', courseId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `courses/${courseId}`);
    }
  };

  const adminAddLesson = async (payload: {
    courseId: string;
    title: string;
    videoUrl: string;
    duration: string;
    order: number;
    isFreePreview: boolean;
  }) => {
    if (!isAdmin) throw new Error('Admin access required.');
    const title = payload.title.trim().slice(0, 140);
    const videoUrl = payload.videoUrl.trim().slice(0, 500);
    const duration = payload.duration.trim().slice(0, 40) || '10:00';

    if (title.length < 2) {
      throw new Error('Lesson title must be at least 2 characters.');
    }
    if (videoUrl.length < 5) {
      throw new Error('Please paste a valid video URL (at least 5 characters).');
    }
    if (duration.length < 2) {
      throw new Error('Duration must be at least 2 characters (e.g. 12:30).');
    }

    const path = `courses/${payload.courseId}/lessons`;
    try {
      await addDoc(collection(db, path), {
        courseId: payload.courseId,
        title,
        videoUrl,
        duration,
        order: Math.min(500, Math.max(1, Number(payload.order) || 1)),
        isFreePreview: Boolean(payload.isFreePreview),
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  };

  const adminDeleteLesson = async (courseId: string, lessonId: string) => {
    if (!isAdmin) throw new Error('Admin access required.');
    const path = `courses/${courseId}/lessons/${lessonId}`;
    try {
      await deleteDoc(doc(db, path));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  const adminSeedPlaceholderCourses = async (): Promise<CourseItem[]> => {
    if (!user || !isAdmin) throw new Error('Admin access required.');
    const created: CourseItem[] = [];
    for (const item of PLACEHOLDER_COURSES) {
      const title = item.title
        .replace(' (Sample Course)', '')
        .replace(' (Sample Premium)', '');
      const durationLabel = item.durationLabel.replace(' · Placeholder', '');
      const id = await adminAddCourse({
        title,
        description: item.description,
        tier: item.tier,
        priceUsd: item.priceUsd,
        level: item.level,
        durationLabel,
      });
      created.push({
        id,
        title,
        description: item.description,
        tier: item.tier,
        priceUsd: item.priceUsd,
        level: item.level,
        durationLabel,
        createdBy: user.uid,
      });
    }
    return created;
  };

  const adminFetchMembers = async (): Promise<UserProfile[]> => {
    if (!isAdmin) throw new Error('Admin access required.');
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(100)));
      return snap.docs.map((d) => d.data() as UserProfile);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  };

  const adminUpdateMemberTier = async (uid: string, tier: MembershipTier) => {
    if (!isAdmin) throw new Error('Admin access required.');
    try {
      await updateDoc(doc(db, 'users', uid), {
        membershipTier: tier,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const adminFetchCoachingRequests = async (): Promise<CoachingRequestItem[]> => {
    if (!isAdmin) throw new Error('Admin access required.');
    try {
      const snap = await getDocs(
        query(collection(db, 'coachingRequests'), orderBy('createdAt', 'desc'), limit(50))
      );
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CoachingRequestItem, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'coachingRequests');
    }
  };

  const adminFetchSupportTickets = async (): Promise<SupportTicketItem[]> => {
    if (!isAdmin) throw new Error('Admin access required.');
    try {
      const snap = await getDocs(
        query(collection(db, 'supportTickets'), orderBy('createdAt', 'desc'), limit(50))
      );
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<SupportTicketItem, 'id'>),
      }));
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'supportTickets');
    }
  };

  const adminSaveLiveRecording = async (payload: {
    title: string;
    videoUrl: string;
    accessLevel: MembershipTier;
    duration: string;
    hostName?: string;
  }): Promise<string> => {
    if (!user || !isAdmin) throw new Error('Admin access required.');
    const title = payload.title.trim().slice(0, 140) || 'Recorded Live Market Session';
    const videoUrl = payload.videoUrl.trim().slice(0, 500);
    const duration = payload.duration.trim().slice(0, 40) || '30:00';
    const rawHost = (payload.hostName || profile?.displayName || 'ZoumForex Desk').trim();
    const hostName = rawHost.length >= 2 ? rawHost.slice(0, 80) : 'ZoumForex Desk';

    if (title.length < 2) throw new Error('Recording title must be at least 2 characters.');
    if (videoUrl.length < 5) throw new Error('Valid video URL required.');

    try {
      const docRef = await addDoc(collection(db, 'liveRecordings'), {
        title,
        videoUrl,
        accessLevel: payload.accessLevel,
        duration,
        hostName,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      return docRef.id;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'liveRecordings');
    }
  };

  const adminDeleteLiveRecording = async (recordingId: string) => {
    if (!isAdmin) throw new Error('Admin access required.');
    try {
      await deleteDoc(doc(db, 'liveRecordings', recordingId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `liveRecordings/${recordingId}`);
    }
  };

  return (
    <ZoumForexContext.Provider
      value={{
        authReady,
        user,
        profile,
        isAdmin,
        isPaidMember,
        courses,
        usingPlaceholderCourses,
        liveStatus,
        liveSession,
        liveToast,
        dismissLiveToast: () => setLiveToast(null),
        communityMessages,
        liveMessages,
        liveRecordings,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        logout,
        fetchCourseLessons,
        sendChatMessage,
        deleteChatMessage,
        submitCoachingRequest,
        submitSupportTicket,
        adminSetLiveState,
        adminAddCourse,
        adminDeleteCourse,
        adminAddLesson,
        adminDeleteLesson,
        adminSeedPlaceholderCourses,
        adminFetchMembers,
        adminUpdateMemberTier,
        adminFetchCoachingRequests,
        adminFetchSupportTickets,
        adminSaveLiveRecording,
        adminDeleteLiveRecording,
      }}
    >
      {children}
    </ZoumForexContext.Provider>
  );
}

export function useZoumForex() {
  const ctx = useContext(ZoumForexContext);
  if (!ctx) {
    throw new Error('useZoumForex must be used inside ZoumForexProvider');
  }
  return ctx;
}
