import { write, segment } from './http.js';

function request(path, data, anonymous = false, signal) {
  return write('post', '/ai/' + path, data, { timeout: 30000, anonymous, signal });
}

export const ai = {
  assistant: (data) => request('assistant', data, true),
  classify: (data) => request('classify-incident', data),
  translate: (data) => request('translate-incident', data),
  explain: (id, language) => request('explain-alert/' + segment(id), { language }),
  insights: (data) => request('route-insights', data),
  identify: (file, language, signal) => {
    const data = new FormData();
    data.append('image', file);
    data.append('language', language);
    return request('identify-bus-image', data, true, signal);
  }
};

export function imageError(file) {
  if (!file || !file.size || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return 'Choose a non-empty JPEG, PNG, or WebP still image.';
  }
  if (file.size > 5 * 1024 * 1024) return 'Choose an image no larger than 5 MiB.';
  return null;
}
