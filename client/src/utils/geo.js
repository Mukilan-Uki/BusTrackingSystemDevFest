export function toLatLng(point) {
  const coordinates = Array.isArray(point) ? point : point?.coordinates;
  if (coordinates?.length !== 2) return null;
  const [lng, lat] = coordinates;
  return Number.isFinite(lng) && Number.isFinite(lat) && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lat, lng] : null;
}
