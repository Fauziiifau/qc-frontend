import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { AlertTriangle, ArrowLeft, BadgeCheck, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react';
import RpnBadge from '../components/fmea/RpnBadge';
import ConfirmDialog from '../components/fmea/ConfirmDialog';
import ItemFormModal from '../components/fmea/ItemFormModal';
import ActionPanel from '../components/fmea/ActionPanel';
import { cardClass, inputClass, inputErrorClass, labelClass, primaryButton } from '../components/fmea/formStyles';
import {
  checkFmeaNumber, createFmeaDocument, deleteFmeaItem, getFmeaCriteria, getFmeaDocument,
  getRecommendationOptions, readApiError, updateFmeaDocument, validateFmeaItem,
} from '../services/fmeaService';
import { getAllParts, getMasterDefects } from '../services/masterDataService';
import { FMEA_RULES, VALIDATION_LABEL } from '../utils/fmeaRules';

const EMPTY_HEADER = {
  fmeaNumber: '', partId: '', processResponsibility: '', keyDate: '', modelYears: '', customer: '',
  preparedBy: '', coreTeam: '', fmeaDate: '', revision: '0',
};

const headerFrom = (doc) => {
  const h = { ...EMPTY_HEADER };
  Object.keys(EMPTY_HEADER).forEach(k => { h[k] = doc?.[k] ?? EMPTY_HEADER[k]; });
  return h;
};

const headerPayload = (h) => {
  const text = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());
  return {
    fmeaNumber: text(h.fmeaNumber), partId: h.partId === '' ? null : Number(h.partId),
    processResponsibility: text(h.processResponsibility), keyDate: text(h.keyDate), modelYears: text(h.modelYears),
    customer: text(h.customer), preparedBy: text(h.preparedBy), coreTeam: text(h.coreTeam),
    fmeaDate: text(h.fmeaDate), revision: text(h.revision),
  };
};

const formatDate = (value) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric',
}) : '');

const TH = 'px-3 py-2 border border-slate-200 dark:border-slate-700 text-center align-middle';
const TD = 'px-3 py-2 border border-slate-200 dark:border-slate-700 align-top';

