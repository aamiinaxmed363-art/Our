import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import { Lock, PlayCircle, Plus, Sparkles, Trash2, UploadCloud, X } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';
import { PLACEHOLDER_LESSONS } from '../data/placeholders';
import { CourseItem, CourseLessonItem } from '../types/zoumforex';

import { VideoUploadField } from './VideoUploadField';
import { uploadCourseVideoFile } from '../utils/videoUpload';

interface CoursesSectionProps {
  onOpenAuth: () => void;
  onOpenUpgrade: (course: CourseItem) => void;
  onOpenAdminCourses: () => void;
}

interface EmbedInfo {
  kind: 'video' | 'iframe';
  src: string;
}

function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function getEmbedInfo(rawUrl: string): EmbedInfo | null {
  const url = normalizeUrl(rawUrl);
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
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` } : null;
  }
  if (url.includes('youtube.com/live/')) {
    const id = url.split('youtube.com/live/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` } : null;
  }
  if (url.includes('youtube.com/shorts/')) {
    const id = url.split('youtube.com/shorts/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` } : null;
  }
  if (url.includes('youtu.be/')) {
    const id = url.split('youtu.be/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://www.youtube.com/embed/${id}` } : null;
  }
  if (url.includes('vimeo.com/') && !url.includes('player.vimeo.com')) {
    const id = url.split('vimeo.com/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` } : null;
  }
  if (url.includes('drive.google.com/file/d/')) {
    const id = url.split('drive.google.com/file/d/')[1]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://drive.google.com/file/d/${id}/preview` } : null;
  }
  if (url.includes('loom.com/share/')) {
    const id = url.split('loom.com/share/')[1]?.split('?')[0]?.split('/')[0];
    return id ? { kind: 'iframe', src: `https://www.loom.com/embed/${id}` } : null;
  }

  return { kind: 'iframe', src: url };
}

export function CoursesSection({
  onOpenAuth,
  onOpenUpgrade,
  onOpenAdminCourses,
}: CoursesSectionProps) {
  const {
    courses,
    usingPlaceholderCourses,
    user,
    isAdmin,
    isPaidMember,
    fetchCourseLessons,
    adminAddLesson,
    adminDeleteLesson,
    adminSeedPlaceholderCourses,
  } = useZoumForex();

  const [activeCourse, setActiveCourse] = useState<CourseItem | null>(null);
  const [lessons, setLessons] = useState<CourseLessonItem[]>([]);
  const [selectedLesson, setSelectedLesson] = useState<CourseLessonItem | null>(null);
  const [loadingLessons, setLoadingLessons] = useState(false);
  const [lessonError, setLessonError] = useState<string | null>(null);

  // Admin inline video upload form inside Course Player
  const [newLessonTitle, setNewLessonTitle] = useState('');
  const [newLessonFile, setNewLessonFile] = useState<File | null>(null);
  const [newLessonUrl, setNewLessonUrl] = useState('');
  const [newLessonDuration, setNewLessonDuration] = useState('12:00');
  const [newLessonFreePreview, setNewLessonFreePreview] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [savingLesson, setSavingLesson] = useState(false);
  const [seedingCourses, setSeedingCourses] = useState(false);

  const freeCourses = courses.filter((c) => c.tier === 'free');
  const premiumCourses = courses.filter((c) => c.tier === 'premium');

  const handleOpenCourse = async (course: CourseItem) => {
    if (course.tier === 'premium' && !isPaidMember) {
      if (!user || !user.emailVerified) {
        onOpenAuth();
      } else {
        onOpenUpgrade(course);
      }
      return;
    }

    setActiveCourse(course);
    setLessonError(null);
    setSelectedLesson(null);

    if (course.isPlaceholder) {
      const sample = PLACEHOLDER_LESSONS[course.id] ?? [];
      setLessons(sample);
      setSelectedLesson(sample[0] ?? null);
      return;
    }

    setLoadingLessons(true);
    try {
      const list = await fetchCourseLessons(course.id);
      setLessons(list);
      setSelectedLesson(list[0] ?? null);
    } catch {
      setLessonError('Unable to load course lessons. Please verify your membership access.');
    } finally {
      setLoadingLessons(false);
    }
  };

  const handleSeedFromSection = async () => {
    setSeedingCourses(true);
    setLessonError(null);
    try {
      const created = await adminSeedPlaceholderCourses();
      if (activeCourse) {
        const match =
          created.find((c) => c.tier === activeCourse.tier) ?? created[0] ?? null;
        if (match) {
          setActiveCourse(match);
          setLessons([]);
          setSelectedLesson(null);
        } else {
          setActiveCourse(null);
        }
      }
    } catch (err) {
      setLessonError(
        err instanceof Error ? err.message : 'Unable to publish starter courses right now.'
      );
    } finally {
      setSeedingCourses(false);
    }
  };

  const handleInlineAddLesson = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeCourse || activeCourse.isPlaceholder) return;
    setLessonError(null);

    if (!newLessonFile && !newLessonUrl.trim()) {
      setLessonError('Choose a video file from your device, record one, or paste a video link.');
      return;
    }

    setSavingLesson(true);
    try {
      let finalVideoUrl = newLessonUrl.trim();
      if (newLessonFile) {
        setUploadProgress(0);
        const uploaded = await uploadCourseVideoFile(newLessonFile, setUploadProgress);
        finalVideoUrl = uploaded.videoUrl;
      }

      await adminAddLesson({
        courseId: activeCourse.id,
        title: newLessonTitle,
        videoUrl: finalVideoUrl,
        duration: newLessonDuration,
        order: lessons.length + 1,
        isFreePreview: newLessonFreePreview,
      });
      setNewLessonTitle('');
      setNewLessonFile(null);
      setNewLessonUrl('');
      setUploadProgress(null);
      const refreshed = await fetchCourseLessons(activeCourse.id);
      setLessons(refreshed);
      if (refreshed.length > 0) {
        setSelectedLesson(refreshed[refreshed.length - 1]);
      }
    } catch (err) {
      setUploadProgress(null);
      setLessonError(err instanceof Error ? err.message : 'Could not post video lesson.');
    } finally {
      setSavingLesson(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!activeCourse || activeCourse.isPlaceholder) return;
    setLessonError(null);
    try {
      await adminDeleteLesson(activeCourse.id, lessonId);
      const refreshed = await fetchCourseLessons(activeCourse.id);
      setLessons(refreshed);
      if (selectedLesson?.id === lessonId) {
        setSelectedLesson(refreshed[0] ?? null);
      }
    } catch (err) {
      setLessonError(err instanceof Error ? err.message : 'Could not remove lesson.');
    }
  };

  const embedInfo = selectedLesson?.videoUrl ? getEmbedInfo(selectedLesson.videoUrl) : null;

  return (
    <>
      {/* Section 2: Free Courses */}
      <section
        id="free-courses"
        className="border-b border-[var(--zf-border)] bg-[var(--zf-bg-canvas)] py-16 lg:py-20"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[var(--zf-accent)]">Section 02 · Free Courses</p>
              <h2
                className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[var(--zf-text-primary)] sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Start with free foundational forex lessons.
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {usingPlaceholderCourses && !isAdmin && (
                <span className="text-xs text-[var(--zf-text-muted)]">
                  Showing placeholder sample courses until Admin adds real courses
                </span>
              )}
              {isAdmin && usingPlaceholderCourses && (
                <button
                  type="button"
                  disabled={seedingCourses}
                  onClick={() => void handleSeedFromSection()}
                  className="btn-liquid-glass inline-flex min-h-[42px] items-center gap-2 px-4 py-2 text-xs font-semibold text-[var(--zf-accent)] whitespace-nowrap disabled:opacity-60"
                >
                  <UploadCloud className="h-4 w-4" aria-hidden="true" />
                  <span>{seedingCourses ? 'Publishing...' : 'Activate Starter Courses'}</span>
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenAdminCourses}
                  className="btn-liquid-gold inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Course / Post Video</span>
                </button>
              )}
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {freeCourses.map((course) => (
              <div
                key={course.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-6 transition-colors hover:border-[var(--zf-border-strong)] sm:p-7"
              >
                <div>
                  <p className="text-xs font-medium text-[var(--zf-text-muted)]">
                    {course.level} · {course.durationLabel} · Free Access
                  </p>
                  <h3 className="mt-2.5 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                    {course.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
                    {course.description}
                  </p>
                </div>

                <div className="mt-6 flex items-center justify-between gap-4 border-t border-[var(--zf-border)] pt-5">
                  <span className="font-mono text-lg font-bold text-[var(--zf-accent)] tabular-nums">
                    $0 · Free
                  </span>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => void handleOpenCourse(course)}
                    className="btn-liquid-gold inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs font-bold whitespace-nowrap shrink-0"
                  >
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                    <span>{isAdmin ? 'Watch / Post Videos' : 'Watch Free Course'}</span>
                  </motion.button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Premium Courses with Prices */}
      <section
        id="premium-courses"
        className="border-b border-[var(--zf-border)] bg-[var(--zf-bg-alt)] py-16 lg:py-20"
      >
        <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[var(--zf-accent)]">
                Section 03 · Premium Courses &amp; Pricing
              </p>
              <h2
                className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[var(--zf-text-primary)] sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Full strategy curriculum for paid members.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
                Only paid members can unlock premium video lessons. Upgrade your account or contact
                the ZoumForex admin desk to activate membership access.
              </p>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={onOpenAdminCourses}
                className="btn-liquid-gold inline-flex min-h-[42px] items-center gap-2 px-5 py-2 text-xs font-bold whitespace-nowrap"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Add Premium Course / Video</span>
              </button>
            )}
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
            {premiumCourses.map((course) => {
              const unlocked = isPaidMember;

              return (
                <div
                  key={course.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-accent-box)] p-6 sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <p className="text-xs font-medium text-[var(--zf-accent)]">
                        {course.level} · {course.durationLabel}
                      </p>
                      <span className="font-mono text-xs text-[var(--zf-text-muted)]">
                        {unlocked ? 'Unlocked' : 'Paid Members Only'}
                      </span>
                    </div>

                    <h3 className="mt-2.5 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                      {course.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
                      {course.description}
                    </p>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--zf-border)] pt-5">
                    <div>
                      <span className="font-mono text-2xl font-bold text-[var(--zf-accent)] tabular-nums">
                        ${course.priceUsd.toLocaleString()}
                      </span>
                      <span className="ml-1.5 text-xs text-[var(--zf-text-muted)]">USD</span>
                    </div>

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.02 }}
                      whileTap={{ scale: 0.98 }}
                      onClick={() => void handleOpenCourse(course)}
                      className={`${
                        unlocked
                          ? 'btn-liquid-gold'
                          : 'btn-liquid-glass text-[var(--zf-accent)]'
                      } inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs font-bold whitespace-nowrap shrink-0`}
                    >
                      {unlocked ? (
                        <>
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>{isAdmin ? 'Open & Post Videos' : 'Open Premium Course'}</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-4 w-4" aria-hidden="true" />
                          <span>Unlock for ${course.priceUsd}</span>
                        </>
                      )}
                    </motion.button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Course Lesson Player Modal */}
      {activeCourse && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={activeCourse.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] text-[var(--zf-text-primary)]">
            <div className="flex items-center justify-between border-b border-[var(--zf-border)] px-6 py-4">
              <div>
                <p className="text-xs font-medium text-[var(--zf-accent)]">
                  {activeCourse.tier === 'premium' ? 'Premium Course' : 'Free Course'} ·{' '}
                  {activeCourse.level}
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-[var(--zf-text-primary)]">
                  {activeCourse.title}
                </h3>
              </div>
              <button
                type="button"
                aria-label="Close course player"
                onClick={() => setActiveCourse(null)}
                className="btn-liquid-glass inline-flex h-10 w-10 items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-12">
              <div className="border-b border-[var(--zf-border)] bg-black p-5 text-white lg:col-span-7 lg:border-r lg:border-b-0">
                {selectedLesson ? (
                  <div>
                    {embedInfo ? (
                      <div className="aspect-video w-full overflow-hidden rounded-xl border border-white/15 bg-black">
                        {embedInfo.kind === 'video' ? (
                          <video
                            key={embedInfo.src}
                            src={embedInfo.src}
                            controls
                            playsInline
                            className="h-full w-full"
                          />
                        ) : (
                          <iframe
                            key={embedInfo.src}
                            src={embedInfo.src}
                            title={selectedLesson.title}
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            allowFullScreen
                            className="h-full w-full"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-white/15 bg-slate-950 p-6 text-center">
                        <PlayCircle className="h-10 w-10 text-blue-400" aria-hidden="true" />
                        <p className="mt-3 font-display text-sm font-semibold text-white">
                          Placeholder Lesson Slot
                        </p>
                        <p className="mt-1 max-w-sm text-xs text-slate-300">
                          Activate Starter Courses or add a real course, then paste a YouTube,
                          Vimeo, Google Drive, or MP4 video URL to play it here.
                        </p>
                      </div>
                    )}
                    <h4 className="mt-4 font-display text-base font-semibold text-white">
                      {selectedLesson.title}
                    </h4>
                    <p className="mt-1 font-mono text-xs text-slate-300">
                      Duration: {selectedLesson.duration}
                    </p>
                  </div>
                ) : (
                  <div className="flex aspect-video items-center justify-center rounded-xl border border-white/15 bg-slate-950 p-6 text-center text-sm text-slate-300">
                    {loadingLessons
                      ? 'Loading course lessons...'
                      : lessonError || 'No video lessons have been added to this course yet.'}
                  </div>
                )}
              </div>

              <div className="space-y-5 p-5 lg:col-span-5">
                <div>
                  <p className="text-xs font-semibold text-[var(--zf-accent)]">
                    Course Lessons ({lessons.length})
                  </p>
                  <div className="mt-3 space-y-2">
                    {lessons.length === 0 ? (
                      <p className="text-xs text-[var(--zf-text-muted)]">
                        No videos added yet. Use the form below to post a video to this course.
                      </p>
                    ) : (
                      lessons.map((lesson) => {
                        const active = selectedLesson?.id === lesson.id;
                        return (
                          <div key={lesson.id} className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedLesson(lesson)}
                              className={`flex flex-1 items-center justify-between gap-3 rounded-xl border p-3 text-left text-xs transition-colors ${
                                active
                                  ? 'border-[var(--zf-accent-soft)] bg-[#3B82F6]/15 text-[var(--zf-text-primary)]'
                                  : 'border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] text-[var(--zf-text-secondary)] hover:border-[var(--zf-border-strong)]'
                              }`}
                            >
                              <span className="font-medium">{lesson.title}</span>
                              <span className="font-mono text-[var(--zf-text-muted)] shrink-0">
                                {lesson.duration}
                              </span>
                            </button>
                            {isAdmin && !activeCourse.isPlaceholder && (
                              <button
                                type="button"
                                aria-label={`Delete ${lesson.title}`}
                                onClick={() => void handleDeleteLesson(lesson.id)}
                                className="btn-liquid-glass inline-flex h-10 w-10 shrink-0 items-center justify-center text-[var(--zf-text-muted)] hover:text-rose-500"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Admin Inline Post Video Form */}
                {isAdmin && (
                  <div className="rounded-xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-elevated)] p-4">
                    {activeCourse.isPlaceholder ? (
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-[var(--zf-text-primary)]">
                          Want to post real videos to this course?
                        </p>
                        <p className="text-xs text-[var(--zf-text-muted)]">
                          Click below once to save starter courses into your live database so you
                          can add and delete video lessons anytime.
                        </p>
                        <button
                          type="button"
                          disabled={seedingCourses}
                          onClick={() => void handleSeedFromSection()}
                          className="btn-liquid-gold inline-flex min-h-[40px] w-full items-center justify-center gap-2 px-4 py-2 text-xs font-bold disabled:opacity-60"
                        >
                          <UploadCloud className="h-4 w-4" />
                          <span>
                            {seedingCourses
                              ? 'Saving Courses...'
                              : 'Activate Courses to Post Videos'}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleInlineAddLesson(e)} className="space-y-2.5">
                        <p className="font-display text-xs font-bold text-[var(--zf-accent)]">
                          + Add Your Video to This Course
                        </p>
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={newLessonTitle}
                          onChange={(e) => setNewLessonTitle(e.target.value)}
                          placeholder="Lesson title (e.g. Liquidity Sweep)"
                          className="h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                        />

                        <VideoUploadField
                          compact
                          selectedFile={newLessonFile}
                          onSelectFile={setNewLessonFile}
                          videoUrl={newLessonUrl}
                          onChangeVideoUrl={setNewLessonUrl}
                          onAutoFillMeta={({ suggestedTitle, duration }) => {
                            if (suggestedTitle && !newLessonTitle.trim()) {
                              setNewLessonTitle(suggestedTitle);
                            }
                            if (duration) {
                              setNewLessonDuration(duration);
                            }
                          }}
                          uploadProgress={uploadProgress}
                          disabled={savingLesson}
                        />

                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={newLessonDuration}
                            onChange={(e) => setNewLessonDuration(e.target.value)}
                            placeholder="12:00"
                            className="h-10 w-28 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 font-mono text-xs text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                          />
                          {activeCourse.tier === 'premium' && (
                            <label className="flex items-center gap-2 text-xs text-[var(--zf-text-secondary)]">
                              <input
                                type="checkbox"
                                checked={newLessonFreePreview}
                                onChange={(e) => setNewLessonFreePreview(e.target.checked)}
                                className="accent-[#3B82F6]"
                              />
                              <span>Free preview</span>
                            </label>
                          )}
                        </div>
                        {lessonError && (
                          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                            {lessonError}
                          </p>
                        )}
                        <button
                          type="submit"
                          disabled={savingLesson}
                          className="btn-liquid-gold inline-flex min-h-[40px] w-full items-center justify-center gap-2 px-4 py-2 text-xs font-bold disabled:opacity-60"
                        >
                          <Plus className="h-4 w-4" />
                          <span>
                            {savingLesson
                              ? uploadProgress !== null
                                ? `Uploading (${uploadProgress}%)...`
                                : 'Saving Video Lesson...'
                              : 'Upload & Post Video Lesson'}
                          </span>
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
