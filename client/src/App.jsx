import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import PassengerLayout from './layouts/PassengerLayout.jsx';
import HomePage from './pages/HomePage.jsx';
import JourneyResultsPage from './pages/JourneyResultsPage.jsx';
import LiveTrackingPage from './pages/LiveTrackingPage.jsx';
import BusDetailsPage from './pages/BusDetailsPage.jsx';
import HaltArrivalsPage from './pages/HaltArrivalsPage.jsx';
import BusImageFinderPage from './pages/BusImageFinderPage.jsx';
import RescuePage from './pages/RescuePage.jsx';
import './app.css';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<PassengerLayout />}>
          <Route index element={<HomePage />} />
          <Route path="journeys" element={<JourneyResultsPage />} />
          <Route path="track/:busId" element={<LiveTrackingPage />} />
          <Route path="bus/:busId" element={<BusDetailsPage />} />
          <Route path="halt/:stopId" element={<HaltArrivalsPage />} />
          <Route path="bus-image-search" element={<BusImageFinderPage />} />
          <Route path="rescue" element={<RescuePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
