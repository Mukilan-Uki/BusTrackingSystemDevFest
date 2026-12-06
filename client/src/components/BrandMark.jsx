export default function BrandMark({ compact = false }) {
  return (
    <span className={`brand-lockup ${compact ? 'brand-lockup--compact' : ''}`}>
      <span className="brand-symbol" aria-hidden="true">
        <i />
        <i />
        <i />
        <b />
      </span>
      {!compact && <span className="brand-word">BUSMIND<span>SL</span></span>}
    </span>
  );
}
