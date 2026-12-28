import api from '../api/axiosConfig';

// KRITERIA S / O / D
export const getFmeaCriteria = () => api.get('/fmea/criteria').then(res => res.data);

// DOKUMEN FMEA
export const getFmeaDocuments = () => api.get('/fmea/documents').then(res => res.data);
export const getFmeaDocument = (id) => api.get(`/fmea/documents/${id}`).then(res => res.data);
export const createFmeaDocument = (data) => api.post('/fmea/documents', data).then(res => res.data);
export const updateFmeaDocument = (id, data) => api.put(`/fmea/documents/${id}`, data).then(res => res.data);
export const deleteFmeaDocument = (id) => api.delete(`/fmea/documents/${id}`);
export const checkFmeaNumber = (number, excludeId) =>
  api.get('/fmea/documents/check-number', { params: { number, excludeId } }).then(res => res.data);

// ITEM FMEA
export const createFmeaItem = (documentId, data) =>
  api.post(`/fmea/documents/${documentId}/items`, data).then(res => res.data);
export const updateFmeaItem = (itemId, data) => api.put(`/fmea/items/${itemId}`, data).then(res => res.data);
export const deleteFmeaItem = (itemId) => api.delete(`/fmea/items/${itemId}`);
export const validateFmeaItem = (itemId) => api.post(`/fmea/items/${itemId}/validate`).then(res => res.data);

// TINDAKAN PERBAIKAN (ACTION HISTORY)
export const getItemActions = (itemId) => api.get(`/fmea/items/${itemId}/actions`).then(res => res.data);
export const createItemAction = (itemId, data) => api.post(`/fmea/items/${itemId}/actions`, data).then(res => res.data);
export const updateItemAction = (actionId, data) => api.put(`/fmea/actions/${actionId}`, data).then(res => res.data);

// LIBRARY REKOMENDASI PERBAIKAN
export const searchRecommendations = (params) =>
  api.get('/fmea/recommendations', { params }).then(res => res.data);
export const getRecommendationOptions = () => api.get('/fmea/recommendations/options').then(res => res.data);
export const suggestRecommendation = (params) =>
  api.get('/fmea/recommendations/suggest', { params }).then(res => res.data);
export const createRecommendation = (data) => api.post('/fmea/recommendations', data).then(res => res.data);
export const updateRecommendation = (id, data) => api.put(`/fmea/recommendations/${id}`, data).then(res => res.data);
export const deleteRecommendation = (id) => api.delete(`/fmea/recommendations/${id}`);

// RISK ANALYSIS (Pareto + FMEA)
export const getRiskAnalysis = (params) => api.get('/risk-analysis', { params }).then(res => res.data);
export const updatePokaYoke = (itemId, pokaYoke) =>
  api.patch(`/risk-analysis/items/${itemId}/poka-yoke`, { pokaYoke }).then(res => res.data);

/** Pesan error dari backend FMEA: { message, errors: { field: pesan } }. */
export const readApiError = (error, fallback) => ({
  message: error?.response?.data?.message || fallback,
  fieldErrors: error?.response?.data?.errors || {},
});
