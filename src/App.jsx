import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { ThemeProvider } from './context/ThemeContext';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Layout from './components/Layout';
import InputDefect from './pages/InputDefect';
import InputComplaint from './pages/InputComplaint';
import MasterData from './pages/MasterData';
import Reports from './pages/Reports';
import ProtectedRoute from './components/ProtectedRoute';
import Profile from './pages/Profile';
import FmeaList from './pages/FmeaList';
import FmeaDocument from './pages/FmeaDocument';
import RiskAnalysis from './pages/RiskAnalysis';

function App() {
  return (
    <ThemeProvider>
      <Toaster position="top-right" />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/input-defect" element={<InputDefect />} />
            {/* Input Produksi hanya tersedia di aplikasi mobile. URL lama dialihkan. */}
            <Route path="/input-production" element={<Navigate to="/dashboard" replace />} />
            <Route path="/input-complaint" element={<InputComplaint />} />
            <Route path="/master-data" element={<MasterData />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/fmea" element={<FmeaList />} />
            <Route path="/fmea/baru" element={<FmeaDocument />} />
            <Route path="/fmea/:id" element={<FmeaDocument />} />
            <Route path="/risk-analysis" element={<RiskAnalysis />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;