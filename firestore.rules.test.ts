// Security rules verification specification for Cineverse 3D
export const DIRTY_DOZEN_CASES = [
  { name: 'Self-assign admin role on user create', path: '/users/user1', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field on booking create', path: '/bookings/bk1', expected: 'PERMISSION_DENIED' },
  { name: 'Spoofed userId on booking create', path: '/bookings/bk1', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified admin email spoof', path: '/bookings/bk1', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized 300-char document ID', path: '/bookings/oversized', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII read on /users/{id}', path: '/users/otherUser', expected: 'PERMISSION_DENIED' },
  { name: 'Unscoped list query on /bookings', path: '/bookings', expected: 'PERMISSION_DENIED' },
  { name: 'Terminal status mutation on cancelled booking', path: '/bookings/bk1', expected: 'PERMISSION_DENIED' },
  { name: 'Unbounded seatLabels array (>20 items)', path: '/bookings/bk1', expected: 'PERMISSION_DENIED' },
  { name: 'Forged createdAt timestamp', path: '/bookings/bk1', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized review comment (>1000 chars)', path: '/reviews/rev1', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user review deletion', path: '/reviews/rev1', expected: 'PERMISSION_DENIED' },
];
