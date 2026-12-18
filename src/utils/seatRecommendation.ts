import {
  AuditoriumDimensions,
  AuditoriumSeatConfig,
  SeatQualityRating,
  SeatViewingMetrics,
} from '../../shared/types';

export function computeSeatViewingMetrics(
  seat: AuditoriumSeatConfig,
  dims: AuditoriumDimensions,
  isAvailable: boolean
): SeatViewingMetrics {
  const eyeY = seat.y + 1.15;
  const dx = seat.x;
  const dy = dims.screenCenterY - eyeY;
  const dz = Math.max(1.5, seat.z - dims.screenZ);

  const distanceMeters = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const horizontalAngleDeg = (Math.atan2(Math.abs(dx), dz) * 180) / Math.PI;
  const verticalAngleDeg = (Math.atan2(Math.abs(dy), dz) * 180) / Math.PI;

  // Ideal viewing zone: ~1.1x to 1.6x screen width distance, centered horizontally, comfortable vertical angle (< 15 deg)
  const idealDistance = dims.screenWidth * 1.18;
  const distanceDelta = Math.abs(distanceMeters - idealDistance);
  const distancePenalty = Math.min(35, distanceDelta * 3.1);

  const horizontalPenalty = Math.min(35, horizontalAngleDeg * 1.25);
  const verticalPenalty = Math.max(0, verticalAngleDeg - 8) * 1.8;

  // Extra slight neck-strain penalty on very front row
  const frontRowPenalty = seat.rowIndex === 0 ? 18 : seat.rowIndex === 1 ? 8 : 0;

  // Category comfort bonus
  const comfortBonus =
    seat.category === 'VIP' || seat.category === 'Recliner'
      ? 6
      : seat.category === 'Premium'
        ? 4
        : 0;

  const rawScore = 100 - distancePenalty - horizontalPenalty - verticalPenalty - frontRowPenalty + comfortBonus;
  const qualityScore = Math.max(25, Math.min(99, Math.round(rawScore)));

  let qualityRating: SeatQualityRating = 'Standard';
  if (qualityScore >= 86) qualityRating = 'Best View';
  else if (qualityScore >= 72) qualityRating = 'Excellent';
  else if (qualityScore >= 55) qualityRating = 'Good';

  return {
    seatId: seat.id,
    distanceMeters: Number(distanceMeters.toFixed(1)),
    horizontalAngleDeg: Number(horizontalAngleDeg.toFixed(1)),
    verticalAngleDeg: Number(verticalAngleDeg.toFixed(1)),
    qualityScore,
    qualityRating,
    isRecommended: isAvailable && qualityScore >= 86,
  };
}

export function getTopRecommendedSeatIds(
  seats: AuditoriumSeatConfig[],
  dims: AuditoriumDimensions,
  unavailableIds: Set<string>,
  maxCount = 6
): Set<string> {
  const scored = seats
    .filter((s) => !unavailableIds.has(s.id))
    .map((s) => computeSeatViewingMetrics(s, dims, true))
    .sort((a, b) => b.qualityScore - a.qualityScore);

  return new Set(scored.slice(0, maxCount).map((item) => item.seatId));
}
