import { Timestamp } from 'firebase/firestore';

export type MembershipTier = 'free' | 'premium';
export type UserRole = 'member' | 'admin';

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  membershipTier: MembershipTier;
  role: UserRole;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CourseItem {
  id: string;
  title: string;
  description: string;
  tier: MembershipTier;
  priceUsd: number;
  level: string;
  durationLabel: string;
  createdBy: string;
  isPlaceholder?: boolean;
}

export interface CourseLessonItem {
  id: string;
  courseId: string;
  title: string;
  videoUrl: string;
  duration: string;
  order: number;
  isFreePreview: boolean;
}

export interface LiveStatusDoc {
  isLive: boolean;
  title: string;
  accessLevel: MembershipTier;
  hostName: string;
}

export interface LiveSessionDoc extends LiveStatusDoc {
  streamUrl: string;
  startedBy: string;
}

export interface LiveRecordingItem {
  id: string;
  title: string;
  videoUrl: string;
  accessLevel: MembershipTier;
  duration: string;
  hostName: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface ChatMessageItem {
  id: string;
  authorId: string;
  authorName: string;
  authorTier: 'free' | 'premium' | 'admin';
  text: string;
  channel: 'community' | 'live';
  imageUrl?: string;
  createdAt?: Timestamp;
}

export interface CoachingRequestItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  topic: string;
  preferredSchedule: string;
  status: 'pending' | 'scheduled' | 'completed';
}

export interface SupportTicketItem {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  subject: string;
  message: string;
  status: 'open' | 'resolved';
}
