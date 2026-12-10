import { sltbLogoUrl } from '../utils/busImages.js';

export default function BrandMark({ compact = false }) {
  return (
    <span className={`brand-lockup ${compact ? 'brand-lockup--compact' : ''}`}>
      <img className="brand-logo" src={sltbLogoUrl} alt="" aria-hidden="true" />
      {!compact && <span className="brand-word">BUSMIND<span>SL</span></span>}
    </span>
  );
}
