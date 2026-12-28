import { RATINGS } from '../../utils/fmeaRules';
import { inputClass, inputErrorClass, labelClass } from './formStyles';

const TITLES = { S: 'Severity (S)', O: 'Occurrence (O)', D: 'Detection (D)' };

/**
 * Dropdown peringkat 1-10 untuk S, O, atau D.
 * Opsi menampilkan label kategori; deskripsi lengkap kriteria perusahaan tampil di bawahnya.
 */
export default function SodSelect({ type, value, onChange, criteria, error, id }) {
  const byRating = Object.fromEntries((criteria || []).filter(c => c.type === type).map(c => [c.rating, c]));
  const selected = value ? byRating[value] : null;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{TITLES[type]} *</label>
      <select
        id={id}
        value={value ?? ''}
        onChange={e => onChange(e.target.value === '' ? null : Number(e.target.value))}
        className={inputClass + ' cursor-pointer' + (error ? inputErrorClass : '')}
        aria-invalid={Boolean(error)}
      >
        <option value="">Pilih 1 - 10</option>
        {RATINGS.map(r => (
          <option key={r} value={r}>
            {r}{byRating[r]?.categoryLabel ? ` - ${byRating[r].categoryLabel}` : ''}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
      {selected && (
        <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-lg p-2">
          {selected.description}
        </p>
      )}
    </div>
  );
}
