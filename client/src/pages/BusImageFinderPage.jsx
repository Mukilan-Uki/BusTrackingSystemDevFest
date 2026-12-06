import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ArrowUpRight, BadgeCheck, CircleAlert, FileImage, ImagePlus, LoaderCircle, Search, ShieldCheck, Sparkles, Upload, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import PageHeading from '../components/PageHeading.jsx';
import { identifyBusImage } from '../services/api.js';

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function BusImageFinderPage() {
  const [file, setFile] = useState(null);
  const [fileError, setFileError] = useState('');
  const [analysisState, setAnalysisState] = useState('idle');
  const [analysisError, setAnalysisError] = useState('');
  const [identification, setIdentification] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  function selectFile(nextFile) {
    setFileError('');
    setAnalysisError('');
    setIdentification(null);
    setAnalysisState('idle');

    if (!nextFile) {
      setFile(null);
      return;
    }
    if (!ACCEPTED_TYPES.has(nextFile.type)) {
      setFile(null);
      setFileError('Choose a JPG, PNG, or WebP image. Video and other file types are not accepted.');
      return;
    }
    if (nextFile.size === 0) {
      setFile(null);
      setFileError('This image file is empty. Choose another photo.');
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setFile(null);
      setFileError('This image is over 5 MB. Choose a smaller sample image.');
      return;
    }
    setFile(nextFile);
  }

  function onDrop(event) {
    event.preventDefault();
    selectFile(event.dataTransfer.files?.[0]);
  }

  async function analyzeImage(event) {
    event.preventDefault();
    if (!file || analysisState === 'loading') return;
    setAnalysisState('loading');
    setAnalysisError('');
    setIdentification(null);

    try {
      const result = await identifyBusImage(file);
      setIdentification(result);
      setAnalysisState(result?.matchStatus === 'not_found' ? 'not-found' : 'complete');
    } catch (error) {
      setAnalysisState('error');
      if (error.message.includes('(404)')) {
        setAnalysisError('The backend bus-image identification endpoint has not been added yet. The image was not identified.');
      } else if (error instanceof TypeError) {
        setAnalysisError('The BusMind backend could not be reached. No identification was returned.');
      } else {
        setAnalysisError(error.message || 'Image identification is temporarily unavailable.');
      }
    }
  }

  const candidates = identification?.candidates ?? [];

  return (
    <div className="image-finder-page">
      <PageHeading
        eyebrow="BUS IMAGE FINDER / UPLOAD ONLY"
        title={<>A photo can start<br /><span>the search.</span></>}
        description="Upload one saved bus photo. AI can look for a visible bus number or route board, then check for a match in the registry."
        side={<span className="upload-only-stamp"><FileImage size={14} /> STILL IMAGE ONLY</span>}
      />

      <div className="image-finder-grid">
        <section className="upload-workbench">
          <div className="workbench-heading"><div><div className="section-kicker">01 / SELECT A SAMPLE</div><h2>Choose an image from your device.</h2></div><span className="workbench-count">JPG · PNG · WEBP</span></div>

          {!file ? (
            <div className="upload-dropzone" onDragOver={(event) => event.preventDefault()} onDrop={onDrop}>
              <input
                ref={fileInputRef}
                className="visually-hidden"
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                onChange={(event) => {
                  selectFile(event.target.files?.[0]);
                  event.currentTarget.value = '';
                }}
                aria-label="Choose a bus photo"
              />
              <div className="upload-target-art"><span className="upload-target-frame"><ImagePlus size={25} /></span><i /><i /></div>
              <strong>Drop a photo here</strong>
              <span>or</span>
              <button className="button-secondary" type="button" onClick={() => fileInputRef.current?.click()}><Upload size={15} /> Browse files</button>
              <small>Up to 5 MB <i>·</i> one image per search</small>
            </div>
          ) : (
            <div className="image-preview-stage">
              <div className="preview-toolbar"><span><FileImage size={14} /> {file.name}</span><button type="button" onClick={() => selectFile(null)} aria-label="Remove selected image"><X size={16} /></button></div>
              <div className="preview-image-wrap"><img src={previewUrl} alt="Selected sample bus photo preview" /><span className="preview-corner preview-corner--tl" /><span className="preview-corner preview-corner--tr" /><span className="preview-corner preview-corner--bl" /><span className="preview-corner preview-corner--br" /></div>
              <div className="preview-meta"><span>{(file.size / (1024 * 1024)).toFixed(2)} MB</span><span>Selected locally <i>·</i> not analyzed yet</span></div>
            </div>
          )}

          {fileError && <div className="inline-error" role="alert"><CircleAlert size={15} /> {fileError}</div>}

          <form className="analysis-form" onSubmit={analyzeImage}>
            <button className="button-dark analyze-button" type="submit" disabled={!file || analysisState === 'loading'}>
              {analysisState === 'loading' ? <><LoaderCircle className="spin" size={16} /> Checking the registry…</> : <><Sparkles size={16} /> Ask AI to identify this bus <ArrowRight size={15} /></>}
            </button>
            <p><ShieldCheck size={13} /> The service is designed to process the upload temporarily and discard it.</p>
          </form>
        </section>

        <aside className="image-guide-panel">
          <div className="section-kicker">02 / WHAT HAPPENS NEXT</div>
          <h2>From pixels<br />to a useful clue.</h2>
          <div className="image-guide-steps">
            <div><span>01</span><p><b>Read visible details</b><small>Look for a route board or bus number in the uploaded still.</small></p></div>
            <div><span>02</span><p><b>Compare with records</b><small>Only registered bus and route candidates can be returned.</small></p></div>
            <div><span>03</span><p><b>Check live status separately</b><small>A photo match is not proof of where the bus is now.</small></p></div>
          </div>
          <div className="no-camera-note"><span className="no-camera-icon"><X size={14} /></span><span><b>No live camera</b><small>This page never opens your camera or accepts video.</small></span></div>
        </aside>
      </div>

      {analysisState === 'loading' && (
        <div className="analysis-progress" role="status"><span className="progress-spark"><Sparkles size={17} /></span><div><b>Reading the sample image</b><small>Searching bus and route records for matching clues.</small></div><span className="progress-track"><i /></span></div>
      )}

      {analysisState === 'error' && (
        <div className="analysis-result analysis-result--error" role="alert"><span className="result-icon"><CircleAlert size={18} /></span><div><div className="section-kicker">SERVICE NOT READY</div><h3>We couldn’t return an identification.</h3><p>{analysisError}</p><p className="result-fallback">You can still <Link to="/journeys">search by route and stop manually <ArrowRight size={13} /></Link>.</p></div></div>
      )}

      {analysisState === 'not-found' && (
        <div className="analysis-result analysis-result--empty" role="status"><span className="result-icon"><Search size={18} /></span><div><div className="section-kicker">NO REGISTRY MATCH</div><h3>No bus or route match was found.</h3><p>Try a clearer image where the route board or bus number is visible, or search manually.</p><Link to="/journeys" className="text-arrow">Search routes instead <ArrowRight size={14} /></Link></div></div>
      )}

      {analysisState === 'complete' && (
        <section className="analysis-result analysis-result--matches" aria-live="polite">
          <div className="result-icon"><BadgeCheck size={18} /></div>
          <div className="result-content"><div className="section-kicker">CANDIDATES / CHECK BEFORE USING</div><h3>{candidates.length ? 'Possible registry matches' : 'The service returned no candidate details.'}</h3>
            {candidates.length > 0 && <div className="candidate-list">{candidates.map((candidate, index) => (
              <article className="candidate-card" key={candidate.busId ?? candidate.routeId ?? index}>
                <span className="candidate-number">0{index + 1}</span>
                <div className="candidate-main"><b>{candidate.busNumber || `Route ${candidate.routeNumber || 'candidate'}`}</b><small>{candidate.operator || 'Operator not listed'} <i>·</i> {candidate.confidence || 'confidence unavailable'} confidence</small>{candidate.matchedFields?.length > 0 && <span className="matched-fields">Matched: {candidate.matchedFields.join(', ').replaceAll('_', ' ')}</span>}</div>
                {candidate.busId ? <Link to={`/bus/${candidate.busId}`} className="candidate-link">Bus record <ArrowUpRight size={14} /></Link> : candidate.routeNumber ? <Link to="/" className="candidate-link">Search route manually <ArrowUpRight size={14} /></Link> : <span className="candidate-needs-review">Confirm manually</span>}
              </article>
            ))}</div>}
            <p className="result-fallback">The photo identifies a possible record only. <Link to="/track/nd-2398">Live position comes from telemetry <ArrowRight size={13} /></Link>.</p>
          </div>
        </section>
      )}

      <div className="image-finder-foot"><span>NO PHOTO-BASED LOCATION</span><span>UPLOAD → IDENTIFY → CONFIRM → CHECK TELEMETRY</span></div>
    </div>
  );
}
