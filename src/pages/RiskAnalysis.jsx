import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import {
  ResponsiveContainer, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, Cell, ReferenceLine,
} from 'recharts';
import ItemParetoChart from '../components/ItemParetoChart';
import RpnBadge from '../components/fmea/RpnBadge';
import { cardClass, inputClass, labelClass } from '../components/fmea/formStyles';
import { getRiskAnalysis, readApiError, updatePokaYoke } from '../services/fmeaService';
import { getAllParts } from '../services/masterDataService';
import { FMEA_RULES, getRpnLevel } from '../utils/fmeaRules';

// Warna batang RPN mengikuti level di FMEA_RULES (sama dengan badge).
const LEVEL_COLOR = { TINGGI: '#e11d48', SEDANG: '#ea580c', RENDAH: '#047857' };
const MAX_BARS = 15;

const toIso = (date) => {
  const tz = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tz).toISOString().slice(0, 10);
};
const today = () => toIso(new Date());
const startOfYear = () => `${new Date().getFullYear()}-01-01`;
const shorten = (text, n) => (text && text.length > n ? `${text.slice(0, n - 1)}…` : text || '-');

function Flag({ className, children, title }) {
  return (
    <span title={title} className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold text-white ${className}`}>
      {children}
    </span>
  );
}

/** Poka-Yoke bisa diisi langsung dari tabel; disimpan per baris dengan tombol Simpan. */
function PokaYokeCell({ row, onSaved }) {
  const [draft, setDraft] = useState(row.pokaYoke || '');
  const [saving, setSaving] = useState(false);
  const changed = draft.trim() !== (row.pokaYoke || '');

  const save = async () => {
    setSaving(true);
    try {
      const saved = await updatePokaYoke(row.itemId, draft);
      toast.success('Poka-Yoke disimpan.');
      onSaved(row.itemId, saved.pokaYoke);
    } catch (err) {
      toast.error(readApiError(err, 'Gagal menyimpan Poka-Yoke.').message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 min-w-[200px]">
      <textarea
        rows={2}
        value={draft}
        onChange={e => setDraft(e.target.value)}
        aria-label={`Poka-Yoke untuk ${row.potentialFailureMode}`}
        placeholder="Contoh: sensor posisi nut, stopper jig"
        className={`${inputClass} p-2 text-xs`}
      />
      {changed && (
        <button type="button" onClick={save} disabled={saving}
          className="self-end rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50">
          {saving ? 'Menyimpan...' : 'Simpan'}
        </button>
      )}
    </div>
  );
}

function RiskAnalysis() {
  const [filters, setFilters] = useState({ startDate: startOfYear(), endDate: today(), partId: '' });
  const [parts, setParts] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getAllParts().then(list => { if (active) setParts(list || []); }).catch(() => {});
    return () => { active = false; };
  }, []);

  const dateError = filters.startDate && filters.endDate && filters.startDate > filters.endDate
    ? 'Tanggal mulai tidak boleh setelah tanggal akhir.' : '';

  useEffect(() => {
    if (dateError) return undefined;
    let active = true;
    const params = { startDate: filters.startDate, endDate: filters.endDate };
    if (filters.partId) params.partId = filters.partId;
    getRiskAnalysis(params)
      .then(result => { if (active) { setData(result); setError(''); } })
      .catch(err => { if (active) setError(readApiError(err, 'Gagal memuat Risk Analysis.').message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, dateError, reloadKey]);

  const setFilter = (name, value) => setFilters(prev => ({ ...prev, [name]: value }));

  const onPokaYokeSaved = (itemId, pokaYoke) => {
    setData(prev => ({ ...prev, items: prev.items.map(r => (r.itemId === itemId ? { ...r, pokaYoke } : r)) }));
  };

  const items = useMemo(() => data?.items || [], [data]);
  const rpnChart = useMemo(() => [...items]
    .sort((a, b) => b.rpn - a.rpn)
    .slice(0, MAX_BARS)
    .map(r => ({
      key: String(r.itemId),
      label: `${shorten(r.partName?.trim(), 14)} · ${shorten(r.potentialFailureMode, 22)}`,
      full: `${r.partName?.trim()} — ${r.processFunction}: ${r.potentialFailureMode}`,
      rpn: r.rpn,
      color: LEVEL_COLOR[getRpnLevel(r.rpn)?.key] || '#64748b',
    })), [items]);

  const counts = useMemo(() => ({
    severity: items.filter(r => r.severityFlag).length,
    occurrence: items.filter(r => r.occurrenceFlag).length,
    candidates: (data?.pareto || []).filter(p => p.paretoCandidate).length,
  }), [items, data]);

  const rules = data?.rules || {
    severityPriority: FMEA_RULES.severityPriority, occurrenceStrict: FMEA_RULES.occurrenceStrict, paretoCutoff: FMEA_RULES.paretoCutoff,
  };

  return (
    <div className="p-2 md:p-6 transition-colors duration-300">
      <div className="max-w-[1600px] mx-auto space-y-6">
        <div className={`${cardClass} p-6`}>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">Risk Analysis</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Pareto defect dari data NG digabung dengan item FMEA untuk menentukan prioritas perbaikan.
          </p>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-3xl">
            <div>
              <label htmlFor="ra-start" className={labelClass}>Tanggal mulai</label>
              <input id="ra-start" type="date" value={filters.startDate} max={filters.endDate}
                onChange={e => setFilter('startDate', e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="ra-end" className={labelClass}>Tanggal akhir</label>
              <input id="ra-end" type="date" value={filters.endDate} min={filters.startDate}
                onChange={e => setFilter('endDate', e.target.value)} className={inputClass} />
            </div>
            <div>
              <label htmlFor="ra-part" className={labelClass}>Part</label>
              <select id="ra-part" value={filters.partId} onChange={e => setFilter('partId', e.target.value)} className={`${inputClass} cursor-pointer`}>
                <option value="">Semua part</option>
                {parts.map(p => <option key={p.id} value={p.id}>{p.partName} ({p.partNumber})</option>)}
              </select>
            </div>
          </div>
          {dateError && <p className="mt-2 text-xs font-semibold text-rose-600 dark:text-rose-400">{dateError}</p>}
        </div>

        <section className={`${cardClass} p-5`} aria-labelledby="ra-rules">
          <h2 id="ra-rules" className="text-sm font-bold text-slate-800 dark:text-white">Aturan prioritas (panduan pengisian FMEA perusahaan)</h2>
          <ol className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-3 text-sm text-slate-600 dark:text-slate-300 list-decimal list-inside">
            <li>Periksa <strong>Severity</strong> dulu, bukan RPN. Item dengan <strong>S ≥ {rules.severityPriority}</strong> ditandai prioritas.</li>
            <li>Item dengan <strong>O &gt; {rules.occurrenceStrict}</strong> perlu kontrol ketat (SPC atau inspeksi 100%).</li>
            <li>Sesudah itu urutkan <strong>RPN tertinggi</strong>. Kandidat dipilih dari defect di <strong>{rules.paretoCutoff}% kumulatif</strong> Pareto.</li>
          </ol>
        </section>

        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Memuat Risk Analysis...</div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
            <button onClick={() => { setLoading(true); setReloadKey(k => k + 1); }} className="text-sm font-bold text-blue-600 hover:underline">Coba lagi</button>
          </div>
        ) : data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Total NG periode ini', `${data.totalNg.toLocaleString('id-ID')} pcs`],
                [`Kandidat Pareto (${rules.paretoCutoff}%)`, counts.candidates],
                [`Item S ≥ ${rules.severityPriority}`, counts.severity],
                [`Item O > ${rules.occurrenceStrict}`, counts.occurrence],
              ].map(([label, value]) => (
                <div key={label} className={`${cardClass} p-4`}>
                  <p className="text-xs font-bold text-slate-500 dark:text-slate-400">{label}</p>
                  <p className="mt-1 text-2xl font-black text-slate-800 dark:text-white">{value}</p>
                </div>
              ))}
            </div>

            <ItemParetoChart key={`${filters.startDate}|${filters.endDate}|${filters.partId}`}
              startDate={filters.startDate} endDate={filters.endDate} initialItemId={filters.partId || undefined} />

            <section className={`${cardClass} p-5 text-slate-800 dark:text-slate-100`}>
              <h3 className="text-lg font-bold">RPN per Failure Mode</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {items.length > MAX_BARS ? `${MAX_BARS} RPN tertinggi dari ${items.length} item. ` : ''}
                Warna mengikuti level RPN: merah ≥ {FMEA_RULES.rpnLevels[0].min}, oranye ≥ {FMEA_RULES.rpnLevels[1].min}, hijau di bawahnya.
              </p>
              {rpnChart.length === 0 ? (
                <p className="py-6 text-sm text-slate-500">Belum ada item FMEA untuk part ini.</p>
              ) : (
                <div className="overflow-x-auto pb-2" aria-label="Grafik RPN per failure mode">
                  <div style={{ minWidth: Math.max(760, rpnChart.length * 70), height: 380 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={rpnChart} margin={{ top: 18, right: 20, left: 0, bottom: 110 }}>
                        <CartesianGrid stroke="#475569" strokeDasharray="3 4" />
                        <XAxis dataKey="key" interval={0} angle={-35} textAnchor="end" height={130}
                          tick={{ fill: '#94a3b8', fontSize: 11 }}
                          tickFormatter={key => rpnChart.find(r => r.key === key)?.label || ''} />
                        <YAxis allowDecimals={false} tick={{ fill: '#94a3b8' }} />
                        <Tooltip
                          contentStyle={{ background: '#0f172a', border: '1px solid #475569', color: '#f8fafc', borderRadius: 10 }}
                          labelStyle={{ color: '#f8fafc', fontWeight: 700 }}
                          labelFormatter={key => rpnChart.find(r => r.key === key)?.full || key}
                          formatter={value => [value, 'RPN']}
                        />
                        <ReferenceLine y={FMEA_RULES.rpnLevels[0].min} stroke="#e11d48" strokeDasharray="5 5" />
                        <Bar dataKey="rpn" name="RPN" maxBarSize={48}>
                          {rpnChart.map(r => <Cell key={r.key} fill={r.color} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </section>

            <section className={`${cardClass} overflow-hidden`}>
              <div className="p-4 md:p-5 border-b border-slate-200 dark:border-slate-700">
                <h3 className="text-lg font-bold text-slate-800 dark:text-white">Tabel Prioritas ({items.length} item)</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Urutan: flag S dulu, lalu flag O, lalu RPN tertinggi. Qty NG dan kumulatif terisi bila item terhubung ke jenis defect.
                </p>
              </div>
              {items.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">Belum ada item FMEA dalam cakupan ini.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-[1500px] w-full text-xs text-left text-slate-700 dark:text-slate-300">
                    <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700">
                      <tr>
                        <th className="px-3 py-3 text-center">#</th>
                        <th className="px-3 py-3">FLAG</th>
                        <th className="px-3 py-3">PART / PROSES</th>
                        <th className="px-3 py-3 min-w-[180px]">FAILURE MODE</th>
                        <th className="px-3 py-3">JENIS DEFECT</th>
                        <th className="px-3 py-3 text-right">QTY NG</th>
                        <th className="px-3 py-3 text-right">KUMULATIF</th>
                        <th className="px-3 py-3 text-center">S</th>
                        <th className="px-3 py-3 text-center">O</th>
                        <th className="px-3 py-3 text-center">D</th>
                        <th className="px-3 py-3 text-center">RPN</th>
                        <th className="px-3 py-3 min-w-[200px]">RECOMMENDED ACTION</th>
                        <th className="px-3 py-3">POKA-YOKE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 align-top">
                      {items.map(r => (
                        <tr key={r.itemId} className={r.severityFlag ? 'bg-rose-50/60 dark:bg-rose-950/20' : 'hover:bg-slate-50 dark:hover:bg-slate-700/30'}>
                          <td className="px-3 py-3 text-center font-bold">{r.priorityRank}</td>
                          <td className="px-3 py-3">
                            <div className="flex flex-col items-start gap-1">
                              {r.severityFlag && <Flag className="bg-rose-600" title={`Severity ${r.severity} ≥ ${rules.severityPriority}`}>Prioritas S</Flag>}
                              {r.occurrenceFlag && <Flag className="bg-violet-700" title={`Occurrence ${r.occurrence} > ${rules.occurrenceStrict}`}>Kontrol ketat O</Flag>}
                              {r.paretoCandidate && <Flag className="bg-blue-600" title={`Masuk ${rules.paretoCutoff}% kumulatif Pareto`}>Pareto {rules.paretoCutoff}%</Flag>}
                              {!r.severityFlag && !r.occurrenceFlag && !r.paretoCandidate && <span className="text-slate-400">-</span>}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <Link to={`/fmea/${r.documentId}`} className="font-semibold text-blue-600 dark:text-blue-400 hover:underline">{r.partName?.trim()}</Link>
                            <span className="block text-slate-500">{r.processFunction}</span>
                          </td>
                          <td className="px-3 py-3">{r.potentialFailureMode}</td>
                          <td className="px-3 py-3">{r.defectName || <span className="text-slate-400">Tidak dihubungkan</span>}</td>
                          <td className="px-3 py-3 text-right font-bold tabular-nums">{r.ngQuantity ? r.ngQuantity.toLocaleString('id-ID') : '-'}</td>
                          <td className="px-3 py-3 text-right tabular-nums">{r.cumulativePercentage == null ? '-' : `${r.cumulativePercentage.toFixed(1)}%`}</td>
                          <td className={`px-3 py-3 text-center font-bold ${r.severityFlag ? 'text-rose-600 dark:text-rose-400' : ''}`}>{r.severity}</td>
                          <td className={`px-3 py-3 text-center font-bold ${r.occurrenceFlag ? 'text-violet-700 dark:text-violet-400' : ''}`}>{r.occurrence}</td>
                          <td className="px-3 py-3 text-center font-bold">{r.detection}</td>
                          <td className="px-3 py-3 text-center"><RpnBadge rpn={r.rpn} /></td>
                          <td className="px-3 py-3">{r.recommendedAction || '-'}</td>
                          <td className="px-3 py-3"><PokaYokeCell key={`${r.itemId}|${r.pokaYoke || ''}`} row={r} onSaved={onPokaYokeSaved} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className={`${cardClass} p-5`}>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">Defect Pareto {rules.paretoCutoff}% yang belum ada di FMEA</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Kandidat Pareto tanpa item FMEA yang terhubung pada part yang sama.</p>
              {data.uncoveredDefects.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400">Semua defect kandidat Pareto sudah punya item FMEA.</p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-700/50 text-sm text-slate-700 dark:text-slate-300">
                  {data.uncoveredDefects.map(p => (
                    <li key={`${p.partId}-${p.defectTypeId}`} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <span><strong>{p.partName?.trim()}</strong> · {p.defectName}</span>
                      <span className="tabular-nums text-slate-500">{p.quantity.toLocaleString('id-ID')} pcs · kumulatif {p.cumulativePercentage.toFixed(1)}%</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

export default RiskAnalysis;
