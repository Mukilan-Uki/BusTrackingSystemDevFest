import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { imageError } from '../../api/ai.js';

const demoBus = { busNumber: 'DEMO-BUS-01', routeNumber: 'SAMPLE-01', operator: 'BusMind Demo' };

export default function CrowdDemo() {
  const input = useRef(null);
  const timer = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [error, setError] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function chooseImage(next) {
    window.clearTimeout(timer.current);
    setAnalyzing(false);
    setResult(null);
    const message = next ? imageError(next) : null;
    setError(message ? new Error(message) : null);
    setFile(message ? null : next);
    if ((!next || message) && input.current) input.current.value = '';
  }

  function submit(event) {
    event.preventDefault();
    if (!file || analyzing) return;
    setError(null);
    setResult(null);
    setAnalyzing(true);
    timer.current = window.setTimeout(() => {
      setResult({
        crowdLevel: 'low',
        reportedAt: new Date().toISOString(),
        details: [
          ['Passenger density', 'Light'],
          ['Boarding space', 'Comfortable'],
          ['Sample status', 'Low crowd']
        ],
        note: 'Sample result: low crowd. Passenger load is light, with room for people to board comfortably. This fixed mock response is not generated from the uploaded image.'
      });
      setAnalyzing(false);
    }, 650);
  }

  return <>
    <div className="crowd-demo-heading">
      <div><span className="crowd-demo-kicker">CCTV CROWD DEMO / MOCK MODE</span>
        <h1>See a sample crowd update.</h1>
        <p className="lead">Upload a less-crowded bus image and preview how a crowd report could appear in BusMind.</p>
      </div>
      <div className="crowd-demo-icon" aria-hidden="true"><span>DEMO</span><i /><i /><i /></div>
    </div>

    <div className="crowd-demo-note" role="note">
      <strong>Mock mode.</strong> This page always returns fixed low-crowd sample details. It does not analyze the uploaded image, call Gemini, or contact the backend. The image stays in this browser tab and is not saved. Reloading clears the sample.
    </div>

    <div className="crowd-demo-grid">
      <section className="card crowd-demo-form-card">
        <div className="crowd-demo-section-heading"><span>01</span><div><h2>Upload a bus image</h2><p>Add a sample still to preview the demo flow.</p></div></div>
        <div className="crowd-demo-bus"><span>DEMO BUS</span><strong>{demoBus.busNumber}</strong><small>Route {demoBus.routeNumber} / {demoBus.operator}</small></div>
        <form className="vstack gap-3" onSubmit={submit}>
          <label className="form-label">Bus image <span className="text-secondary fw-normal">JPEG, PNG, or WebP, up to 5 MiB</span>
            <input ref={input} className="form-control mt-1" type="file" accept="image/jpeg,image/png,image/webp"
              onChange={(event) => chooseImage(event.target.files?.[0] ?? null)} />
          </label>
          {preview && <div className="crowd-demo-preview"><img src={preview} alt="Selected image for the crowd demo" />
            <span>Demo image / not analyzed</span></div>}
          {error && <div className="alert alert-danger mb-0" role="alert">{error.message}</div>}
          <button className="btn btn-primary crowd-demo-submit" disabled={!file || analyzing}>
            {analyzing ? 'Preparing sample...' : 'Show mock low-crowd result'}
          </button>
        </form>
      </section>

      <section className="card crowd-demo-result-card" aria-live="polite">
        <div className="crowd-demo-section-heading"><span>02</span><div><h2>Sample crowd report</h2><p>Mock output for presentation only.</p></div></div>
        {analyzing ? <div className="crowd-demo-empty"><strong>Preparing the sample result...</strong></div>
          : result ? <div className="crowd-demo-result">
            <div className="crowd-demo-result-level">
              <span className="crowd-level-pill crowd-level-low">Low crowd</span>
              <span className="crowd-mock-tag">MOCK OUTPUT</span>
            </div>
            <p className="crowd-demo-observation">{result.note}</p>
            <div className="crowd-demo-facts">{result.details.map(([label, value]) => <div key={label}>
              <span>{label}</span><strong>{value}</strong>
            </div>)}</div>
            <div className="crowd-applied-state"><strong>{demoBus.busNumber}</strong> shows <strong>low crowd</strong> in this sample.
              <small>This is a visual demo only; the shared registry is unchanged.</small>
            </div>
            <small className="d-block text-secondary mt-3">Demo time: {new Intl.DateTimeFormat('en-LK', {
              timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short'
            }).format(new Date(result.reportedAt))}</small>
            <p className="crowd-demo-review">The uploaded image is a visual prop for the presentation. No image recognition is performed.</p>
          </div> : <div className="crowd-demo-empty">
            <span aria-hidden="true">DEMO</span><strong>Your sample result will appear here</strong>
            <p>Upload a less-crowded bus image, then show the fixed low-crowd sample details.</p>
          </div>}
      </section>
    </div>
    <p className="crowd-demo-footnote">The result is fixed mock data, not a real crowd estimate. <Link to="/buses">Back to buses</Link></p>
  </>;
}
