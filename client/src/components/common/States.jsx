import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLanguage } from '../../contexts/Language.jsx';

export function Loading() {
  const { t } = useLanguage();
  return <div className="card p-3 mb-3 placeholder-glow" aria-busy="true" role="status">
    <span>{t('Loading…')}</span><span className="placeholder col-7 mt-2" /><span className="placeholder col-4 mt-2" />
  </div>;
}

export function ErrorBox({ error, retry }) {
  const { t } = useLanguage();
  if (!error) return null;
  return <div className="alert alert-danger" role="alert">
    {error.message || String(error)}
    {error.retryAfter && <div>Try again in {error.retryAfter} seconds.</div>}
    {Array.isArray(error.details) && <ul>{error.details.map((item, index) =>
      <li key={index}>{item.message || item.msg || String(item)}</li>)}</ul>}
    {retry && <button className="btn btn-sm btn-outline-danger ms-2" onClick={retry}>{t('Retry')}</button>}
  </div>;
}

export function QueryState({ query, children }) {
  if (query.isPending) return <Loading />;
  if (query.isError && !query.data) return <ErrorBox error={query.error} retry={() => query.refetch()} />;
  return <>{query.isError && <ErrorBox error={query.error} retry={() => query.refetch()} />}{children(query.data)}</>;
}

export function Empty({ children = 'No matching results.' }) {
  return <div className="border rounded p-3 bg-white text-secondary" role="status">{children}</div>;
}

export function Pagination({ data, onPage }) {
  if (!data || (data.page === 1 && !data.hasMore)) return null;
  return <nav className="d-flex gap-2 align-items-center my-3" aria-label="Result pages">
    <button className="btn btn-outline-primary" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>Previous</button>
    <span>Page {data.page}</span>
    <button className="btn btn-outline-primary" disabled={!data.hasMore} onClick={() => onPage(data.page + 1)}>Next</button>
  </nav>;
}

export function Confirm({ label, children, onConfirm, disabled }) {
  const dialog = useRef(null);
  return <>
    <button type="button" className="btn btn-outline-danger" disabled={disabled} onClick={() => dialog.current.showModal()}>{label}</button>
    <dialog ref={dialog} className="rounded shadow p-4 border-0" aria-label={label}>
      <p>{children}</p>
      <form method="dialog" className="d-flex flex-wrap gap-2">
        <button className="btn btn-outline-secondary" autoFocus>Keep current state</button>
        <button className="btn btn-danger" onClick={() => onConfirm()}>{label}</button>
      </form>
    </dialog>
  </>;
}

const ToastContext = createContext(() => {});
export function ToastProvider({ children }) {
  const [message, setMessage] = useState(null);
  const notify = useCallback((text) => setMessage({ text }), []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), 5000);
    return () => clearTimeout(timer);
  }, [message]);
  return <ToastContext.Provider value={notify}>{children}
    <div className="toast-container position-fixed bottom-0 end-0 p-3" role="status">
      {message && <div className="toast show bg-white"><div className="d-flex align-items-center">
        <div className="toast-body">{message.text}</div>
        <button type="button" className="btn-close me-2 ms-auto" aria-label="Dismiss" onClick={() => setMessage(null)} />
      </div></div>}
    </div>
  </ToastContext.Provider>;
}
export const useToast = () => useContext(ToastContext);
