import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { FilePlus2, Search, Trash2 } from 'lucide-react';
import RpnBadge from '../components/fmea/RpnBadge';
import ConfirmDialog from '../components/fmea/ConfirmDialog';
import { cardClass, inputClass, primaryButton } from '../components/fmea/formStyles';
import { deleteFmeaDocument, getFmeaDocuments, readApiError } from '../services/fmeaService';
import { FMEA_RULES } from '../utils/fmeaRules';

const formatDate = (value) => (value ? new Date(`${value}T00:00:00`).toLocaleDateString('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric',
}) : '-');

function FmeaList() {
  const isAdmin = localStorage.getItem('user_role') === 'ADMIN';
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getFmeaDocuments()
      .then(data => { if (active) { setDocuments(Array.isArray(data) ? data : []); setError(''); } })
      .catch(err => { if (active) setError(readApiError(err, 'Gagal memuat dokumen FMEA.').message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [reloadKey]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return documents;
    return documents.filter(d => [d.fmeaNumber, d.partName, d.itemNumber, d.customer]
      .some(v => (v || '').toLowerCase().includes(q)));
  }, [documents, search]);

  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await deleteFmeaDocument(toDelete.id);
      toast.success('Dokumen FMEA dihapus.');
      setToDelete(null);
      setReloadKey(k => k + 1);
    } catch (err) {
      toast.error(readApiError(err, 'Gagal menghapus dokumen.').message);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="p-2 md:p-6 transition-colors duration-300">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className={`${cardClass} p-6 flex flex-wrap items-center justify-between gap-4`}>
          <div>
            <h1 className="text-2xl font-bold text-slate-800 dark:text-white tracking-tight">Master FMEA</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              Dokumen Process FMEA per part: failure mode, nilai S/O/D, RPN, dan tindakan perbaikan.
            </p>
          </div>
          <Link to="/fmea/baru" className={primaryButton}>
            <FilePlus2 size={18} /> Dokumen Baru
          </Link>
        </div>

        <div className={`${cardClass} overflow-hidden`}>
          <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={e => setSearch(e.target.value)} aria-label="Cari dokumen FMEA"
                placeholder="Cari no. FMEA, part, customer" className={`${inputClass} pl-9`} />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Kolom S tertinggi ditandai merah bila ≥ {FMEA_RULES.severityPriority}.
            </p>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-slate-500">Memuat dokumen FMEA...</div>
          ) : error ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-rose-600 dark:text-rose-400">{error}</p>
              <button onClick={() => { setLoading(true); setReloadKey(k => k + 1); }} className="text-sm font-bold text-blue-600 hover:underline">
                Coba lagi
              </button>
            </div>
          ) : shown.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {documents.length === 0 ? 'Belum ada dokumen FMEA. Buat dokumen baru untuk mulai.' : 'Tidak ada dokumen yang cocok dengan pencarian.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/80 text-slate-500 dark:text-slate-400 font-bold border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="px-5 py-3">NO. FMEA</th>
                    <th className="px-5 py-3">ITEM (PART)</th>
                    <th className="px-5 py-3">ITEM NUMBER</th>
                    <th className="px-5 py-3">CUSTOMER</th>
                    <th className="px-5 py-3">FMEA DATE / REV</th>
                    <th className="px-5 py-3 text-center">ITEM</th>
                    <th className="px-5 py-3 text-center">S MAKS</th>
                    <th className="px-5 py-3 text-center">RPN MAKS</th>
                    <th className="px-5 py-3 text-center">AKSI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 text-slate-700 dark:text-slate-300">
                  {shown.map(doc => (
                    <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                      <td className="px-5 py-3 font-bold whitespace-nowrap">
                        <Link to={`/fmea/${doc.id}`} className="text-blue-600 dark:text-blue-400 hover:underline">{doc.fmeaNumber}</Link>
                      </td>
                      <td className="px-5 py-3 font-semibold">{doc.partName}</td>
                      <td className="px-5 py-3 whitespace-nowrap">{doc.itemNumber || '-'}</td>
                      <td className="px-5 py-3">{doc.customer || '-'}</td>
                      <td className="px-5 py-3 whitespace-nowrap">{formatDate(doc.fmeaDate)} · Rev {doc.revision ?? '-'}</td>
                      <td className="px-5 py-3 text-center">{doc.itemCount}</td>
                      <td className="px-5 py-3 text-center">
                        {doc.maxSeverity == null ? '-' : (
                          <span className={doc.maxSeverity >= FMEA_RULES.severityPriority ? 'font-bold text-rose-600 dark:text-rose-400' : ''}>
                            {doc.maxSeverity}
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-center"><RpnBadge rpn={doc.maxRpn} /></td>
                      <td className="px-5 py-3">
                        <div className="flex justify-center gap-1">
                          <Link to={`/fmea/${doc.id}`} className="px-3 py-1.5 text-xs font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded-lg">
                            Buka
                          </Link>
                          {isAdmin && (
                            <button onClick={() => setToDelete(doc)} aria-label={`Hapus ${doc.fmeaNumber} ${doc.partName}`}
                              className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors">
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Hapus Dokumen FMEA"
        message={toDelete ? `Dokumen ${toDelete.fmeaNumber} (${toDelete.partName}) beserta seluruh item dan riwayat tindakannya akan dihapus permanen.` : ''}
        busy={deleting}
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

export default FmeaList;
