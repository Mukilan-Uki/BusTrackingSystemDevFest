import { useState } from 'react';

function read(key) {
  try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; }
}
export function useReceipts(scope, userId) {
  const key = 'busmind.' + scope + '.' + userId;
  const [memory, setMemory] = useState(null);
  const items = memory?.key === key ? memory.items : read(key);
  function save(next) {
    setMemory({ key, items: next });
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* Receipts remain available during this visit. */ }
  }
  return {
    items,
    add: (item) => save([item, ...items.filter(({ id }) => id !== item.id)].slice(0, 100)),
    remove: (id) => save(items.filter((item) => item.id !== id))
  };
}