function FmeaDocumentPage({ id }) {
  const isNew = !id;
  const navigate = useNavigate();
  const isAdmin = localStorage.getItem('user_role') === 'ADMIN';

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [doc, setDoc] = useState(null);
  const [header, setHeader] = useState(EMPTY_HEADER);
  const [headerErrors, setHeaderErrors] = useState({});
  const [savingHeader, setSavingHeader] = useState(false);
  const [numberCheck, setNumberCheck] = useState(null);
  const [refs, setRefs] = useState({ criteria: [], parts: [], defects: [], proses: [] });
  const [modal, setModal] = useState(null); // { item } untuk edit, { item: null } untuk tambah
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [actionItem, setActionItem] = useState(null); // item yang panel tindakannya sedang dibuka
  const [toValidate, setToValidate] = useState(null);
  const [validating, setValidating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      getFmeaCriteria(), getAllParts(), getMasterDefects(), getRecommendationOptions(),
      isNew ? Promise.resolve(null) : getFmeaDocument(id),
    ])
      .then(([criteria, parts, defects, options, document]) => {
        if (!active) return;
        setRefs({ criteria, parts: parts || [], defects: defects || [], proses: options?.proses || [] });
        setDoc(document);
        setHeader(headerFrom(document));
        setLoadError('');
        setNotFound(false);
      })
      .catch(err => {
        if (!active) return;
        if (err?.response?.status === 404) setNotFound(true);
        else setLoadError(readApiError(err, 'Gagal memuat data FMEA.').message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, isNew, reloadKey]);

  // Peringatan bila No. FMEA sudah dipakai dokumen lain (tetap boleh disimpan).
  const fmeaNumber = header.fmeaNumber;
  useEffect(() => {
    const number = fmeaNumber.trim();
    if (!number) return undefined;
    let active = true;
    const timer = setTimeout(() => {
      checkFmeaNumber(number, doc?.id)
        .then(result => { if (active) setNumberCheck({ number, ...result }); })
        .catch(() => { if (active) setNumberCheck(null); });
    }, 400);
    return () => { active = false; clearTimeout(timer); };
  }, [fmeaNumber, doc?.id]);

  const selectedPart = useMemo(
    () => refs.parts.find(p => String(p.id) === String(header.partId)) || null, [refs.parts, header.partId]);
  const items = doc?.items || [];

  const setHeaderField = (name, value) => {
    setHeader(prev => ({ ...prev, [name]: value }));
    if (headerErrors[name]) setHeaderErrors(prev => ({ ...prev, [name]: undefined }));
  };

  const saveHeader = async (event) => {
    event.preventDefault();
    const errors = {};
    if (!header.fmeaNumber.trim()) errors.fmeaNumber = 'No. FMEA wajib diisi';
    if (!header.partId) errors.partId = 'Item (part) wajib dipilih';
    if (Object.keys(errors).length) {
      setHeaderErrors(errors);
      toast.error('Lengkapi field yang wajib diisi.');
      return;
    }
    setSavingHeader(true);
    try {
      if (isNew) {
        const created = await createFmeaDocument(headerPayload(header));
        toast.success('Dokumen FMEA dibuat. Silakan tambah item.');
        navigate(`/fmea/${created.id}`, { replace: true });
      } else {
        const updated = await updateFmeaDocument(doc.id, headerPayload(header));
        setDoc(updated);
        setHeader(headerFrom(updated));
        toast.success('Header dokumen disimpan.');
      }
    } catch (err) {
      const { message, fieldErrors } = readApiError(err, 'Gagal menyimpan dokumen FMEA.');
      setHeaderErrors(fieldErrors);
      toast.error(message);
    } finally {
      setSavingHeader(false);
    }
  };

  const onItemSaved = () => {
    setModal(null);
    setReloadKey(k => k + 1);
  };

  const confirmValidate = async () => {
    setValidating(true);
    try {
      await validateFmeaItem(toValidate.id);
      toast.success('Item divalidasi.');
      setToValidate(null);
      setReloadKey(k => k + 1);
    } catch (err) {
      toast.error(readApiError(err, 'Gagal memvalidasi item.').message);
    } finally {
      setValidating(false);
    }
  };

  const confirmDeleteItem = async () => {
    setDeleting(true);
    try {
      await deleteFmeaItem(toDelete.id);
      toast.success('Item FMEA dihapus.');
      setToDelete(null);
      setReloadKey(k => k + 1);
    } catch (err) {
      toast.error(readApiError(err, 'Gagal menghapus item.').message);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return <div className="flex h-[60vh] items-center justify-center text-slate-500">Memuat dokumen FMEA...</div>;
  }
  if (notFound) {
    return (
      <div className="max-w-xl mx-auto mt-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-800 dark:text-white">Dokumen FMEA tidak ditemukan</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Dokumen mungkin sudah dihapus atau alamatnya salah.</p>
        <Link to="/fmea" className={primaryButton}>Kembali ke daftar</Link>
      </div>
    );
  }
  if (loadError) {
    return (
      <div className="max-w-xl mx-auto mt-16 text-center space-y-3">
        <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{loadError}</p>
        <button onClick={() => { setLoading(true); setReloadKey(k => k + 1); }} className="text-sm font-bold text-blue-600 hover:underline">Coba lagi</button>
      </div>
    );
  }

  const fieldCls = (name) => inputClass + (headerErrors[name] ? inputErrorClass : '');
  const errorText = (name) => headerErrors[name] && (
    <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">{headerErrors[name]}</p>);
  const showNumberWarning = numberCheck?.used && numberCheck.number === header.fmeaNumber.trim();

  return (
    <div className="p-2 md:p-6 transition-colors duration-300">
      <div className="max-w-[1600px] mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Link to="/fmea" className="p-2 rounded-lg text-slate-500 hover:bg-white dark:hover:bg-slate-800" aria-label="Kembali ke daftar FMEA">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">
              {isNew ? 'Dokumen FMEA Baru' : `${doc.fmeaNumber} · ${doc.partName}`}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">Potential Failure Mode and Effects Analysis (Proses FMEA)</p>
          </div>
        </div>

        <form onSubmit={saveHeader} noValidate className={`${cardClass} p-5 md:p-6 space-y-5`}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label htmlFor="h-partId" className={labelClass}>Item (Part) *</label>
              <select id="h-partId" value={header.partId} onChange={e => setHeaderField('partId', e.target.value)}
                className={fieldCls('partId') + ' cursor-pointer'}>
                <option value="">Pilih part</option>
                {refs.parts.map(p => <option key={p.id} value={p.id}>{p.partName} ({p.partNumber})</option>)}
              </select>
              {errorText('partId')}
            </div>
            <div>
              <label htmlFor="h-itemNumber" className={labelClass}>Item Number</label>
              <input id="h-itemNumber" value={selectedPart?.partNumber?.trim() || ''} readOnly
                className={inputClass + ' opacity-70 cursor-not-allowed'} placeholder="Terisi dari part" />
            </div>
            <div>
              <label htmlFor="h-fmeaNumber" className={labelClass}>No. FMEA *</label>
              <input id="h-fmeaNumber" value={header.fmeaNumber} onChange={e => setHeaderField('fmeaNumber', e.target.value)}
                className={fieldCls('fmeaNumber')} placeholder="FMEA/CNC/001" />
              {errorText('fmeaNumber')}
              {showNumberWarning && (
                <p className="mt-1 flex items-start gap-1 text-xs font-semibold text-orange-700 dark:text-orange-400">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  Nomor ini sudah dipakai {numberCheck.count} dokumen lain ({numberCheck.usedBy.join(', ')}). Tetap bisa disimpan.
                </p>
              )}
            </div>
            <div>
              <label htmlFor="h-processResponsibility" className={labelClass}>Process Responsibility</label>
              <input id="h-processResponsibility" value={header.processResponsibility}
                onChange={e => setHeaderField('processResponsibility', e.target.value)} className={fieldCls('processResponsibility')} />
              {errorText('processResponsibility')}
            </div>
            <div>
              <label htmlFor="h-keyDate" className={labelClass}>Key Date</label>
              <input id="h-keyDate" type="date" value={header.keyDate} onChange={e => setHeaderField('keyDate', e.target.value)}
                className={fieldCls('keyDate')} />
            </div>
            <div>
              <label htmlFor="h-preparedBy" className={labelClass}>Prepared by</label>
              <input id="h-preparedBy" value={header.preparedBy} onChange={e => setHeaderField('preparedBy', e.target.value)}
                className={fieldCls('preparedBy')} placeholder="Team FMEA" />
              {errorText('preparedBy')}
            </div>
            <div>
              <label htmlFor="h-modelYears" className={labelClass}>Model Years</label>
              <input id="h-modelYears" value={header.modelYears} onChange={e => setHeaderField('modelYears', e.target.value)}
                className={fieldCls('modelYears')} placeholder="K59" />
              {errorText('modelYears')}
            </div>
            <div>
              <label htmlFor="h-customer" className={labelClass}>Customer</label>
              <input id="h-customer" value={header.customer} onChange={e => setHeaderField('customer', e.target.value)}
                className={fieldCls('customer')} />
              {errorText('customer')}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="h-fmeaDate" className={labelClass}>FMEA Date</label>
                <input id="h-fmeaDate" type="date" value={header.fmeaDate} onChange={e => setHeaderField('fmeaDate', e.target.value)}
                  className={fieldCls('fmeaDate')} />
              </div>
              <div>
                <label htmlFor="h-revision" className={labelClass}>Rev</label>
                <input id="h-revision" value={header.revision} onChange={e => setHeaderField('revision', e.target.value)}
                  className={fieldCls('revision')} />
                {errorText('revision')}
              </div>
            </div>
            <div className="md:col-span-3">
              <label htmlFor="h-coreTeam" className={labelClass}>Core Team</label>
              <input id="h-coreTeam" value={header.coreTeam} onChange={e => setHeaderField('coreTeam', e.target.value)}
                className={fieldCls('coreTeam')} placeholder="Engineering, Quality Assurance" />
              {errorText('coreTeam')}
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" className={primaryButton} disabled={savingHeader}>
              {savingHeader ? 'Menyimpan...' : isNew ? 'Simpan & Lanjut Isi Item' : 'Simpan Header'}
            </button>
          </div>
        </form>

        {!isNew && (
          <section className={`${cardClass} overflow-hidden`}>
            <div className="p-4 md:p-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700">
              <div>
                <h2 className="text-lg font-bold text-slate-800 dark:text-white">Item FMEA ({items.length})</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nilai S di kolom merah bila ≥ {FMEA_RULES.severityPriority}. Action Results berisi tindakan Done terakhir. Geser tabel ke samping untuk melihat semua kolom.
                </p>
              </div>
              <button type="button" onClick={() => setModal({ item: null })} className={primaryButton}>
                <Plus size={18} /> Tambah Item
              </button>
            </div>

            {items.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                Belum ada item. Klik "Tambah Item" untuk mengisi failure mode pertama.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[2700px] w-full text-xs text-slate-700 dark:text-slate-300 border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300 font-bold">
                    <tr>
                      <th rowSpan={2} className={TH}>No</th>
                      <th rowSpan={2} className={`${TH} min-w-[140px]`}>Process Function</th>
                      <th rowSpan={2} className={`${TH} min-w-[180px]`}>Requirement</th>
                      <th rowSpan={2} className={`${TH} min-w-[180px]`}>Potential Failure Mode</th>
                      <th rowSpan={2} className={`${TH} min-w-[160px]`}>Potential Effect of Failure</th>
                      <th rowSpan={2} className={TH}>S</th>
                      <th rowSpan={2} className={TH}>Class</th>
                      <th rowSpan={2} className={`${TH} min-w-[180px]`}>Potential Causes of Failure</th>
                      <th colSpan={3} className={TH}>Current Process Control</th>
                      <th rowSpan={2} className={TH}>D</th>
                      <th rowSpan={2} className={TH}>RPN</th>
                      <th rowSpan={2} className={`${TH} min-w-[180px]`}>Recommended Action</th>
                      <th rowSpan={2} className={`${TH} min-w-[130px]`}>Responsibility & Target Date</th>
                      <th colSpan={5} className={TH}>Action Results</th>
                      <th rowSpan={2} className={`${TH} min-w-[150px]`}>Poka-Yoke</th>
                      <th rowSpan={2} className={`${TH} min-w-[110px]`}>Jenis Defect</th>
                      <th rowSpan={2} className={TH}>Status</th>
                      <th rowSpan={2} className={TH}>Aksi</th>
                    </tr>
                    <tr>
                      <th className={`${TH} min-w-[160px]`}>Preventive</th>
                      <th className={TH}>O</th>
                      <th className={`${TH} min-w-[160px]`}>Deteksi</th>
                      <th className={`${TH} min-w-[180px]`}>Action Taken</th>
                      <th className={TH}>S</th>
                      <th className={TH}>O</th>
                      <th className={TH}>D</th>
                      <th className={TH}>RPN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, index) => {
                      const status = VALIDATION_LABEL[it.validationStatus] || VALIDATION_LABEL.DRAFT;
                      const isValidated = it.validationStatus === 'VALIDATED';
                      const canEdit = isAdmin || !isValidated;
                      const canDelete = isAdmin || !isValidated;
                      const result = it.actionResult;
                      return (
                        <tr key={it.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                          <td className={`${TD} text-center`}>{it.sortOrder ?? index + 1}</td>
                          <td className={`${TD} font-semibold`}>{it.processFunction}</td>
                          <td className={TD}>{it.requirement}</td>
                          <td className={TD}>{it.potentialFailureMode}</td>
                          <td className={TD}>{it.potentialEffect}</td>
                          <td className={`${TD} text-center font-bold ${it.severity >= FMEA_RULES.severityPriority ? 'text-white bg-rose-600' : ''}`}>{it.severity}</td>
                          <td className={`${TD} text-center`}>{it.classification}</td>
                          <td className={TD}>{it.potentialCause}</td>
                          <td className={TD}>{it.controlPreventive}</td>
                          <td className={`${TD} text-center font-bold`}>{it.occurrence}</td>
                          <td className={TD}>{it.controlDetection}</td>
                          <td className={`${TD} text-center font-bold`}>{it.detection}</td>
                          <td className={`${TD} text-center`}><RpnBadge rpn={it.rpn} /></td>
                          <td className={TD}>{it.recommendedAction}</td>
                          <td className={TD}>
                            {it.responsibility}
                            {it.targetDate && <span className="block text-slate-500">{formatDate(it.targetDate)}</span>}
                          </td>
                          <td className={TD}>
                            {result ? (
                              <>
                                {result.actionTaken}
                                <span className="block text-slate-500">{formatDate(result.completedDate)}</span>
                                {result.detectionOnly && <span className="block font-semibold text-orange-700 dark:text-orange-400">Hanya Detection</span>}
                              </>
                            ) : <span className="text-slate-400">-</span>}
                          </td>
                          <td className={`${TD} text-center font-bold`}>{result?.severityAfter ?? ''}</td>
                          <td className={`${TD} text-center font-bold`}>{result?.occurrenceAfter ?? ''}</td>
                          <td className={`${TD} text-center font-bold`}>{result?.detectionAfter ?? ''}</td>
                          <td className={`${TD} text-center`}>{result ? <RpnBadge rpn={result.rpnAfter} /> : ''}</td>
                          <td className={TD}>{it.pokaYoke || <span className="text-slate-400">Belum diisi</span>}</td>
                          <td className={TD}>{it.defectTypeName || <span className="text-slate-400">-</span>}</td>
                          <td className={`${TD} text-center`}>
                            <span className={`inline-block rounded-lg px-2 py-1 text-[11px] font-bold text-white ${status.className}`}>{status.label}</span>
                            {isValidated && it.validatedBy && <span className="block mt-1 text-[11px] text-slate-500">oleh {it.validatedBy}</span>}
                          </td>
                          <td className={`${TD} text-center whitespace-nowrap`}>
                            <button type="button" onClick={() => setActionItem(it)} aria-label={`Tindakan item ${index + 1}`} title="Tindakan perbaikan"
                              className="p-2 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 rounded-lg">
                              <ListChecks size={15} />
                            </button>
                            {isAdmin && !isValidated && (
                              <button type="button" onClick={() => setToValidate(it)} aria-label={`Validasi item ${index + 1}`} title="Validasi"
                                className="p-2 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg">
                                <BadgeCheck size={15} />
                              </button>
                            )}
                            {canEdit && (
                              <button type="button" onClick={() => setModal({ item: it })} aria-label={`Edit item ${index + 1}`} title="Edit"
                                className="p-2 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg">
                                <Pencil size={15} />
                              </button>
                            )}
                            {canDelete && (
                              <button type="button" onClick={() => setToDelete(it)} aria-label={`Hapus item ${index + 1}`}
                                className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg">
                                <Trash2 size={15} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      {modal && (
        <ItemFormModal
          key={modal.item?.id ?? 'baru'}
          documentId={doc.id}
          partId={doc.partId}
          item={modal.item}
          criteria={refs.criteria}
          defects={refs.defects}
          prosesOptions={refs.proses}
          onClose={() => setModal(null)}
          onSaved={onItemSaved}
        />
      )}

      {actionItem && (
        <ActionPanel
          key={actionItem.id}
          item={actionItem}
          partId={doc.partId}
          criteria={refs.criteria}
          onClose={() => setActionItem(null)}
          onChanged={() => setReloadKey(k => k + 1)}
        />
      )}

      <ConfirmDialog
        open={Boolean(toValidate)}
        title="Validasi Item FMEA"
        message={toValidate ? `Item "${toValidate.potentialFailureMode}" akan ditandai Validated. Setelah itu hanya Admin yang bisa mengedit atau menghapusnya.` : ''}
        confirmLabel="Ya, Validasi"
        busyLabel="Memvalidasi..."
        tone="primary"
        busy={validating}
        onCancel={() => setToValidate(null)}
        onConfirm={confirmValidate}
      />

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Hapus Item FMEA"
        message={toDelete ? `Item "${toDelete.potentialFailureMode}" beserta riwayat tindakannya akan dihapus permanen.` : ''}
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDeleteItem}
      />
    </div>
  );
}

// /fmea/baru dan /fmea/:id memakai komponen yang sama; key memastikan state direset saat pindah dokumen.
function FmeaDocument() {
  const { id } = useParams();
  return <FmeaDocumentPage key={id || 'baru'} id={id} />;
}

export default FmeaDocument;
