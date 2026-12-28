import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'react-hot-toast';
import { ChevronLeft, ChevronRight, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import ConfirmDialog from './fmea/ConfirmDialog';
import { cardClass, inputClass, inputErrorClass, labelClass, primaryButton, secondaryButton } from './fmea/formStyles';
import {
  createRecommendation, deleteRecommendation, getRecommendationOptions, readApiError,
  searchRecommendations, updateRecommendation,
} from '../services/fmeaService';
import { getAllParts, getMasterDefects } from '../services/masterDataService';

const PAGE_SIZE = 20;
const EMPTY_FORM = { partId: '', proses: '', defectTypeId: '', penyebab: '', tindakanPerbaikan: '' };

function RecommendationForm({ initial, parts, defects, prosesOptions, onClose, onSaved }) {
  const [form, setForm] = useState(() => (initial ? {
    partId: initial.partId ?? '', proses: initial.proses ?? '', defectTypeId: initial.defectTypeId ?? '',
    penyebab: initial.penyebab ?? '', tindakanPerbaikan: initial.tindakanPerbaikan ?? '',
  } : EMPTY_FORM));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // Baris lama tanpa link ke master (part number / defect tidak ada di DB) tetap mempertahankan teks aslinya.
  const keepPartText = initial && !initial.partId && initial.partNumber;
  const keepDefectText = initial && !initial.defectTypeId && initial.defectName;

  const set = (name, value) => {
    setForm(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: undefined }));
  };

  const submit = async (event) => {
    event.preventDefault();
    const e = {};
    if (!form.proses.trim()) e.proses = 'Proses wajib diisi';
    if (!form.defectTypeId && !keepDefectText) e.defectTypeId = 'Jenis defect wajib dipilih';
    if (!form.penyebab.trim()) e.penyebab = 'Penyebab wajib diisi';
    if (!form.tindakanPerbaikan.trim()) e.tindakanPerbaikan = 'Tindakan perbaikan wajib diisi';
    if (Object.keys(e).length) { setErrors(e); return; }
    const payload = {
      partId: form.partId === '' ? null : Number(form.partId),
      partNumber: form.partId === '' && keepPartText ? initial.partNumber : null,
      partName: form.partId === '' && keepPartText ? initial.partName : null,
      proses: form.proses.trim(),
      defectTypeId: form.defectTypeId === '' ? null : Number(form.defectTypeId),
      defectName: form.defectTypeId === '' && keepDefectText ? initial.defectName : null,
      penyebab: form.penyebab.trim(),
      tindakanPerbaikan: form.tindakanPerbaikan.trim(),
    };
    setSaving(true);
    try {
      if (initial) await updateRecommendation(initial.id, payload);
      else await createRecommendation(payload);
      toast.success(initial ? 'Rekomendasi diperbarui. Berlaku untuk item FMEA berikutnya.' : 'Rekomendasi ditambahkan.');
      onSaved();
    } catch (err) {
      const { message, fieldErrors } = readApiError(err, 'Gagal menyimpan rekomendasi.');
      setErrors(fieldErrors);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const cls = (name) => inputClass + (errors[name] ? inputErrorClass : '');
  const err = (name) => errors[name] && <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">{errors[name]}</p>;

  // Portal ke body supaya tidak tertutup navbar (konten Layout berada di stacking context z-10).
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="rec-form-title">
      <form onSubmit={submit} noValidate className={`${cardClass} w-full max-w-2xl max-h-[95vh] flex flex-col bg-white dark:bg-slate-800`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-700">
          <h3 id="rec-form-title" className="text-lg font-bold text-slate-800 dark:text-white">
            {initial ? 'Edit Rekomendasi Perbaikan' : 'Tambah Rekomendasi Perbaikan'}
          </h3>
          <button type="button" onClick={onClose} className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg" aria-label="Tutup">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="rec-part" className={labelClass}>Part (opsional)</label>
            <select id="rec-part" value={form.partId} onChange={e => set('partId', e.target.value)} className={cls('partId') + ' cursor-pointer'}>
              <option value="">{keepPartText ? `Tetap: ${initial.partName} (${initial.partNumber})` : 'Semua part (umum)'}</option>
              {parts.map(p => <option key={p.id} value={p.id}>{p.partName} ({p.partNumber})</option>)}
            </select>
            {err('partId')}
          </div>
          <div>
            <label htmlFor="rec-proses" className={labelClass}>Proses *</label>
            <input id="rec-proses" list="rec-proses-list" value={form.proses} onChange={e => set('proses', e.target.value)}
              className={cls('proses')} placeholder="Bending" />
            <datalist id="rec-proses-list">{prosesOptions.map(p => <option key={p} value={p} />)}</datalist>
            {err('proses')}
          </div>
          <div>
            <label htmlFor="rec-defect" className={labelClass}>Jenis Defect *</label>
            <select id="rec-defect" value={form.defectTypeId} onChange={e => set('defectTypeId', e.target.value)}
              className={cls('defectTypeId') + ' cursor-pointer'}>
              <option value="">{keepDefectText ? `Tetap: ${initial.defectName}` : 'Pilih jenis defect'}</option>
              {defects.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            {err('defectTypeId')}
          </div>
          <div className="md:col-span-2">
            <label htmlFor="rec-penyebab" className={labelClass}>Penyebab *</label>
            <textarea id="rec-penyebab" rows={3} value={form.penyebab} onChange={e => set('penyebab', e.target.value)} className={cls('penyebab')} />
            {err('penyebab')}
          </div>
          <div className="md:col-span-2">
            <label htmlFor="rec-tindakan" className={labelClass}>Tindakan Perbaikan *</label>
            <textarea id="rec-tindakan" rows={3} value={form.tindakanPerbaikan} onChange={e => set('tindakanPerbaikan', e.target.value)} className={cls('tindakanPerbaikan')} />
            {err('tindakanPerbaikan')}
          </div>
          <p className="md:col-span-2 text-xs text-slate-500 dark:text-slate-400">
            Perubahan hanya berlaku untuk item FMEA berikutnya. Item yang sudah tersimpan tidak ikut berubah.
          </p>
        </div>
        <div className="flex justify-end gap-3 px-6 py-4 border-t border-slate-200 dark:border-slate-700">
          <button type="button" onClick={onClose} className={secondaryButton} disabled={saving}>Batal</button>
          <button type="submit" className={primaryButton} disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </form>
    </div>,
    document.body,
  );
}

/** Tab Master Data: library penyebab dan tindakan perbaikan per part, proses, dan jenis defect. */
export default function RepairRecommendationPanel() {
  const isAdmin = localStorage.getItem('user_role') === 'ADMIN';
  const [filters, setFilters] = useState({ q: '', partNumber: '', proses: '', defect: '' });
  const [query, setQuery] = useState({ q: '', partNumber: '', proses: '', defect: '' });
  const [page, setPage] = useState(0);
  const [data, setData] = useState({ content: [], totalElements: 0, totalPages: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [options, setOptions] = useState({ parts: [], proses: [], defects: [] });
  const [refs, setRefs] = useState({ parts: [], defects: [] });
  const [formState, setFormState] = useState(null); // { initial } atau null
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([getRecommendationOptions(), getAllParts(), getMasterDefects()])
      .then(([opts, parts, defects]) => {
        if (!active) return;
        setOptions(opts);
        setRefs({ parts: parts || [], defects: defects || [] });
      })
      .catch(() => { if (active) toast.error('Gagal memuat pilihan filter.'); });
    return () => { active = false; };
  }, [reloadKey]);

  // Pencarian teks ditunda sebentar supaya tidak memanggil server di setiap ketikan.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(prev => (prev.q === filters.q && prev.partNumber === filters.partNumber
        && prev.proses === filters.proses && prev.defect === filters.defect ? prev : { ...filters }));
      setPage(p => (p === 0 ? p : 0));
    }, 350);
    return () => clearTimeout(timer);
  }, [filters]);

  useEffect(() => {
    let active = true;
    const params = Object.fromEntries(Object.entries({ ...query, page, size: PAGE_SIZE }).filter(([, v]) => v !== ''));
    searchRecommendations(params)
      .then(result => { if (active) { setData(result); setError(''); } })
      .catch(err => { if (active) setError(readApiError(err, 'Gagal memuat rekomendasi perbaikan.').message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [query, page, reloadKey]);

  const setFilter = (name, value) => setFilters(prev => ({ ...prev, [name]: value }));
  const reload = () => { setLoading(true); setReloadKey(k => k + 1); };

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteRecommendation(toDelete.id);
      toast.success('Rekomendasi dihapus.');
      setToDelete(null);
      reload();
    } catch (err) {
      toast.error(readApiError(err, 'Gagal menghapus rekomendasi.').message);
    } finally {
      setDeleting(false);
    }
  };

  const selectCls = inputClass + ' cursor-pointer';

  return (
    <div className="space-y-4">
      <div className={`${cardClass} p-4 md:p-5 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white">Rekomendasi Perbaikan</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dipakai untuk mengisi otomatis Potential Cause dan Recommended Action di item FMEA.
            </p>
          </div>
          <button type="button" onClick={() => setFormState({ initial: null })} className={primaryButton}>
            <Plus size={18} /> Tambah Rekomendasi
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input value={filters.q} onChange={e => setFilter('q', e.target.value)} placeholder="Cari kata kunci"
              aria-label="Cari rekomendasi" className={`${inputClass} pl-9`} />
          </div>
          <select value={filters.partNumber} onChange={e => setFilter('partNumber', e.target.value)} className={selectCls} aria-label="Filter part">
            <option value="">Semua part</option>
            {options.parts.map(p => <option key={`${p.partNumber}|${p.partName}`} value={p.partNumber}>{p.partName} ({p.partNumber})</option>)}
          </select>
          <select value={filters.proses} onChange={e => setFilter('proses', e.target.value)} className={selectCls} aria-label="Filter proses">
            <option value="">Semua proses</option>
            {options.proses.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
          <select value={filters.defect} onChange={e => setFilter('defect', e.target.value)} className={selectCls} aria-label="Filter jenis defect">
            <option value="">Semua jenis defect</option>
            {options.defects.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
      </div>

      <div className={`${cardClass} overflow-hidden`}>
        {loading ? (
          <div className="p-10 text-center text-sm text-slate-500">Memuat rekomendasi...</div>
        ) : error ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
            <button onClick={reload} className="text-sm font-bold text-blue-600 hover:underline">Coba lagi</button>
          </div>
        ) : data.content.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">Tidak ada rekomendasi yang cocok dengan filter.</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="px-4 py-3 min-w-[200px]">PART</th>
                    <th className="px-4 py-3">PROSES</th>
                    <th className="px-4 py-3 whitespace-nowrap">JENIS DEFECT</th>
                    <th className="px-4 py-3 min-w-[220px]">PENYEBAB</th>
                    <th className="px-4 py-3 min-w-[260px]">TINDAKAN PERBAIKAN</th>
                    <th className="px-4 py-3 text-center">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 text-slate-700 dark:text-slate-300 align-top">
                  {data.content.map(r => (
                    <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <td className="px-4 py-3">
                        <span className="font-semibold">{r.partName || 'Umum'}</span>
                        {r.partNumber && <span className="block text-xs text-slate-500">{r.partNumber}</span>}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">{r.proses}</td>
                      <td className="px-4 py-3">{r.defectName}</td>
                      <td className="px-4 py-3">{r.penyebab}</td>
                      <td className="px-4 py-3">{r.tindakanPerbaikan}</td>
                      <td className="px-4 py-3 whitespace-nowrap text-center">
                        <button type="button" onClick={() => setFormState({ initial: r })} aria-label="Edit rekomendasi"
                          className="p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg">
                          <Pencil size={16} />
                        </button>
                        {isAdmin && (
                          <button type="button" onClick={() => setToDelete(r)} aria-label="Hapus rekomendasi"
                            className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg">
                            <Trash2 size={16} />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 dark:border-slate-700 text-sm text-slate-600 dark:text-slate-300">
              <span>{data.totalElements} rekomendasi · halaman {page + 1} dari {Math.max(data.totalPages, 1)}</span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPage(p => p - 1)} disabled={page === 0} className={secondaryButton + ' px-3 py-2'} aria-label="Halaman sebelumnya">
                  <ChevronLeft size={16} />
                </button>
                <button type="button" onClick={() => setPage(p => p + 1)} disabled={page + 1 >= data.totalPages} className={secondaryButton + ' px-3 py-2'} aria-label="Halaman berikutnya">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {formState && (
        <RecommendationForm
          key={formState.initial?.id ?? 'baru'}
          initial={formState.initial}
          parts={refs.parts}
          defects={refs.defects}
          prosesOptions={options.proses}
          onClose={() => setFormState(null)}
          onSaved={() => { setFormState(null); reload(); }}
        />
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Hapus Rekomendasi"
        message={toDelete ? `Rekomendasi ${toDelete.proses} / ${toDelete.defectName}${toDelete.partName ? ` untuk ${toDelete.partName}` : ''} akan dihapus.` : ''}
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
