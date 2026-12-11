import { getRpnLevel } from '../../utils/fmeaRules';

/** Badge RPN berwarna sesuai level di FMEA_RULES.rpnLevels. */
export default function RpnBadge({ rpn, showLabel = false }) {
  const level = getRpnLevel(rpn);
  if (!level) return <span className="text-slate-400">-</span>;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold text-white ${level.className}`}
      title={`RPN ${rpn} (${level.label})`}
    >
      {rpn}
      {showLabel && <span className="font-semibold">· {level.label}</span>}
    </span>
  );
}
