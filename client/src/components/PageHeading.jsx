export default function PageHeading({ eyebrow, title, description, side }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="section-kicker">{eyebrow}</div>}
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {side && <div className="page-heading-side">{side}</div>}
    </div>
  );
}
