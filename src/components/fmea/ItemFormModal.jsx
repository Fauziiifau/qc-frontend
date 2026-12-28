import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-hot-toast';
import { Sparkles, X } from 'lucide-react';
import SodSelect from './SodSelect';
import RpnBadge from './RpnBadge';
import { cardClass, inputClass, inputErrorClass, labelClass, primaryButton, secondaryButton } from './formStyles';
import { MATCH_LABEL, previewRpn } from '../../utils/fmeaRules';
import { createFmeaItem, readApiError, suggestRecommendation, updateFmeaItem } from '../../services/fmeaService';

const EMPTY = {
  sortOrder: '', processFunction: '', defectTypeId: '', requirement: '', potentialFailureMode: '',
  potentialEffect: '', severity: null, classification: '', potentialCause: '', controlPreventive: '',
  occurrence: null, controlDetection: '', detection: null, recommendedAction: '', responsibility: '',
  targetDate: '', pokaYoke: '',
};

const fromItem = (item) => {
  if (!item) return EMPTY;
  const form = { ...EMPTY };
  Object.keys(EMPTY).forEach(key => { form[key] = item[key] ?? EMPTY[key]; });
  return form;
};

const toPayload = (form) => {
  const text = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());
  return {
    ...Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === 'string' ? text(v) : v])),
    sortOrder: form.sortOrder === '' ? null : Number(form.sortOrder),
    defectTypeId: form.defectTypeId === '' ? null : Number(form.defectTypeId),
    targetDate: text(form.targetDate),
  };
};

const validate = (form) => {
  const errors = {};
  if (!form.processFunction.trim()) errors.processFunction = 'Process Function wajib diisi';
  if (!form.potentialFailureMode.trim()) errors.potentialFailureMode = 'Potential Failure Mode wajib diisi';
  if (!form.severity) errors.severity = 'Severity wajib dipilih';
  if (!form.occurrence) errors.occurrence = 'Occurrence wajib dipilih';
  if (!form.detection) errors.detection = 'Detection wajib dipilih';
  return errors;
};

