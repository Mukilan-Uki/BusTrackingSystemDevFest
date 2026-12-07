import { human } from '../../utils/format.js';

export const formData = (event) => Object.fromEntries(new FormData(event.currentTarget));

export function Select({ label, options, empty, children, ...props }) {
  return <label className="d-block">{label}<select className="form-select" {...props}>
    {empty && <option value="">{empty}</option>}
    {options?.map((option) => <option key={option} value={option}>{human(option)}</option>)}
    {children}
  </select></label>;
}

export function Field({ label, ...props }) {
  return <label className="d-block">{label}<input className="form-control" {...props} /></label>;
}

export function TextArea({ label, ...props }) {
  return <label className="d-block">{label}<textarea className="form-control" rows={3} maxLength={2000} {...props} /></label>;
}

export function Tabs({ value, onChange, options, label }) {
  return <nav aria-label={label} className="d-flex gap-2 flex-wrap mb-3">{options.map(([id, title]) =>
    <button key={id} type="button" aria-pressed={value === id} className={'btn ' + (value === id ? 'btn-primary' : 'btn-outline-primary')}
      onClick={() => onChange(id)}>{title}</button>)}</nav>;
}
