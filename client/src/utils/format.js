export const entityId = (record) => record?._id ?? record?.id;
export const human = (value) => value == null ? '—' : String(value).replace(/_/g, ' ');
export const money = (value) => value == null ? 'Fare unavailable' : new Intl.NumberFormat('en-LK', {
  style: 'currency', currency: 'LKR'
}).format(value);
export const inColombo = (value) => value && Number.isFinite(+new Date(value))
  ? new Intl.DateTimeFormat('en-LK', { timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Unavailable';
export const colomboDay = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Colombo', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
export const isObjectId = (value) => /^[a-f\d]{24}$/i.test(value ?? '');
export const compact = (params) => Object.fromEntries(Object.entries(params).filter(([, value]) => value !== '' && value != null));
