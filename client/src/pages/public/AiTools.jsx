import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { ai, imageError } from '../../api/ai.js';
import { useLanguage, languages } from '../../contexts/Language.jsx';
import { ErrorBox, Loading, Empty } from '../../components/common/States.jsx';
import { TextArea, Select, formData } from '../../components/common/Forms.jsx';
import { inColombo, human } from '../../utils/format.js';
import JourneyChat from '../../components/common/JourneyChat.jsx';
import { busPhotos } from '../../utils/busImages.js';

function Answer({ mutation, render }) {
  return <div className="mt-2">
    <ErrorBox error={mutation.error} />
    {mutation.isPending && <Loading />}
    {mutation.data && <div className="alert alert-light border mb-0" aria-live="polite">
      <p className="small fw-semibold mb-1">AI-generated · Review before use</p>
      {render(mutation.data)}
    </div>}
  </div>;
}

export function Assistant() {
  const { language } = useLanguage();
  const mutation = useMutation({ mutationFn: ai.assistant });
  return <><div className="assistant-heading"><div className="assistant-heading-copy">
    <p className="eyebrow">AI trip planning · Gemini</p>
    <h1>Plan a trip with the transport assistant</h1>
    <p>Say where you want to go. The assistant checks the stop and route registry, then asks for your starting point if needed.</p>
  </div><figure className="assistant-photo"><img className="assistant-illustration" src={busPhotos[0].src} alt={busPhotos[0].alt} />
    <figcaption><a href={busPhotos[0].source} target="_blank" rel="noreferrer">Photo: {busPhotos[0].author} / {busPhotos[0].license}</a></figcaption>
  </figure></div>
    <JourneyChat />
    <details className="card p-3 mt-3">
      <summary className="fw-semibold">Ask a general transport question</summary>
      <section className="mt-3">
    <form className="vstack gap-2" onSubmit={(event) => {
      event.preventDefault();
      mutation.mutate({ ...formData(event), language });
    }}>
      <TextArea name="question" label="Transport question" required maxLength={500} />
      <button className="btn btn-primary align-self-start" disabled={mutation.isPending}>Ask assistant</button>
    </form>
    <Answer mutation={mutation} render={(data) => <>
      <p className="preserve-lines">{data.answer}</p>
      {data.sources.length > 0 && <ul className="small mb-0">{data.sources.map((source, index) =>
        <li key={index}>{human(source.tool)} · {inColombo(source.sourceTimestamp)}</li>)}</ul>}
    </>} />
      </section>
    </details>
  </>;
}

export function InterpretIncident({ description, onSuggestion }) {
  const { language } = useLanguage();
  const [toLanguage, setTarget] = useState(language === 'en' ? 'si' : 'en');
  const [source, setSource] = useState(language);
  const classify = useMutation({ mutationFn: ai.classify });
  const translate = useMutation({ mutationFn: ai.translate });
  const valid = Boolean(description.trim());
  return <section className="card p-3 my-2"><h3 className="h6">AI help for this report</h3>
    <div><button type="button" className="btn btn-outline-primary" disabled={!valid || classify.isPending}
      onClick={() => classify.mutate({ description, language })}>Suggest classification</button></div>
    <Answer mutation={classify} render={(data) => <>
      <p>{human(data.type)} · {human(data.severity)} · {data.summary}</p>
      <button type="button" className="btn btn-sm btn-outline-primary"
        onClick={() => onSuggestion(data)}>Use suggested type and severity</button>
    </>} />
    <div className="row g-2 align-items-end mt-2">
      <div className="col-md"><Select label="Original language" value={source} onChange={(event) => setSource(event.target.value)}>
        <LanguageOptions /></Select></div>
      <div className="col-md"><Select label="Translate to" value={toLanguage} onChange={(event) => setTarget(event.target.value)}>
        <LanguageOptions /></Select></div>
      <div className="col-auto"><button className="btn btn-outline-primary" type="button" disabled={!valid || source === toLanguage || translate.isPending}
        onClick={() => translate.mutate({ description, fromLanguage: source, toLanguage })}>Translate draft</button></div>
    </div>
    <Answer mutation={translate} render={(data) => <p className="preserve-lines mb-0">{data.translation}</p>} />
  </section>;
}

function LanguageOptions() {
  return Object.entries(languages).map(([code, title]) => <option value={code} key={code}>{title}</option>);
}

export function ExplainAlert({ item }) {
  const { language } = useLanguage();
  const mutation = useMutation({ mutationFn: () => ai.explain(item._id, language) });
  return <div className="mt-3"><button type="button" className="btn btn-outline-primary"
    onClick={() => mutation.mutate()} disabled={mutation.isPending}>Explain alert</button>
    <Answer mutation={mutation} render={(data) => <><p className="preserve-lines">{data.answer}</p>
      <small>Source {inColombo(data.sourceTimestamp)}</small></>} />
  </div>;
}

export function RouteInsights({ filter }) {
  const { language } = useLanguage();
  const mutation = useMutation({ mutationFn: () => ai.insights({ ...filter, language }) });
  if (!filter.routeId) return <Empty>Choose a route in Analytics to request route insights.</Empty>;
  return <section className="card p-3"><h2 className="h5">Route insights</h2>
    <div><button type="button" className="btn btn-outline-primary" onClick={() => mutation.mutate()}
      disabled={mutation.isPending}>Generate route insights</button></div>
    <Answer mutation={mutation} render={(data) => <><p className="preserve-lines">{data.answer}</p>
      <small>Metrics timestamp {inColombo(data.sourceTimestamp)}</small></>} />
  </section>;
}

export function PhotoFinder() {
  const { language } = useLanguage();
  const input = useRef(null);
  const active = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState(null);
  const mutation = useMutation({ mutationFn: ({ file, signal }) => ai.identify(file, language, signal) });
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function choose(next) {
    active.current?.abort();
    mutation.reset();
    const message = next ? imageError(next) : null;
    setError(message && new Error(message));
    setFile(message ? null : next);
    if (!next || message) input.current.value = '';
  }
  return <><h1>Identify a bus from a photo</h1>
    <p>Upload a still image showing a bus number or route board.</p>
    <section className="card p-3 p-md-4 form-panel">
      <form className="vstack gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (!file || mutation.isPending) return;
        active.current = new AbortController();
        mutation.mutate({ file, signal: active.current.signal });
      }}>
        <label>JPEG, PNG, or WebP, up to 5 MiB
          <input ref={input} className="form-control mt-1" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={(event) => choose(event.target.files[0])} />
        </label>
        {preview && <img className="upload-preview img-fluid rounded" src={preview} alt="Selected bus photo" />}
        <ErrorBox error={error} />
        <div className="d-flex flex-wrap gap-2">
          <button className="btn btn-primary" disabled={!file || mutation.isPending}>Identify bus</button>
          {file && <button className="btn btn-outline-secondary" type="button" onClick={() => choose(null)}>Remove photo</button>}
          <Link className="btn btn-outline-primary" to="/buses">Search manually</Link>
        </div>
      </form>
      <Answer mutation={mutation} render={(data) => <>
        <p>Registry match {human(data.matchStatus)}. View the registry or tracking page for current service evidence.</p>
        {data.candidates.length > 0 && <ul className="mb-0">{data.candidates.map((item) =>
          <li key={item.busId ?? item.routeId}><Link to={item.busId ? '/bus/' + item.busId : '/routes/' + item.routeId}>
            {item.busNumber || 'Route ' + item.routeNumber}</Link> · {human(item.confidence)} confidence</li>)}</ul>}
      </>} />
    </section>
  </>;
}
