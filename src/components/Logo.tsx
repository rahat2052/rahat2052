import { FlaskConical } from 'lucide-react';

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`}>
      <div className="brand-mark"><FlaskConical size={23} strokeWidth={2.2} /></div>
      {!compact && <div className="brand-type"><span>lumen</span><small>VIRTUAL SCIENCE LAB</small></div>}
    </div>
  );
}
