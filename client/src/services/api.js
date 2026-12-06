const apiBaseUrl = import.meta.env.VITE_API_BASE_URL || '/api/v1';

async function readResponse(response) {
  const payload = await response.json().catch(() => null);

  if (!response.ok || payload?.success === false) {
    const message = payload?.error?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payload?.data ?? payload;
}

export async function getBus(busId) {
  const response = await fetch(`${apiBaseUrl}/buses/${encodeURIComponent(busId)}`);
  return readResponse(response);
}

export async function getBusLocation(busId) {
  const response = await fetch(`${apiBaseUrl}/buses/${encodeURIComponent(busId)}/location`);
  return readResponse(response);
}

export async function getStop(stopId) {
  const response = await fetch(`${apiBaseUrl}/stops/${encodeURIComponent(stopId)}`);
  return readResponse(response);
}

export async function getStopArrivals(stopId) {
  const response = await fetch(`${apiBaseUrl}/stops/${encodeURIComponent(stopId)}/arrivals`);
  return readResponse(response);
}

export async function identifyBusImage(file, language = 'en') {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('language', language);

  const response = await fetch(`${apiBaseUrl}/ai/identify-bus-image`, {
    method: 'POST',
    body: formData,
  });

  return readResponse(response);
}

export async function submitHaltCheckIn(stopId, rescueOptIn = false) {
  const response = await fetch(`${apiBaseUrl}/stops/${encodeURIComponent(stopId)}/check-ins`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rescueOptIn }),
  });

  return readResponse(response);
}