function Field({ label, name, error, children, hint }) {
  return (
    <div>
      <label htmlFor={`fmea-${name}`} className={labelClass}>{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-slate-400">{hint}</p>}
      {error && <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">{error}</p>}
    </div>
  );
}

/**
 * Form tambah / edit satu baris item FMEA.
 * Potential Cause dan Recommended Action diisi otomatis dari library rekomendasi
 * saat proses + jenis defect dipilih, tanpa menimpa teks yang sudah diubah user.
 */
export default function ItemFormModal({ documentId, partId, item, criteria, defects, prosesOptions, onClose, onSaved }) {
  const [form, setForm] = useState(() => fromItem(item));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const [suggesting, setSuggesting] = useState(false);
  // Nilai terakhir yang diisi otomatis; field yang masih sama dengan ini boleh ditimpa lagi.
  const lastAutoFill = useRef({ potentialCause: null, recommendedAction: null });

  const setField = (name, value) => {
    setForm(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: undefined }));
  };

  const proses = form.processFunction;
  const defectTypeId = form.defectTypeId;

  useEffect(() => {
    if (!proses.trim() || !defectTypeId) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      setSuggesting(true);
      suggestRecommendation({ partId, proses, defectTypeId })
        .then(result => {
          if (!active) return;
          setSuggestion(result);
          if (result.matchLevel === 'NONE') return;
          setForm(prev => {
            const next = { ...prev };
            ['potentialCause', 'recommendedAction'].forEach(key => {
              const value = key === 'potentialCause' ? result.penyebab : result.tindakanPerbaikan;
              const current = (prev[key] || '').trim();
              if (!current || current === lastAutoFill.current[key]) {
                next[key] = value;
                lastAutoFill.current[key] = value;
              }
            });
            return next;
          });
        })
        .catch(() => { if (active) setSuggestion(null); })
        .finally(() => { if (active) setSuggesting(false); });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [partId, proses, defectTypeId]);

  const hasSuggestion = suggestion && suggestion.matchLevel !== 'NONE' && proses.trim() && defectTypeId;
  const differsFromSuggestion = hasSuggestion && (
    (form.potentialCause || '').trim() !== suggestion.penyebab ||
    (form.recommendedAction || '').trim() !== suggestion.tindakanPerbaikan);

  const applySuggestion = () => {
    lastAutoFill.current = { potentialCause: suggestion.penyebab, recommendedAction: suggestion.tindakanPerbaikan };
    setForm(prev => ({ ...prev, potentialCause: suggestion.penyebab, recommendedAction: suggestion.tindakanPerbaikan }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const clientErrors = validate(form);
    if (Object.keys(clientErrors).length) {
      setErrors(clientErrors);
      toast.error('Lengkapi field yang wajib diisi.');
      return;
    }
    setSaving(true);
    try {
      const payload = toPayload(form);
      const saved = item ? await updateFmeaItem(item.id, payload) : await createFmeaItem(documentId, payload);
      toast.success(item ? 'Item FMEA diperbarui.' : 'Item FMEA ditambahkan.');
      onSaved(saved);
    } catch (error) {
      const { message, fieldErrors } = readApiError(error, 'Gagal menyimpan item FMEA.');
      setErrors(fieldErrors);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const rpn = previewRpn(form.severity, form.occurrence, form.detection);
  const cls = (name) => inputClass + (errors[name] ? inputErrorClass : '');
  const showSuggestionInfo = proses.trim() && defectTypeId;

  // Portal ke body supaya tidak tertutup navbar (konten Layout berada di stacking context z-10).
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start md:items-center justify-center p-2 md:p-4 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="fmea-item-title">
      <form onSubmit={submit} noValidate className={`${cardClass} w-full max-w-5xl max-h-[95vh] flex flex-col bg-white dark:bg-slate-800`}>
        <div className="flex items-center justify-between gap-3 px-5 md:px-6 py-4 border-b border-slate-200 dark:border-slate-700">
          <div>
            <h3 id="fmea-item-title" className="text-lg font-bold text-slate-800 dark:text-white">
              {item ? 'Edit Item FMEA' : 'Tambah Item FMEA'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">RPN dihitung otomatis dari S × O × D.</p>
          </div>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg" aria-label="Tutup">
            <X size={20} />
          </button>
        </div>

        <div className="overflow-y-auto px-5 md:px-6 py-5 space-y-6">
          {item?.validationStatus === 'VALIDATED' && (
            <p className="rounded-xl border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/30 px-4 py-3 text-sm font-semibold text-orange-800 dark:text-orange-300">
              Item ini sudah divalidasi. Menyimpan perubahan akan mengembalikan status ke Draft dan perlu divalidasi ulang.
            </p>
          )}
          <section className="grid grid-cols-1 md:grid-cols-6 gap-4">
            <div className="md:col-span-1">
              <Field label="No" name="sortOrder" error={errors.sortOrder}>
                <input id="fmea-sortOrder" type="number" min="1" value={form.sortOrder}
                  onChange={e => setField('sortOrder', e.target.value)} className={cls('sortOrder')} placeholder="Auto" />
              </Field>
            </div>
            <div className="md:col-span-3">
              <Field label="Process Function *" name="processFunction" error={errors.processFunction}
                hint="Ketik bebas atau pilih dari daftar proses di library rekomendasi.">
                <input id="fmea-processFunction" list="fmea-proses-list" value={form.processFunction}
                  onChange={e => setField('processFunction', e.target.value)} className={cls('processFunction')}
                  placeholder="Bending" />
                <datalist id="fmea-proses-list">
                  {prosesOptions.map(p => <option key={p} value={p} />)}
                </datalist>
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Jenis Defect (data NG)" name="defectTypeId" error={errors.defectTypeId}>
                <select id="fmea-defectTypeId" value={form.defectTypeId ?? ''}
                  onChange={e => setField('defectTypeId', e.target.value)} className={cls('defectTypeId') + ' cursor-pointer'}>
                  <option value="">Tidak dihubungkan</option>
                  {defects.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </Field>
            </div>
            <div className="md:col-span-3">
              <Field label="Requirement" name="requirement" error={errors.requirement}>
                <textarea id="fmea-requirement" rows={2} value={form.requirement}
                  onChange={e => setField('requirement', e.target.value)} className={cls('requirement')} />
              </Field>
            </div>
            <div className="md:col-span-3">
              <Field label="Potential Failure Mode *" name="potentialFailureMode" error={errors.potentialFailureMode}>
                <textarea id="fmea-potentialFailureMode" rows={2} value={form.potentialFailureMode}
                  onChange={e => setField('potentialFailureMode', e.target.value)} className={cls('potentialFailureMode')} />
              </Field>
            </div>
            <div className="md:col-span-4">
              <Field label="Potential Effect of Failure" name="potentialEffect" error={errors.potentialEffect}>
                <textarea id="fmea-potentialEffect" rows={2} value={form.potentialEffect}
                  onChange={e => setField('potentialEffect', e.target.value)} className={cls('potentialEffect')} />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Classification" name="classification" error={errors.classification} hint="Contoh: ~ atau Q">
                <input id="fmea-classification" value={form.classification}
                  onChange={e => setField('classification', e.target.value)} className={cls('classification')} />
              </Field>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <SodSelect id="fmea-severity" type="S" value={form.severity} criteria={criteria} error={errors.severity}
              onChange={v => setField('severity', v)} />
            <SodSelect id="fmea-occurrence" type="O" value={form.occurrence} criteria={criteria} error={errors.occurrence}
              onChange={v => setField('occurrence', v)} />
            <SodSelect id="fmea-detection" type="D" value={form.detection} criteria={criteria} error={errors.detection}
              onChange={v => setField('detection', v)} />
            <div className="md:col-span-3 flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
              <span className="font-bold">RPN:</span>
              {rpn ? <RpnBadge rpn={rpn} showLabel /> : <span className="text-slate-400">Pilih S, O, dan D</span>}
            </div>
          </section>

          <section className="space-y-4">
            {showSuggestionInfo && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-sm">
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Sparkles size={16} className="text-blue-600 dark:text-blue-400" />
                  {suggesting ? 'Mencari rekomendasi...' : hasSuggestion
                    ? <span>Rekomendasi dari library: <strong>{MATCH_LABEL[suggestion.matchLevel]}</strong></span>
                    : 'Tidak ada rekomendasi untuk proses dan jenis defect ini. Isi manual.'}
                </div>
                {!suggesting && differsFromSuggestion && (
                  <button type="button" onClick={applySuggestion} className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline">
                    Pakai rekomendasi
                  </button>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Potential Causes of Failure" name="potentialCause" error={errors.potentialCause}>
                <textarea id="fmea-potentialCause" rows={3} value={form.potentialCause}
                  onChange={e => setField('potentialCause', e.target.value)} className={cls('potentialCause')} />
              </Field>
              <Field label="Recommended Action" name="recommendedAction" error={errors.recommendedAction}>
                <textarea id="fmea-recommendedAction" rows={3} value={form.recommendedAction}
                  onChange={e => setField('recommendedAction', e.target.value)} className={cls('recommendedAction')} />
              </Field>
              <Field label="Current Process Control - Preventive" name="controlPreventive" error={errors.controlPreventive}>
                <textarea id="fmea-controlPreventive" rows={2} value={form.controlPreventive}
                  onChange={e => setField('controlPreventive', e.target.value)} className={cls('controlPreventive')} />
              </Field>
              <Field label="Current Process Control - Deteksi" name="controlDetection" error={errors.controlDetection}>
                <textarea id="fmea-controlDetection" rows={2} value={form.controlDetection}
                  onChange={e => setField('controlDetection', e.target.value)} className={cls('controlDetection')} />
              </Field>
            </div>
          </section>

          <section className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-2">
              <Field label="Responsibility" name="responsibility" error={errors.responsibility}>
                <input id="fmea-responsibility" value={form.responsibility}
                  onChange={e => setField('responsibility', e.target.value)} className={cls('responsibility')} placeholder="Engineering / Quality / PPIC" />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Target Completion Date" name="targetDate" error={errors.targetDate}>
                <input id="fmea-targetDate" type="date" value={form.targetDate}
                  onChange={e => setField('targetDate', e.target.value)} className={cls('targetDate')} />
              </Field>
            </div>
            <div className="md:col-span-4">
              <Field label="Poka-Yoke" name="pokaYoke" error={errors.pokaYoke}
                hint="Alat atau cara pencegahan salah proses untuk failure mode ini, misalnya jig, sensor, stopper.">
                <textarea id="fmea-pokaYoke" rows={2} value={form.pokaYoke}
                  onChange={e => setField('pokaYoke', e.target.value)} className={cls('pokaYoke')} />
              </Field>
            </div>
          </section>
        </div>

        <div className="flex justify-end gap-3 px-5 md:px-6 py-4 border-t border-slate-200 dark:border-slate-700">
          <button type="button" onClick={onClose} className={secondaryButton} disabled={saving}>Batal</button>
          <button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Item'}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}
