import { Radio, ShieldCheck, Timer } from 'lucide-react';

const badgeStyles = {
  example: { label: 'Example data', Icon: Timer, className: 'source-badge--example' },
  simulated: { label: 'Simulated GPS', Icon: Radio, className: 'source-badge--simulated' },
  verified: { label: 'Live GPS verified', Icon: ShieldCheck, className: 'source-badge--verified' },
  estimate: { label: 'Timetable estimate', Icon: Timer, className: 'source-badge--estimate' },
};

export default function SourceBadge({ kind = 'example', children }) {
  const config = badgeStyles[kind] ?? badgeStyles.example;
  const Icon = config.Icon;

  return (
    <span className={`source-badge ${config.className}`}>
      <Icon size={13} strokeWidth={1.9} />
      {children ?? config.label}
    </span>
  );
}
