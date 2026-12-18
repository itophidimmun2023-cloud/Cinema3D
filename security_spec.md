# Cineverse 3D Firestore Security Specification

## Data Invariants
1. A `UserProfile` document at `/users/{userId}` can only be created or read by its owner (`request.auth.uid == userId`) or an admin, and users cannot self-assign `role: "admin"`.
2. A `UserBooking` document at `/bookings/{bookingId}` can only be created, listed, or updated by its authenticated verified owner (`userId == request.auth.uid`) or an admin, and cannot be mutated once `status` reaches `'cancelled'` or `'checked_in'` (except by admin).
3. A `MovieReview` document at `/reviews/{reviewId}` must belong to `request.auth.uid` and strictly validate `rating` (1–5) and `comment` size (<= 1000).
4. All document IDs match `^[a-zA-Z0-9_\-]+$` and <= 128 characters.
5. All string fields enforce `.size()` limits and timestamps match `request.time`.

## Dirty Dozen Adversarial Payloads
1. Self-escalation: `/users/attacker` create with `role: "admin"` -> DENIED.
2. Shadow field injection: `/bookings/bk1` with extra `isFree: true` -> DENIED (`hasOnly`).
3. Identity spoofing: `/bookings/bk1` with `userId: "victim"` -> DENIED.
4. Unverified email spoof: admin email with `email_verified: false` -> DENIED.
5. ID poisoning: `/bookings/../../etc` or 500-char ID -> DENIED (`isValidId`).
6. PII blanket read: `get /users/victim` by non-owner -> DENIED.
7. Blanket list scraping: `list /bookings` without `where('userId', '==', uid)` -> DENIED.
8. Terminal state mutation: updating `status` from `'cancelled'` back to `'confirmed'` -> DENIED.
9. Array overflow: `seatLabels` with 100 entries or non-string element -> DENIED.
10. Timestamp forgery: `createdAt` set to past date instead of `request.time` -> DENIED.
11. Review spam size: 500KB `comment` -> DENIED (`size() <= 1000`).
12. Cross-user review delete: deleting another user's review -> DENIED.
