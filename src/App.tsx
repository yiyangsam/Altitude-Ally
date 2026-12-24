/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import MarketPage from './pages/MarketPage';
import { AuthProvider, useAuth } from './lib/AuthContext';
import { CartProvider } from './lib/CartContext';
import { DataProvider } from './lib/DataContext';

const ImpactPage = lazy(() => import('./pages/ImpactPage'));
const DonationPage = lazy(() => import('./pages/DonationPage'));
const AccountPage = lazy(() => import('./pages/AccountPage'));
const CustomerLoginPage = lazy(() => import('./pages/CustomerLoginPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OperatorDashboard = lazy(() => import('./pages/OperatorDashboard'));
const OperatorLoginPage = lazy(() => import('./pages/OperatorLoginPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const UpdatePasswordPage = lazy(() => import('./pages/UpdatePasswordPage'));

function ProtectedAccount() {
  const { isLoggedIn } = useAuth();
  return isLoggedIn ? <AccountPage /> : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <DataProvider>
          <CartProvider>
            <Suspense fallback={<p role="status" className="p-8 text-center text-primary">Loading…</p>}>
              <Routes>
                <Route element={<Layout><MarketPage /></Layout>} path="/" />
                <Route element={<Layout><ImpactPage /></Layout>} path="/impact" />
                <Route element={<Layout><DonationPage /></Layout>} path="/donation" />
                <Route element={<Layout><ProtectedAccount /></Layout>} path="/account" />
                <Route element={<Layout><CheckoutPage /></Layout>} path="/checkout" />
                <Route element={<CustomerLoginPage />} path="/login" />
                <Route element={<OperatorLoginPage />} path="/operator/login" />
                <Route element={<OperatorDashboard />} path="/operator/dashboard" />
                <Route element={<ResetPasswordPage />} path="/reset-password" />
                <Route element={<UpdatePasswordPage />} path="/update-password" />
                <Route element={<Layout><MarketPage /></Layout>} path="*" />
              </Routes>
            </Suspense>
          </CartProvider>
        </DataProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
