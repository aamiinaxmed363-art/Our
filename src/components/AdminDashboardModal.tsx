import { FormEvent, useEffect, useState } from 'react';
import {
  Camera,
  Mic,
  Monitor,
  Plus,
  Radio,
  Trash2,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';
import { LiveCaptureSource } from '../hooks/useWebRtcLive';
import { VideoUploadField } from './VideoUploadField';
import { uploadCourseVideoFile } from '../utils/videoUpload';
import {
  CoachingRequestItem,
  MembershipTier,
  SupportTicketItem,
  UserProfile,
} from '../types/zoumforex';

interface AdminDashboardModalProps {
  open: boolean;
  initialTab?: AdminTab;
  onClose: () => void;
  onLaunchLiveStudio?: (mode: LiveCaptureSource) => void;
}

type AdminTab = 'live' | 'courses' | 'members' | 'inbox';

export function AdminDashboardModal({
  open,
  initialTab = 'live',
  onClose,
  onLaunchLiveStudio,
}: AdminDashboardModalProps) {
  const {
    isAdmin,
    courses,
    usingPlaceholderCourses,
    liveStatus,
    liveSession,
    adminSetLiveState,
    adminAddCourse,
    adminDeleteCourse,
    adminAddLesson,
    adminSeedPlaceholderCourses,
    adminFetchMembers,
    adminUpdateMemberTier,
    adminFetchCoachingRequests,
    adminFetchSupportTickets,
  } = useZoumForex();

  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Live form
  const [liveTitle, setLiveTitle] = useState(liveStatus.title);
  const [liveAccess, setLiveAccess] = useState<MembershipTier>(liveStatus.accessLevel);
  const [liveUrl, setLiveUrl] = useState('');

  // Course form
  const [courseTitle, setCourseTitle] = useState('');
  const [courseDesc, setCourseDesc] = useState('');
  const [courseTier, setCourseTier] = useState<MembershipTier>('free');
  const [coursePrice, setCoursePrice] = useState('199');
  const [courseLevel, setCourseLevel] = useState('Beginner');
  const [courseDuration, setCourseDuration] = useState('4 Lessons');

  // Lesson form
  const [lessonCourseId, setLessonCourseId] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonFile, setLessonFile] = useState<File | null>(null);
  const [lessonVideoUrl, setLessonVideoUrl] = useState('');
  const [lessonDuration, setLessonDuration] = useState('15:00');
  const [lessonOrder, setLessonOrder] = useState('1');
  const [lessonPreview, setLessonPreview] = useState(false);
  const [lessonUploadProgress, setLessonUploadProgress] = useState<number | null>(null);
  const [uploadingLesson, setUploadingLesson] = useState(false);

  // Members & Inbox
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [coachingList, setCoachingList] = useState<CoachingRequestItem[]>([]);
  const [ticketList, setTicketList] = useState<SupportTicketItem[]>([]);
  const [loadingTab, setLoadingTab] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setLiveTitle(liveStatus.title);
    setLiveAccess(liveStatus.accessLevel);
    setLiveUrl(liveSession?.streamUrl ?? '');
  }, [open, initialTab, liveStatus.title, liveStatus.accessLevel, liveSession?.streamUrl]);

  useEffect(() => {
    if (!open || !isAdmin) return;
    if (!lessonCourseId && courses.length > 0 && !courses[0].isPlaceholder) {
      setLessonCourseId(courses[0].id);
    }
  }, [open, isAdmin, courses, lessonCourseId]);

  useEffect(() => {
    if (!open || !isAdmin) return;
    if (tab === 'members') {
      setLoadingTab(true);
      void adminFetchMembers()
        .then(setMembers)
        .catch((err) =>
          notify(err instanceof Error ? err.message : 'Unable to load members.')
        )
        .finally(() => setLoadingTab(false));
    } else if (tab === 'inbox') {
      setLoadingTab(true);
      void Promise.all([adminFetchCoachingRequests(), adminFetchSupportTickets()])
        .then(([c, t]) => {
          setCoachingList(c);
          setTicketList(t);
        })
        .catch((err) =>
          notify(err instanceof Error ? err.message : 'Unable to load coaching & support inbox.')
        )
        .finally(() => setLoadingTab(false));
    }
  }, [open, isAdmin, tab]);

  if (!open || !isAdmin) return null;

  const notify = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 5000);
  };

  const handleAddCourse = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const newId = await adminAddCourse({
        title: courseTitle,
        description: courseDesc,
        tier: courseTier,
        priceUsd: courseTier === 'free' ? 0 : Number(coursePrice) || 0,
        level: courseLevel,
        durationLabel: courseDuration,
      });
      setCourseTitle('');
      setCourseDesc('');
      setLessonCourseId(newId);
      notify('Course published! Now add video lessons below.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to publish course.');
    }
  };

  const handleAddLesson = async (e: FormEvent) => {
    e.preventDefault();
    if (!lessonCourseId) {
      notify('Select a published course first.');
      return;
    }
    if (!lessonFile && !lessonVideoUrl.trim()) {
      notify('Choose a video file from your device, record one, or paste a video link.');
      return;
    }

    setUploadingLesson(true);
    try {
      let finalVideoUrl = lessonVideoUrl.trim();
      if (lessonFile) {
        setLessonUploadProgress(0);
        const uploaded = await uploadCourseVideoFile(lessonFile, setLessonUploadProgress);
        finalVideoUrl = uploaded.videoUrl;
      }

      await adminAddLesson({
        courseId: lessonCourseId,
        title: lessonTitle,
        videoUrl: finalVideoUrl,
        duration: lessonDuration,
        order: Number(lessonOrder) || 1,
        isFreePreview: lessonPreview,
      });
      setLessonTitle('');
      setLessonFile(null);
      setLessonVideoUrl('');
      setLessonUploadProgress(null);
      setLessonOrder((prev) => String((Number(prev) || 1) + 1));
      notify('Your video lesson has been uploaded and added to the course!');
    } catch (err) {
      setLessonUploadProgress(null);
      notify(err instanceof Error ? err.message : 'Unable to add video lesson.');
    } finally {
      setUploadingLesson(false);
    }
  };

  const handleToggleMember = async (member: UserProfile) => {
    const nextTier: MembershipTier = member.membershipTier === 'premium' ? 'free' : 'premium';
    try {
      await adminUpdateMemberTier(member.uid, nextTier);
      setMembers((prev) =>
        prev.map((m) => (m.uid === member.uid ? { ...m, membershipTier: nextTier } : m))
      );
      notify(`Updated ${member.displayName} to ${nextTier}.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to update member tier.');
    }
  };

  const realCourses = courses.filter((c) => !c.isPlaceholder);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ZoumForex Admin Dashboard"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] text-[var(--zf-text-primary)]">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--zf-border)] px-6 py-4">
          <div>
            <p className="font-mono text-xs font-bold text-[var(--zf-accent)]">ADMIN DASHBOARD</p>
            <h2 className="font-display text-lg font-bold text-[var(--zf-text-primary)]">
              ZoumForex Control Desk
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close admin dashboard"
            onClick={onClose}
            className="btn-liquid-glass inline-flex h-10 w-10 items-center justify-center"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Admin Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] px-6 py-3">
          {(
            [
              { id: 'live', label: 'Go Live Stream', icon: Radio },
              { id: 'courses', label: 'Courses & Videos', icon: Video },
              { id: 'members', label: 'Manage Members', icon: Users },
              { id: 'inbox', label: 'Coaching & Support', icon: Plus },
            ] as Array<{ id: AdminTab; label: string; icon: typeof Radio }>
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-[38px] items-center gap-2 px-4 py-1.5 text-xs ${
                  tab === item.id
                    ? 'btn-liquid-gold font-bold'
                    : 'btn-liquid-glass font-semibold'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div className="border-b border-[var(--zf-border-strong)] bg-[var(--zf-bg-accent-box)] px-6 py-2.5 text-xs font-semibold text-[var(--zf-accent)]">
            {feedback}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {tab === 'live' && (
            <div className="max-w-2xl space-y-5">
              <p className="text-sm text-[var(--zf-text-secondary)]">
                Current status:{' '}
                <strong className="text-[var(--zf-text-primary)]">
                  {liveStatus.isLive ? 'LIVE NOW' : 'Not live right now'}
                </strong>
              </p>

              {/* Direct Camera / Screen / Mic Live Launch */}
              <div className="rounded-xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-accent-box)] p-4">
                <p className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                  Broadcast Directly with Camera, Chart Screen &amp; Voice
                </p>
                <p className="mt-1 text-xs text-[var(--zf-text-secondary)]">
                  Start live audio and video straight from your browser so members can see and hear
                  you in real time—no YouTube or external link required.
                </p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLaunchLiveStudio?.('camera');
                    }}
                    className="btn-liquid-gold inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-bold"
                  >
                    <Camera className="h-4 w-4" aria-hidden="true" />
                    <span>Go Live: Camera + Mic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLaunchLiveStudio?.('screen');
                    }}
                    className="btn-liquid-glass inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-semibold text-[var(--zf-accent)]"
                  >
                    <Monitor className="h-4 w-4" aria-hidden="true" />
                    <span>Share Chart Screen + Mic</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLaunchLiveStudio?.('audio');
                    }}
                    className="btn-liquid-glass inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-semibold"
                  >
                    <Mic className="h-4 w-4 text-[var(--zf-accent)]" aria-hidden="true" />
                    <span>Voice Only (Mic)</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs text-[var(--zf-text-secondary)]">
                  Live Stream Title
                </label>
                <input
                  type="text"
                  value={liveTitle}
                  onChange={(e) => setLiveTitle(e.target.value)}
                  className="mt-1 h-11 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs text-[var(--zf-text-secondary)]">
                  Stream Access
                </label>
                <select
                  value={liveAccess}
                  onChange={(e) => setLiveAccess(e.target.value as MembershipTier)}
                  className="mt-1 h-11 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                >
                  <option value="free">Free (Everyone)</option>
                  <option value="premium">Premium Paid Members Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-[var(--zf-text-secondary)]">
                  Optional External Embed URL (YouTube Live / Twitch / Vimeo)
                </label>
                <input
                  type="text"
                  value={liveUrl}
                  onChange={(e) => setLiveUrl(e.target.value)}
                  placeholder="Leave blank to use Camera/Screen/Mic above"
                  className="mt-1 h-11 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    void adminSetLiveState({
                      isLive: true,
                      title: liveTitle,
                      accessLevel: liveAccess,
                      streamUrl: liveUrl,
                    })
                      .then(() =>
                        notify(
                          liveStatus.isLive
                            ? 'Live stream updated.'
                            : 'Live stream started and members notified.'
                        )
                      )
                      .catch((err) =>
                        notify(err instanceof Error ? err.message : 'Unable to start live stream.')
                      )
                  }
                  className="btn-liquid-gold inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-sm font-bold"
                >
                  <Radio className="h-4 w-4" />
                  <span>{liveStatus.isLive ? 'Update Live Stream' : 'Save & Open Live Room'}</span>
                </button>

                {liveStatus.isLive && (
                  <button
                    type="button"
                    onClick={() =>
                      void adminSetLiveState({
                        isLive: false,
                        title: liveTitle,
                        accessLevel: liveAccess,
                        streamUrl: '',
                      })
                        .then(() => notify('Live stream ended.'))
                        .catch((err) =>
                          notify(err instanceof Error ? err.message : 'Unable to end live stream.')
                        )
                    }
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-rose-300/40 bg-rose-600/90 px-5 py-2.5 text-sm font-bold text-white backdrop-blur-xl shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_8px_22px_rgba(225,29,72,0.28)] transition-all hover:bg-rose-600"
                  >
                    <VideoOff className="h-4 w-4" />
                    <span>End Live</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'courses' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div className="space-y-6">
                <form
                  onSubmit={(e) => void handleAddCourse(e)}
                  className="space-y-3 rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-5"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                      Add New Course
                    </h3>
                    {usingPlaceholderCourses && (
                      <button
                        type="button"
                        onClick={() =>
                          void adminSeedPlaceholderCourses()
                            .then((created) => {
                              if (created[0]) setLessonCourseId(created[0].id);
                              notify('Starter courses saved. You can now upload videos to them.');
                            })
                            .catch((err) =>
                              notify(
                                err instanceof Error
                                  ? err.message
                                  : 'Unable to save starter courses.'
                              )
                            )
                        }
                        className="btn-liquid-glass px-3.5 py-1.5 text-xs font-semibold text-[var(--zf-accent)]"
                      >
                        Load Starter Courses
                      </button>
                    )}
                  </div>

                  <input
                    type="text"
                    required
                    value={courseTitle}
                    onChange={(e) => setCourseTitle(e.target.value)}
                    placeholder="Course Title"
                    className="h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)]"
                  />
                  <textarea
                    rows={3}
                    required
                    value={courseDesc}
                    onChange={(e) => setCourseDesc(e.target.value)}
                    placeholder="Course description..."
                    className="w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] p-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)]"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={courseTier}
                      onChange={(e) => setCourseTier(e.target.value as MembershipTier)}
                      className="h-10 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)]"
                    >
                      <option value="free">Free Course</option>
                      <option value="premium">Premium Course</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      disabled={courseTier === 'free'}
                      value={courseTier === 'free' ? '0' : coursePrice}
                      onChange={(e) => setCoursePrice(e.target.value)}
                      placeholder="Price USD"
                      className="h-10 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 font-mono text-sm text-[var(--zf-text-primary)] disabled:opacity-50"
                    />
                    <input
                      type="text"
                      value={courseLevel}
                      onChange={(e) => setCourseLevel(e.target.value)}
                      placeholder="Level (e.g. Beginner)"
                      className="h-10 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)]"
                    />
                    <input
                      type="text"
                      value={courseDuration}
                      onChange={(e) => setCourseDuration(e.target.value)}
                      placeholder="Duration (e.g. 8 Lessons)"
                      className="h-10 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="btn-liquid-gold inline-flex min-h-[42px] w-full items-center justify-center px-4 py-2 text-xs font-bold"
                  >
                    Publish Course
                  </button>
                </form>

                {/* Add Video Lesson */}
                <form
                  onSubmit={(e) => void handleAddLesson(e)}
                  className="space-y-3 rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-5"
                >
                  <h3 className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                    Upload Your Video Lesson to Course
                  </h3>
                  <select
                    required
                    value={lessonCourseId}
                    onChange={(e) => setLessonCourseId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)]"
                  >
                    <option value="">Select published course...</option>
                    {realCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.tier})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={lessonTitle}
                    onChange={(e) => setLessonTitle(e.target.value)}
                    placeholder="Lesson Title"
                    className="h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)]"
                  />

                  <VideoUploadField
                    selectedFile={lessonFile}
                    onSelectFile={setLessonFile}
                    videoUrl={lessonVideoUrl}
                    onChangeVideoUrl={setLessonVideoUrl}
                    onAutoFillMeta={({ suggestedTitle, duration }) => {
                      if (suggestedTitle && !lessonTitle.trim()) {
                        setLessonTitle(suggestedTitle);
                      }
                      if (duration) {
                        setLessonDuration(duration);
                      }
                    }}
                    uploadProgress={lessonUploadProgress}
                    disabled={uploadingLesson}
                  />

                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={lessonDuration}
                      onChange={(e) => setLessonDuration(e.target.value)}
                      placeholder="Duration (15:00)"
                      className="h-10 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 font-mono text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)]"
                    />
                    <input
                      type="number"
                      min={1}
                      value={lessonOrder}
                      onChange={(e) => setLessonOrder(e.target.value)}
                      placeholder="Order #1"
                      className="h-10 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 font-mono text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)]"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[var(--zf-text-secondary)]">
                    <input
                      type="checkbox"
                      checked={lessonPreview}
                      onChange={(e) => setLessonPreview(e.target.checked)}
                      className="accent-[#3B82F6]"
                    />
                    <span>Allow free preview on premium course</span>
                  </label>
                  <button
                    type="submit"
                    disabled={realCourses.length === 0 || uploadingLesson}
                    className="btn-liquid-gold inline-flex min-h-[42px] w-full items-center justify-center px-4 py-2 text-xs font-bold disabled:opacity-40"
                  >
                    {uploadingLesson
                      ? lessonUploadProgress !== null
                        ? `Uploading Video (${lessonUploadProgress}%)...`
                        : 'Saving Video Lesson...'
                      : 'Upload & Add Video Lesson'}
                  </button>
                </form>
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                  Published Courses ({realCourses.length})
                </h3>
                {realCourses.length === 0 ? (
                  <p className="rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-5 text-xs text-[var(--zf-text-muted)]">
                    No live courses published yet. Add a course on the left or click &ldquo;Load
                    Starter Courses&rdquo;.
                  </p>
                ) : (
                  realCourses.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-start justify-between gap-4 rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-4"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[var(--zf-accent)]">
                          {c.tier.toUpperCase()} · ${c.priceUsd}
                        </p>
                        <p className="mt-1 font-display text-sm font-bold text-[var(--zf-text-primary)]">
                          {c.title}
                        </p>
                        <p className="mt-1 text-xs text-[var(--zf-text-muted)]">{c.level}</p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete ${c.title}`}
                        onClick={() =>
                          void adminDeleteCourse(c.id)
                            .then(() => notify('Course removed.'))
                            .catch((err) =>
                              notify(err instanceof Error ? err.message : 'Unable to delete course.')
                            )
                        }
                        className="btn-liquid-glass inline-flex h-9 w-9 items-center justify-center text-[var(--zf-text-muted)] hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'members' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--zf-text-muted)]">
                Upgrade or downgrade registered members between Free and Paid Premium access.
              </p>
              {loadingTab ? (
                <p className="text-sm text-[var(--zf-text-muted)]">Loading members...</p>
              ) : members.length === 0 ? (
                <p className="text-sm text-[var(--zf-text-muted)]">No members registered yet.</p>
              ) : (
                <div className="divide-y divide-[var(--zf-border)] rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)]">
                  {members.map((m) => (
                    <div
                      key={m.uid}
                      className="flex flex-wrap items-center justify-between gap-4 p-4 text-xs"
                    >
                      <div>
                        <p className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                          {m.displayName}
                        </p>
                        <p className="font-mono text-[var(--zf-text-muted)]">
                          {m.email} · Role: {m.role}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-mono font-semibold text-[var(--zf-accent)]">
                          {m.membershipTier.toUpperCase()}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleMember(m)}
                          className="btn-liquid-glass px-4 py-1.5 font-semibold"
                        >
                          {m.membershipTier === 'premium' ? 'Set Free' : 'Upgrade to Premium'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'inbox' && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                  1-on-1 Coaching Requests ({coachingList.length})
                </h3>
                {loadingTab ? (
                  <p className="text-xs text-[var(--zf-text-muted)]">Loading...</p>
                ) : coachingList.length === 0 ? (
                  <p className="text-xs text-[var(--zf-text-muted)]">No coaching requests yet.</p>
                ) : (
                  coachingList.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-4 text-xs"
                    >
                      <p className="font-bold text-[var(--zf-text-primary)]">{req.fullName}</p>
                      <p className="font-mono text-[var(--zf-text-muted)]">
                        {req.email} · {req.preferredSchedule}
                      </p>
                      <p className="mt-2 text-[var(--zf-text-secondary)]">{req.topic}</p>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-3">
                <h3 className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                  Support Tickets ({ticketList.length})
                </h3>
                {loadingTab ? (
                  <p className="text-xs text-[var(--zf-text-muted)]">Loading...</p>
                ) : ticketList.length === 0 ? (
                  <p className="text-xs text-[var(--zf-text-muted)]">No support tickets yet.</p>
                ) : (
                  ticketList.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-4 text-xs"
                    >
                      <p className="font-bold text-[var(--zf-text-primary)]">{t.subject}</p>
                      <p className="font-mono text-[var(--zf-text-muted)]">
                        {t.fullName} · {t.email}
                      </p>
                      <p className="mt-2 text-[var(--zf-text-secondary)]">{t.message}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
