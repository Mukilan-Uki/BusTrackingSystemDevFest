import { write, segment } from './http.js';

function request(path, data, anonymous = false, signal, timeout = 30000) {
  return write('post', '/ai/' + path, data, { timeout, anonymous, signal });
}

export const ai = {
  assistant: (data) => request('assistant', data, true),
  journeyChat: (data, signal) => request('journey-chat', data, true, signal, 120000),
  classify: (data) => request('classify-incident', data),
  translate: (data) => request('translate-incident', data),
  explain: (id, language) => request('explain-alert/' + segment(id), { language }),
  insights: (data) => request('route-insights', data),
  identify: (file, language, signal) => {
    const data = new FormData();
    data.append('image', file);
    data.append('language', language);
    return request('identify-bus-image', data, true, signal);
  },
  estimateCrowd: (file, busId, signal) => {
    const data = new FormData();
    data.append('image', file);
    data.append('busId', busId);
    return request('estimate-crowd-image', data, true, signal, 60000);
  }
};

export function imageError(file) {
  if (!file || !file.size || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return 'Choose a non-empty JPEG, PNG, or WebP still image.';
  }
  if (file.size > 5 * 1024 * 1024) return 'Choose an image no larger than 5 MiB.';
  return null;
}
