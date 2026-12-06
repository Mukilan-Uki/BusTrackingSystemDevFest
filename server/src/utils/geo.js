const radians = (degrees) => degrees * Math.PI / 180;

export function distanceKm(a, b) {
  const dLat = radians(b[1] - a[1]);
  const dLon = radians(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a[1])) * Math.cos(radians(b[1])) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function project(point, line) {
  let best = { distance: Infinity, along: 0, total: 0 };
  let total = 0;
  const scale = Math.cos(radians(point[1]));
  for (let index = 1; index < line.length; index++) {
    const a = line[index - 1];
    const b = line[index];
    const dx = (b[0] - a[0]) * scale;
    const dy = b[1] - a[1];
    const squared = dx * dx + dy * dy;
    const t = squared ? Math.min(1, Math.max(0, ((point[0] - a[0]) * scale * dx + (point[1] - a[1]) * dy) / squared)) : 0;
    const distance = distanceKm(point, [a[0] + (b[0] - a[0]) * t, a[1] + dy * t]);
    const length = distanceKm(a, b);
    if (distance < best.distance) best = { distance, along: total + length * t };
    total += length;
  }
  return { ...best, total };
}
