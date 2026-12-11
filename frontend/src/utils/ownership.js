/**
 * Single centralized helper for checking whether the authenticated user owns a complaint.
 * Handles integer or UUID string IDs consistently without relying on array order,
 * titles, categories, or statuses.
 */
export function isComplaintOwner(complaint, user, isAuthenticated = true) {
  if (!isAuthenticated || !complaint) return false;
  if (complaint.is_owner === true) return true;
  if (user?.id == null || complaint.citizen_id == null) return false;
  return String(user.id).trim() === String(complaint.citizen_id).trim();
}
