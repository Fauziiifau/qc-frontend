import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-hot-toast';
import { AlertTriangle, ArrowRight, CheckCircle2, X } from 'lucide-react';
import SodSelect from './SodSelect';
import RpnBadge from './RpnBadge';
import { cardClass, inputClass, inputErrorClass, labelClass, primaryButton, secondaryButton } from './formStyles';
import { ACTION_STATUS, isDetectionOnly, previewRpn } from '../../utils/fmeaRules';
import {
  createItemAction, getItemActions, readApiError, suggestRecommendation, updateItemAction,
} from '../../services/fmeaService';

const formatDate = (value) => (value ? new Date(`${String(value).slice(0, 10)}T00:00:00`).toLocaleDateString('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric',
}) : '-');

const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const EMPTY = {
  actionTaken: '', pic: '', targetDate: '', status: 'OPEN', completedDate: '',
  severityAfter: null, occurrenceAfter: null, detectionAfter: null,
};

const DETECTION_NOTE = 'Perbaikan hanya menurunkan Detection (S dan O tetap). Sesuai panduan, perbaikan di Detection kurang dianjurkan karena menambah biaya tanpa menyelesaikan penyebab; utamakan menurunkan Severity atau Occurrence.';

function StatusBadge({ status }) {
  const s = ACTION_STATUS[status] || ACTION_STATUS.OPEN;
  return <span className={`inline-block rounded-md px-2 py-0.5 text-[11px] font-bold text-white ${s.className}`}>{s.label}</span>;
}

/** Perbandingan S/O/D/RPN sebelum dan sesudah tindakan. */
function Comparison({ before, after }) {
  const turun = before.rpn ? Math.round(((before.rpn - after.rpn) / before.rpn) * 100) : 0;
  const cells = [['S', before.severity, after.severity], ['O', before.occurrence, after.occurrence], ['D', before.detection, after.detection]];
  return (
    <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-3">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="font-bold text-slate-600 dark:text-slate-300">RPN</span>
        <RpnBadge rpn={before.rpn} />
        <ArrowRight size={16} className="text-slate-400" />
        <RpnBadge rpn={after.rpn} />
        <span className={`text-xs font-bold ${turun > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-500'}`}>
          {turun > 0 ? `turun ${turun}%` : turun < 0 ? `naik ${Math.abs(turun)}%` : 'tidak berubah'}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
        {cells.map(([k, b, a]) => (
          <span key={k}><strong>{k}</strong> {b} → <strong className={a < b ? 'text-emerald-700 dark:text-emerald-400' : ''}>{a}</strong></span>
        ))}
      </div>
    </div>
  );
}

function DetectionNote() {
  return (
    <p className="mt-2 flex items-start gap-2 rounded-lg border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/30 p-2 text-xs font-semibold text-orange-800 dark:text-orange-300">
      <AlertTriangle size={14} className="mt-0.5 shrink-0" /> {DETECTION_NOTE}
    </p>
  );
}

/**
 * Riwayat dan input tindakan perbaikan untuk satu item FMEA.
 * Tindakan Done dikunci; nilai S/O/D item tidak berubah, hasilnya ditampilkan sebagai perbandingan.
 */
