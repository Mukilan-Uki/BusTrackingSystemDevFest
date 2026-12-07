import { useState } from 'react';
import { useLanguage, localized } from '../../contexts/Language.jsx';
import { useData } from '../../hooks/useData.js';
import { transport } from '../../api/transport.js';
import { entityId } from '../../utils/format.js';
import { ErrorBox } from './States.jsx';

export const labels = {
  stops: (stop, locale) => localized(stop.name, locale),
  routes: (route) => [route.routeNumber, route.name].filter(Boolean).join(' · '),
  buses: (bus) => [bus.busNumber, bus.registrationNumber].filter(Boolean).join(' · '),
  users: (user) => [user.name, user.email].filter(Boolean).join(' · ')
};

export default function ResourcePicker({ label, resource, value, onChange, required, read = transport[resource],
  filters, nullable, onResult, initialLabel }) {
  const { language, t } = useLanguage();
  const [text, setText] = useState('');
  const [q, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState(false);
  const query = useData([resource, 'picker', q, page, filters], (signal) =>
    read({ ...filters, ...(q && { q }), page, limit: 10 }, signal), { enabled: expanded });
  const items = query.data?.items ?? [];
  const selected = items.some((item) => entityId(item) === value);
  return <fieldset className="border rounded p-2 mb-2">
    <legend className="float-none w-auto px-1 fs-6 mb-1">{label}</legend>
    <div className="input-group mb-2">
      <input className="form-control" aria-label={label + ' search'} placeholder={t('Search')} value={text}
        onFocus={() => setExpanded(true)} onChange={(event) => setText(event.target.value)} maxLength={80}
        onKeyDown={(event) => {
          if (event.key === 'Enter') { event.preventDefault(); setQuery(text.trim()); setPage(1); setExpanded(true); }
        }} />
      <button type="button" className="btn btn-outline-primary"
        onClick={() => { setQuery(text.trim()); setPage(1); setExpanded(true); }}>{t('Search')}</button>
    </div>
    <select className="form-select" aria-label={label} required={required} value={value ?? ''} onFocus={() => setExpanded(true)}
      onChange={(event) => {
        const id = event.target.value;
        onChange(id);
        onResult?.(items.find((item) => entityId(item) === id));
      }}>
      <option value="">{nullable ? 'None' : 'Select ' + label.toLowerCase()}</option>
      {value && !selected && <option value={value}>{initialLabel || 'Current selection'}</option>}
      {items.map((item) => <option key={entityId(item)} value={entityId(item)}>{labels[resource](item, language)}</option>)}
    </select>
    {expanded && query.isFetching && <small role="status">{t('Loading…')}</small>}
    {expanded && query.data && items.length === 0 && <small role="status">No results.</small>}
    <ErrorBox error={query.error} retry={() => query.refetch()} />
    {expanded && (page > 1 || query.data?.hasMore) && <div className="d-flex gap-2 mt-2">
      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
      <button type="button" className="btn btn-sm btn-outline-secondary" disabled={!query.data?.hasMore} onClick={() => setPage(page + 1)}>Next</button>
    </div>}
  </fieldset>;
}
