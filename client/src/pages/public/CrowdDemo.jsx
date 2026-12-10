import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ai, imageError } from '../../api/ai.js';
import { transport } from '../../api/transport.js';
import { useData } from '../../hooks/useData.js';
import { ErrorBox, Loading } from '../../components/common/States.jsx';
import { human, inColombo } from '../../utils/format.js';

export default function CrowdDemo() {
  const input = useRef(null);
  const active = useRef(null);
  const queryClient = useQueryClient();
  const buses = useData(['crowd-demo-buses'], (signal) => transport.buses({ limit: 100 }, signal));
  const [busId, setBusId] = useState('');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState(null);
  const demoBuses = (buses.data?.items ?? []).filter((bus) => bus.isExample);
  const mutation = useMutation({
    mutationFn: ({ image, selectedBusId, signal }) => ai.estimateCrowd(image, selectedBusId, signal),
    onSuccess: (result) => result.applied && Promise.all([
      queryClient.invalidateQueries({ queryKey: ['buses'] }),
      queryClient.invalidateQueries({ queryKey: ['bus', result.busId] }),
      queryClient.invalidateQueries({ queryKey: ['crowding', result.busId] })
    ])
  });

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  useEffect(() => {
    if (!busId && demoBuses.length) setBusId(String(demoBuses[0]._id));
  }, [busId, demoBuses]);

  function chooseImage(next) {
    active.current?.abort();
    mutation.reset();
    const message = next ? imageError(next) : null;
    setError(message ? new Error(message) : null);
    setFile(message ? null : next);
    if ((!next || message) && input.current) input.current.value = '';
  }

  function submit(event) {
    event.preventDefault();
    if (!file || !busId || mutation.isPending) return;
    active.current = new AbortController();
    setError(null);
    mutation.mutate({ image: file, selectedBusId: busId, signal: active.current.signal });
  }

  return <>
    <div className="crowd-demo-heading">
      <div><span className="crowd-demo-kicker">GEMINI VISION / DEMONSTRATION</span>
        <h1>See the crowd before the bus arrives.</h1>
        <p className="lead">Upload one CCTV still, choose a demo bus, and let AI estimate its visible crowd level.</p>
      </div>
      <div className="crowd-demo-icon" aria-hidden="true"><span>AI</span><i /><i /><i /></div>
    </div>

    <div className="crowd-demo-note" role="note">
      <strong>Demo mode.</strong> The image is analyzed in memory and is not saved. Only the crowd estimate is applied to the selected example record, where it expires after 20 minutes. This does not connect to a live CCTV feed.
    </div>

    <div className="crowd-demo-grid">
      <section className="card crowd-demo-form-card">
        <div className="crowd-demo-section-heading"><span>01</span><div><h2>Choose a bus and image</h2><p>Use a clear still frame showing passengers inside the bus.</p></div></div>
        <form className="vstack gap-3" onSubmit={submit}>
          <label className="form-label">Demonstration bus
            {buses.isPending ? <Loading /> : <select className="form-select" value={busId}
              onChange={(event) => { setBusId(event.target.value); mutation.reset(); }} disabled={!demoBuses.length} required>
              {demoBuses.length ? demoBuses.map((bus) => <option key={bus._id} value={bus._id}>
                {bus.busNumber} / {bus.operator}
              </option>) : <option value="">No example buses are available</option>}
            </select>}
          </label>
          <label className="form-label">CCTV image <span className="text-secondary fw-normal">JPEG, PNG, or WebP, up to 5 MiB</span>
            <input ref={input} className="form-control mt-1" type="file" accept="image/jpeg,image/png,image/webp"
              onChange={(event) => chooseImage(event.target.files?.[0] ?? null)} />
          </label>
          {preview && <div className="crowd-demo-preview"><img src={preview} alt="Selected CCTV still for crowd analysis" />
            <span>Selected image / not stored</span></div>}
          <ErrorBox error={error || mutation.error || buses.error} />
          {demoBuses.length === 0 && !buses.isPending && <p className="small text-secondary mb-0">
            This demo updates example buses only. Add or seed an example bus to try it.
          </p>}
          <button className="btn btn-primary crowd-demo-submit" disabled={!file || !busId || !demoBuses.length || mutation.isPending}>
            {mutation.isPending ? 'Analyzing image...' : 'Estimate and update crowd'}
            {!mutation.isPending && <span aria-hidden="true">→</span>}
          </button>
        </form>
        {mutation.isPending && <div className="mt-3"><Loading /></div>}
      </section>

      <section className="card crowd-demo-result-card" aria-live="polite">
        <div className="crowd-demo-section-heading"><span>02</span><div><h2>AI crowd estimate</h2><p>Review this result before relying on it.</p></div></div>
        {mutation.data ? <div className="crowd-demo-result">
          <div className="crowd-demo-result-level">
            <span className={'crowd-level-pill crowd-level-' + mutation.data.crowdLevel}>
              {human(mutation.data.crowdLevel)}
            </span>
            <span className="crowd-confidence">{human(mutation.data.confidence)} confidence</span>
          </div>
          <p className="crowd-demo-observation">{mutation.data.note}</p>
          {mutation.data.applied
            ? <div className="crowd-applied-state"><span aria-hidden="true">✓</span>
                Updated {mutation.data.busNumber} in the demo registry.
                <small>Visible in the bus details and crowding data until the report expires.</small>
              </div>
            : <div className="crowd-unclear-state">The image was too unclear for a crowd update. Try a brighter frame with the bus interior visible.</div>}
          {mutation.data.reportedAt && <small className="d-block text-secondary mt-3">Updated {inColombo(mutation.data.reportedAt)}</small>}
          <p className="crowd-demo-review">AI estimate only. Check the bus page for the displayed crowd level.</p>
          {mutation.data.applied && <Link className="btn btn-outline-primary" to={'/bus/' + mutation.data.busId}>View this bus</Link>}
        </div> : <div className="crowd-demo-empty">
          <span aria-hidden="true">↗</span><strong>Your estimate will appear here</strong>
          <p>Choose a bus, add a CCTV still, then start the analysis.</p>
        </div>}
      </section>
    </div>
    <p className="crowd-demo-footnote">Crowd level is estimated from visible passengers, not an exact passenger or seat count. <Link to="/buses">Back to buses</Link></p>
  </>;
}