export default function ActionPanel({ item, partId, criteria, onClose, onChanged }) {
  const [actions, setActions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState(null); // tindakan Open/In Progress yang sedang diperbarui
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getItemActions(item.id)
      .then(list => { if (active) { setActions(list || []); setError(''); } })
      .catch(err => { if (active) setError(readApiError(err, 'Gagal memuat riwayat tindakan.').message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [item.id, reloadKey]);

  const before = { severity: item.severity, occurrence: item.occurrence, detection: item.detection, rpn: item.rpn };
  const isDone = form.status === 'DONE';
  const afterRpn = previewRpn(form.severityAfter, form.occurrenceAfter, form.detectionAfter);
  const after = afterRpn ? { severity: form.severityAfter, occurrence: form.occurrenceAfter, detection: form.detectionAfter, rpn: afterRpn } : null;

  const set = (name, value) => {
    setForm(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: undefined }));
  };

  const fillFromItem = () => {
    if (!item.recommendedAction) { toast.error('Item ini belum punya Recommended Action.'); return; }
    set('actionTaken', item.recommendedAction);
  };

  const fillFromLibrary = async () => {
    if (!item.defectTypeId) { toast.error('Hubungkan item ke jenis defect dulu untuk mengambil dari library.'); return; }
    try {
      const s = await suggestRecommendation({ partId, proses: item.processFunction, defectTypeId: item.defectTypeId });
      if (s.matchLevel === 'NONE') toast.error('Tidak ada rekomendasi di library untuk proses dan defect ini.');
      else set('actionTaken', s.tindakanPerbaikan);
    } catch (err) {
      toast.error(readApiError(err, 'Gagal mengambil rekomendasi.').message);
    }
  };

  const startUpdate = (a, status) => {
    setEditingId(a.id);
    setErrors({});
    setForm({
      actionTaken: a.actionTaken, pic: a.pic || '', targetDate: a.targetDate || '', status,
      completedDate: status === 'DONE' ? today() : '', severityAfter: null, occurrenceAfter: null, detectionAfter: null,
    });
  };

  const reset = () => { setEditingId(null); setForm(EMPTY); setErrors({}); };

  const submit = async (event) => {
    event.preventDefault();
    const e = {};
    if (!form.actionTaken.trim()) e.actionTaken = 'Action Taken wajib diisi';
    if (isDone) {
      if (!form.completedDate) e.completedDate = 'Tanggal selesai wajib diisi';
      if (!form.severityAfter) e.severityAfter = 'Severity sesudah wajib dipilih';
      if (!form.occurrenceAfter) e.occurrenceAfter = 'Occurrence sesudah wajib dipilih';
      if (!form.detectionAfter) e.detectionAfter = 'Detection sesudah wajib dipilih';
    }
    if (Object.keys(e).length) { setErrors(e); return; }
    const payload = {
      actionTaken: form.actionTaken.trim(), pic: form.pic.trim() || null, targetDate: form.targetDate || null,
      status: form.status, completedDate: isDone ? form.completedDate : null,
      severityAfter: isDone ? form.severityAfter : null, occurrenceAfter: isDone ? form.occurrenceAfter : null,
      detectionAfter: isDone ? form.detectionAfter : null,
    };
    setSaving(true);
    try {
      if (editingId) await updateItemAction(editingId, payload);
      else await createItemAction(item.id, payload);
      toast.success(isDone ? 'Tindakan selesai dicatat.' : 'Tindakan disimpan.');
      reset();
      setReloadKey(k => k + 1);
      onChanged();
    } catch (err) {
      const { message, fieldErrors } = readApiError(err, 'Gagal menyimpan tindakan.');
      setErrors(fieldErrors);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const cls = (name) => inputClass + (errors[name] ? inputErrorClass : '');
  const err = (name) => errors[name] && <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">{errors[name]}</p>;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-2 md:p-4 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="action-title">
      <div className={`${cardClass} w-full max-w-4xl max-h-[95vh] flex flex-col bg-white dark:bg-slate-800`}>
        <div className="flex items-start justify-between gap-3 px-5 md:px-6 py-4 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h3 id="action-title" className="text-lg font-bold text-slate-800 dark:text-white">Tindakan Perbaikan</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">{item.processFunction} · {item.potentialFailureMode}</p>
            <p className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              Nilai saat ini: S {item.severity} · O {item.occurrence} · D {item.detection} · <RpnBadge rpn={item.rpn} />
            </p>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg" aria-label="Tutup">
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 md:px-6 py-5 space-y-6">
          <section aria-labelledby="riwayat-title">
            <h4 id="riwayat-title" className="text-sm font-bold text-slate-800 dark:text-white mb-3">Riwayat Tindakan</h4>
            {loading ? (
              <p className="text-sm text-slate-500">Memuat riwayat...</p>
            ) : error ? (
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
            ) : actions.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">Belum ada tindakan untuk item ini.</p>
            ) : (
              <ol className="relative border-l-2 border-slate-200 dark:border-slate-700 ml-2 space-y-5">
                {actions.map(a => (
                  <li key={a.id} className="ml-5">
                    <span className={`absolute -left-[9px] mt-1 h-4 w-4 rounded-full border-2 border-white dark:border-slate-800 ${(ACTION_STATUS[a.status] || ACTION_STATUS.OPEN).className}`} />
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={a.status} />
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        Dicatat {formatDate(a.createdAt)} oleh {a.createdBy || '-'}
                        {a.status === 'DONE' && ` · selesai ${formatDate(a.completedDate)}`}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-800 dark:text-slate-100">{a.actionTaken}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">PIC: {a.pic || '-'} · Target: {formatDate(a.targetDate)}</p>
                    {a.status === 'DONE' && (
                      <>
                        <Comparison
                          before={{ severity: a.severityBefore, occurrence: a.occurrenceBefore, detection: a.detectionBefore, rpn: a.rpnBefore }}
                          after={{ severity: a.severityAfter, occurrence: a.occurrenceAfter, detection: a.detectionAfter, rpn: a.rpnAfter }}
                        />
                        {a.detectionOnly && <DetectionNote />}
                      </>
                    )}
                    {a.status !== 'DONE' && editingId !== a.id && (
                      <div className="mt-2 flex gap-3">
                        {a.status === 'OPEN' && (
                          <button type="button" onClick={() => startUpdate(a, 'IN_PROGRESS')} className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">
                            Tandai In Progress
                          </button>
                        )}
                        <button type="button" onClick={() => startUpdate(a, 'DONE')} className="text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">
                          Tandai Done
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </section>

          <form onSubmit={submit} noValidate className="space-y-4 border-t border-slate-200 dark:border-slate-700 pt-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-800 dark:text-white">
                {editingId ? 'Perbarui Status Tindakan' : 'Tambah Tindakan'}
              </h4>
              {editingId && <button type="button" onClick={reset} className="text-xs font-bold text-slate-500 hover:underline">Batal perbarui</button>}
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label htmlFor="act-taken" className={labelClass + ' mb-0'}>Action Taken *</label>
                {!editingId && (
                  <div className="flex gap-3">
                    <button type="button" onClick={fillFromItem} className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">Ambil dari Recommended Action</button>
                    <button type="button" onClick={fillFromLibrary} className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline">Ambil dari library</button>
                  </div>
                )}
              </div>
              <textarea id="act-taken" rows={3} value={form.actionTaken} onChange={e => set('actionTaken', e.target.value)}
                className={cls('actionTaken')} readOnly={Boolean(editingId)} />
              {err('actionTaken')}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label htmlFor="act-pic" className={labelClass}>PIC</label>
                <input id="act-pic" value={form.pic} onChange={e => set('pic', e.target.value)} className={cls('pic')} placeholder="Engineering / Quality" />
                {err('pic')}
              </div>
              <div>
                <label htmlFor="act-target" className={labelClass}>Target Date</label>
                <input id="act-target" type="date" value={form.targetDate} onChange={e => set('targetDate', e.target.value)} className={cls('targetDate')} />
              </div>
              <div>
                <label htmlFor="act-status" className={labelClass}>Status *</label>
                <select id="act-status" value={form.status}
                  onChange={e => { set('status', e.target.value); if (e.target.value === 'DONE' && !form.completedDate) set('completedDate', today()); }}
                  className={cls('status') + ' cursor-pointer'}>
                  <option value="OPEN">Open</option>
                  <option value="IN_PROGRESS">In Progress</option>
                  <option value="DONE">Done</option>
                </select>
                {err('status')}
              </div>
            </div>

            {isDone && (
              <div className="space-y-4 rounded-xl border border-emerald-200 dark:border-emerald-900 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-emerald-800 dark:text-emerald-300">
                  <CheckCircle2 size={16} /> Hasil tindakan (S/O/D sesudah)
                </p>
                <div className="max-w-xs">
                  <label htmlFor="act-completed" className={labelClass}>Tanggal selesai *</label>
                  <input id="act-completed" type="date" value={form.completedDate} onChange={e => set('completedDate', e.target.value)} className={cls('completedDate')} />
                  {err('completedDate')}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                  <SodSelect id="act-severity" type="S" value={form.severityAfter} criteria={criteria} error={errors.severityAfter} onChange={v => set('severityAfter', v)} />
                  <SodSelect id="act-occurrence" type="O" value={form.occurrenceAfter} criteria={criteria} error={errors.occurrenceAfter} onChange={v => set('occurrenceAfter', v)} />
                  <SodSelect id="act-detection" type="D" value={form.detectionAfter} criteria={criteria} error={errors.detectionAfter} onChange={v => set('detectionAfter', v)} />
                </div>
                {after && (
                  <>
                    <Comparison before={before} after={after} />
                    {isDetectionOnly(before, after) && <DetectionNote />}
                  </>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400">Setelah disimpan sebagai Done, tindakan dikunci. Perbaikan lanjutan dicatat sebagai tindakan baru.</p>
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button type="button" onClick={onClose} className={secondaryButton} disabled={saving}>Tutup</button>
              <button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Tindakan'}</button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body,
  );
}
