import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import { ZoumForexProvider } from './context/ZoumForexContext';
import { Navbar } from './components/Navbar';
import { LiveBanner } from './components/LiveBanner';
import { HeroSection } from './components/HeroSection';
import { CoursesSection } from './components/CoursesSection';
import { LiveStreamSection } from './components/LiveStreamSection';
import { CommunityChatSection } from './components/CommunityChatSection';
import { TraderAnalysisSection } from './components/TraderAnalysisSection';
import { CoachingSection } from './components/CoachingSection';
import { SupportFaqSection } from './components/SupportFaqSection';
import { Footer } from './components/Footer';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AuthModal } from './components/AuthModal';
import { AdminDashboardModal } from './components/AdminDashboardModal';
import { LiveCaptureSource } from './hooks/useWebRtcLive';
import { CourseItem } from './types/zoumforex';

function ZoumForexShell() {
  const [activeSection, setActiveSection] = useState('home');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [upgradeCourse, setUpgradeCourse] = useState<CourseItem | null>(null);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'live' | 'courses' | 'members' | 'inbox'>('live');
  const [requestedCapture, setRequestedCapture] = useState<{
    mode: LiveCaptureSource;
    seq: number;
  } | null>(null);

  const scrollTo = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleOpenAuth = () => {
    setUpgradeCourse(null);
    setAuthModalOpen(true);
  };

  const handleOpenUpgrade = (course?: CourseItem) => {
    setUpgradeCourse(course ?? null);
    setAuthModalOpen(true);
  };

  const handleOpenAdmin = (tab: 'live' | 'courses' | 'members' | 'inbox' = 'live') => {
    setAdminInitialTab(tab);
    setAdminOpen(true);
  };

  return (
    <div className="min-h-screen bg-[var(--zf-bg-canvas)] text-[var(--zf-text-primary)] transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-[#2563EB] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>

      <Navbar
        onOpenAuth={handleOpenAuth}
        onOpenAdmin={() => handleOpenAdmin('live')}
      />
      <LiveBanner onWatchLive={() => scrollTo('live')} />

      <main id="main-content">
        <HeroSection
          onStartLearning={() => scrollTo('free-courses')}
          onGoToLive={() => scrollTo('live')}
        />
        <CoursesSection
          onOpenAuth={handleOpenAuth}
          onOpenUpgrade={(course) => handleOpenUpgrade(course)}
          onOpenAdminCourses={() => handleOpenAdmin('courses')}
        />
        <LiveStreamSection
          onOpenAuth={handleOpenAuth}
          onOpenUpgrade={() => handleOpenUpgrade()}
          requestedCapture={requestedCapture}
        />
        <TraderAnalysisSection onOpenAuth={handleOpenAuth} />
        <CommunityChatSection onOpenAuth={handleOpenAuth} />
        <CoachingSection onOpenAuth={handleOpenAuth} />
        <SupportFaqSection onOpenAuth={handleOpenAuth} />
      </main>

      <Footer />

      <MobileBottomNav
        activeSection={activeSection}
        onSelectSection={scrollTo}
        onOpenAccount={handleOpenAuth}
      />

      <AuthModal
        open={authModalOpen}
        upgradeCourse={upgradeCourse}
        onClose={() => setAuthModalOpen(false)}
        onOpenAdmin={() => handleOpenAdmin('live')}
      />

      <AdminDashboardModal
        open={adminOpen}
        initialTab={adminInitialTab}
        onClose={() => setAdminOpen(false)}
        onLaunchLiveStudio={(mode) => {
          scrollTo('live');
          setRequestedCapture((prev) => ({
            mode,
            seq: (prev?.seq ?? 0) + 1,
          }));
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ZoumForexProvider>
          <ZoumForexShell />
        </ZoumForexProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
