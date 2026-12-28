import { createPortal } from 'react-dom';

/** Dialog konfirmasi untuk aksi merusak, mengikuti modal hapus di Master Data. */
export default function ConfirmDialog({
  open, title, message, confirmLabel = 'Ya, Hapus', busyLabel = 'Menghapus...', tone = 'danger', onCancel, onConfirm, busy,
}) {
  const toneClass = tone === 'primary'
    ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
    : 'bg-rose-600 hover:bg-rose-700 shadow-rose-500/20';
  if (!open) return null;
  // Portal ke body supaya tidak tertutup navbar (konten Layout berada di stacking context z-10).
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 md:p-8 w-full max-w-md shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="text-center">
          <h3 className="text-xl font-bold text-slate-800 dark:text-white mb-2">{title}</h3>
          <p className="text-slate-500 dark:text-slate-400 text-sm">{message}</p>
        </div>
        <div className="mt-8 flex gap-3">
          <button type="button" onClick={onCancel} disabled={busy}
            className="flex-1 py-3 font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-xl transition-colors">
            Batal
          </button>
          <button type="button" onClick={onConfirm} disabled={busy}
            className={`flex-1 py-3 font-bold text-white rounded-xl shadow-lg transition-all active:scale-95 disabled:opacity-50 ${toneClass}`}>
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
