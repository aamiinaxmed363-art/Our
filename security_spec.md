# ZoumForex Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Self-Privilege Escalation**: A newly registered user in `/users/{userId}` can ONLY create their profile with `role: 'member'`, `membershipTier: 'free'`, and `uid == request.auth.uid`. Users can NEVER change their own `role` or `membershipTier` on update.
2. **Paywall Isolation**: Public visitors and free members can browse `/courses/{courseId}` catalog metadata (titles, descriptions, prices), but `/courses/{courseId}/lessons/{lessonId}` video URLs for `premium` courses are readable ONLY by paid members (`membershipTier == 'premium'`) or admins (`isAdmin()`).
3. **Live Stream Gating**: `/liveSession/current` state (`isLive`, `accessLevel`, `title`) can be toggled ONLY by `isAdmin()`. When `accessLevel == 'premium'`, `streamUrl` in `/liveSession/current` is readable by paid members and admins (note: public status doc `/liveStatus/current` holds safe non-secret status `{ isLive, title, accessLevel }` so visitors see "LIVE NOW" or "Not live right now", while `/liveSession/current` holds the `streamUrl` gated by `accessLevel == 'free' || isPaidMember() || isAdmin()`!). Wait: splitting `/liveStatus/current` vs `/liveSession/current` ensures a free user cannot read a premium `streamUrl` from Firestore! Let's include `/liveStatus/{statusId}` cleanly in our blueprint & rules too!
4. **Chat Integrity**: Only authenticated verified members (`isVerifiedUser()`) can read and create `/chatMessages/{messageId}`, and `authorId` MUST equal `request.auth.uid`, with `authorTier` matching their real server profile tier (`free` or `premium`, or `admin` if `isAdmin()`). Only `isAdmin()` or the message author can delete messages.
5. **PII Privacy**: `/users/{userId}`, `/coachingRequests/{requestId}`, and `/supportTickets/{ticketId}` contain PII (`email`) and are strictly readable ONLY by the document owner (`uid == request.auth.uid`) or `isAdmin()`.

## 2. Dirty Dozen Attack Payloads (All MUST Return PERMISSION_DENIED)
1. **Self-Promote Admin on Signup**: `create /users/attackerUid` with `{ role: 'admin', membershipTier: 'premium' }`.
2. **Self-Upgrade Membership**: `update /users/attackerUid` changing `membershipTier` from `'free'` to `'premium'`.
3. **Read Another User's PII**: `get /users/victimUid` by non-admin `attackerUid`.
4. **List All Users by Non-Admin**: `list /users` by non-admin `attackerUid`.
5. **Free Member Reading Premium Video URL**: `get /courses/premiumCourseId/lessons/lesson1` by user with `membershipTier: 'free'`.
6. **Non-Admin Adding Course**: `create /courses/fakeCourse` by normal member.
7. **Non-Admin Clicking Go Live**: `update /liveStatus/current` with `{ isLive: true }` by normal member.
8. **Chat Identity Spoofing**: `create /chatMessages/msg1` with `authorId: 'otherUid'`.
9. **Chat Tier Spoofing**: `create /chatMessages/msg1` with `authorTier: 'admin'` by a free member.
10. **Oversized Chat Payload (DoW)**: `create /chatMessages/msg1` with 2,000-char `text` (> 600 limit).
11. **Shadow Field Injection**: `create /coachingRequests/req1` with extra ghost field `isApproved: true`.
12. **Client-Forged Timestamp**: `create /chatMessages/msg1` with backdated `createdAt` not equal to `request.time`.
