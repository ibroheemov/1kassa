export type Place = { lat: number; lng: number; radius: number };

/**
 * Where an employee may check in: the branch's location when it has one, else the location stored on the employee
 * itself (set before locations moved to branches). null = no location check.
 */
export function checkInPlace(
  employee: { allowedLat: number | null; allowedLng: number | null; allowedRadius: number | null },
  branch?: { lat?: number | null; lng?: number | null; radius?: number } | null,
): Place | null {
  if (branch && branch.lat != null && branch.lng != null) {
    return { lat: branch.lat, lng: branch.lng, radius: branch.radius ?? 100 };
  }
  if (employee.allowedLat != null && employee.allowedLng != null) {
    return { lat: employee.allowedLat, lng: employee.allowedLng, radius: employee.allowedRadius ?? 100 };
  }
  return null;
}
