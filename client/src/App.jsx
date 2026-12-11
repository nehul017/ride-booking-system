import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { useAuth } from './store/authStore';
import { AdminShell, TopShell, driverLinks, riderLinks } from './layouts/Shells';
import { Spinner } from './components/ui';
import Landing from './pages/Landing';
import {
  ForgotPassword,
  Login,
  Register,
  ResetPassword,
  VerifyEmail,
} from './pages/auth/AuthPages';
import {
  BookRide,
  RideDetail,
  RideHistory,
  RideTracker,
  RiderHome,
} from './pages/rider/RiderPages';
import {
  DriverDashboard,
  DriverDocuments,
  DriverEarnings,
  DriverHistory,
} from './pages/driver/DriverPages';
import { PaymentsPage, ProfilePage, SupportPage } from './pages/account/AccountPages';
import {
  AdminOverview,
  CouponsAdmin,
  DriversAdmin,
  FaresAdmin,
  LiveAdmin,
  PaymentsAdmin,
  PayoutsAdmin,
  PeoplePage,
  ReportsAdmin,
  ReviewsAdmin,
  RidesAdmin,
  SettingsAdmin,
  SupportAdmin,
  VehiclesAdmin,
} from './pages/admin/AdminPages';

function Guard({ role }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready)
    return (
      <div className="p-10">
        <Spinner label="Restoring session" />
      </div>
    );
  if (!user) {
    const login =
      role === 'admin' ? '/admin/login' : role === 'driver' ? '/driver/login' : '/login';
    return <Navigate to={login} state={{ from: location.pathname }} replace />;
  }
  if (user.role !== role) return <Navigate to={roleHome(user.role)} replace />;
  return <Outlet />;
}

function roleHome(role) {
  if (role === 'admin') return '/admin';
  if (role === 'driver') return '/driver';
  return '/rider';
}

export default function App() {
  const hydrate = useAuth((state) => state.hydrate);
  useEffect(() => {
    hydrate();
  }, [hydrate]);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login portal="rider" />} />
      <Route path="/register" element={<Register role="rider" />} />
      <Route path="/driver/login" element={<Login portal="driver" />} />
      <Route path="/driver/register" element={<Register role="driver" />} />
      <Route path="/admin/login" element={<Login portal="admin" />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/verify-email" element={<VerifyEmail />} />

      <Route element={<Guard role="rider" />}>
        <Route element={<TopShell links={riderLinks} />}>
          <Route path="/rider" element={<RiderHome />} />
          <Route path="/rider/book" element={<BookRide />} />
          <Route path="/rider/ride/:id" element={<RideTracker />} />
          <Route path="/rider/history" element={<RideHistory />} />
          <Route path="/rider/history/:id" element={<RideDetail />} />
          <Route path="/rider/payments" element={<PaymentsPage />} />
          <Route path="/rider/support" element={<SupportPage />} />
          <Route path="/rider/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      <Route element={<Guard role="driver" />}>
        <Route element={<TopShell links={driverLinks} />}>
          <Route path="/driver" element={<DriverDashboard />} />
          <Route path="/driver/documents" element={<DriverDocuments />} />
          <Route path="/driver/earnings" element={<DriverEarnings />} />
          <Route path="/driver/history" element={<DriverHistory />} />
          <Route path="/driver/support" element={<SupportPage />} />
          <Route path="/driver/profile" element={<ProfilePage />} />
        </Route>
      </Route>

      <Route element={<Guard role="admin" />}>
        <Route element={<AdminShell />}>
          <Route path="/admin" element={<AdminOverview />} />
          <Route path="/admin/riders" element={<PeoplePage role="rider" />} />
          <Route path="/admin/drivers" element={<DriversAdmin />} />
          <Route path="/admin/vehicles" element={<VehiclesAdmin />} />
          <Route path="/admin/rides" element={<RidesAdmin />} />
          <Route path="/admin/live" element={<LiveAdmin />} />
          <Route path="/admin/fares" element={<FaresAdmin />} />
          <Route path="/admin/coupons" element={<CouponsAdmin />} />
          <Route path="/admin/payments" element={<PaymentsAdmin />} />
          <Route path="/admin/payouts" element={<PayoutsAdmin />} />
          <Route path="/admin/support" element={<SupportAdmin />} />
          <Route path="/admin/reviews" element={<ReviewsAdmin />} />
          <Route path="/admin/reports" element={<ReportsAdmin />} />
          <Route path="/admin/settings" element={<SettingsAdmin />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
