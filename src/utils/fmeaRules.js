/**
 * Aturan FMEA yang dipakai di tampilan. Semua ambang ada di sini supaya mudah diubah.
 * Prioritas mengikuti panduan pengisian perusahaan: cek Severity dulu, lalu Occurrence, baru RPN.
 */
export const FMEA_RULES = {
  minRating: 1,
  maxRating: 10,
  severityPriority: 7, // S >= 7 ditandai prioritas
  occurrenceStrict: 8, // O > 8 perlu kontrol ketat (SPC / inspeksi 100%)
  paretoCutoff: 80, // defect dipilih selama kumulatif sebelumnya < 80%
  rpnLevels: [
    // Diurutkan dari ambang tertinggi. RPN >= min masuk level tersebut.
    { key: 'TINGGI', label: 'Tinggi', min: 100, className: 'bg-rose-600' },
    { key: 'SEDANG', label: 'Sedang', min: 50, className: 'bg-orange-600' },
    { key: 'RENDAH', label: 'Rendah', min: 0, className: 'bg-emerald-700' },
  ],
};

export const RATINGS = Array.from(
  { length: FMEA_RULES.maxRating - FMEA_RULES.minRating + 1 },
  (_, i) => FMEA_RULES.maxRating - i,
);

export const getRpnLevel = (rpn) => {
  if (rpn == null || Number.isNaN(Number(rpn))) return null;
  return FMEA_RULES.rpnLevels.find(level => Number(rpn) >= level.min) || null;
};

/** Hanya pratinjau di form; nilai resmi selalu dihitung backend. */
export const previewRpn = (s, o, d) => {
  const values = [s, o, d].map(Number);
  if (values.some(v => !Number.isInteger(v) || v < FMEA_RULES.minRating || v > FMEA_RULES.maxRating)) return null;
  return values[0] * values[1] * values[2];
};

export const VALIDATION_LABEL = {
  DRAFT: { label: 'Draft', className: 'bg-slate-500' },
  VALIDATED: { label: 'Validated', className: 'bg-blue-600' },
};

export const ACTION_STATUS = {
  OPEN: { label: 'Open', className: 'bg-slate-600' },
  IN_PROGRESS: { label: 'In Progress', className: 'bg-orange-600' },
  DONE: { label: 'Done', className: 'bg-emerald-700' },
};

/** Panduan: perbaikan yang hanya menurunkan Detection (S dan O tetap) kurang dianjurkan. */
export const isDetectionOnly = (before, after) => Boolean(before && after
  && Number(after.severity) === Number(before.severity)
  && Number(after.occurrence) === Number(before.occurrence)
  && Number(after.detection) < Number(before.detection));

export const MATCH_LABEL = {
  PART: 'Cocok part + proses + defect',
  PROSES_DEFECT: 'Cocok proses + defect',
};
