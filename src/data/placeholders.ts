import { CourseItem, CourseLessonItem } from '../types/zoumforex';

// Clean placeholder courses used only before the admin publishes courses into Firestore
export const PLACEHOLDER_COURSES: CourseItem[] = [
  {
    id: 'placeholder-free-1',
    title: 'Forex Foundations & Risk Basics (Sample Course)',
    description:
      'Placeholder free course outline: learn currency pair quotes, pip math, lot sizing, and capital preservation before placing live trades.',
    tier: 'free',
    priceUsd: 0,
    level: 'Beginner',
    durationLabel: '4 Lessons · Placeholder',
    createdBy: 'placeholder',
    isPlaceholder: true,
  },
  {
    id: 'placeholder-free-2',
    title: 'Reading Candlestick Structure (Sample Course)',
    description:
      'Placeholder free course outline: understand higher-timeframe market structure, support/resistance zones, and trading sessions.',
    tier: 'free',
    priceUsd: 0,
    level: 'Beginner',
    durationLabel: '3 Lessons · Placeholder',
    createdBy: 'placeholder',
    isPlaceholder: true,
  },
  {
    id: 'placeholder-premium-1',
    title: 'Price Action & Liquidity Playbook (Sample Premium)',
    description:
      'Placeholder premium course description: step-by-step chart execution framework, trade journaling, and disciplined risk-to-reward rules.',
    tier: 'premium',
    priceUsd: 199,
    level: 'Intermediate',
    durationLabel: '12 Lessons · Placeholder',
    createdBy: 'placeholder',
    isPlaceholder: true,
  },
  {
    id: 'placeholder-premium-2',
    title: 'Multi-Timeframe Execution Mastery (Sample Premium)',
    description:
      'Placeholder premium course description: top-down weekly bias mapping, London/New York session setups, and psychology routines.',
    tier: 'premium',
    priceUsd: 349,
    level: 'Advanced',
    durationLabel: '18 Lessons · Placeholder',
    createdBy: 'placeholder',
    isPlaceholder: true,
  },
];

export const PLACEHOLDER_LESSONS: Record<string, CourseLessonItem[]> = {
  'placeholder-free-1': [
    {
      id: 'pl-1',
      courseId: 'placeholder-free-1',
      title: 'Lesson 1: Currency Pairs, Bid/Ask Spread & Pips (Placeholder)',
      videoUrl: '',
      duration: '12:00',
      order: 1,
      isFreePreview: true,
    },
    {
      id: 'pl-2',
      courseId: 'placeholder-free-1',
      title: 'Lesson 2: Position Sizing & 1% Risk Rule (Placeholder)',
      videoUrl: '',
      duration: '15:30',
      order: 2,
      isFreePreview: true,
    },
  ],
  'placeholder-free-2': [
    {
      id: 'pl-3',
      courseId: 'placeholder-free-2',
      title: 'Lesson 1: Swing Highs, Lows & Market Trend (Placeholder)',
      videoUrl: '',
      duration: '14:15',
      order: 1,
      isFreePreview: true,
    },
  ],
};

export const FAQ_ITEMS = [
  {
    question: 'When do ZoumForex live streams happen?',
    answer:
      'ZoumForex live streams have no fixed schedule. The mentor goes live whenever clear market setups or key sessions appear. When a stream starts, a "LIVE NOW" banner and alert appear across the website.',
  },
  {
    question: 'What is included in a free account vs. a paid membership?',
    answer:
      'Free registered members can access all Free Courses, join the general Community Chat, and watch any live session marked as Free. Paid members unlock all Premium Courses, Premium-only live streams, and full lesson video libraries.',
  },
  {
    question: 'Does ZoumForex guarantee profits or trading returns?',
    answer:
      'No. ZoumForex provides forex trading education only. No strategy, course, live stream, or coaching session guarantees profits. Every trader is responsible for their own capital and risk decisions.',
  },
  {
    question: 'How do I book one-on-one coaching or contact support?',
    answer:
      'Sign in to your ZoumForex account and submit the One-on-One Coaching request form or Support ticket directly on this page. Placeholder contact email: support@zoumforex.com.',
  },
];
