'use client';

import { useState } from 'react';
import SuperAdminNavbar from './navbar';
import SuperAdminDashboard from './dashboard';
import SuperAdminUsers from './users';
import SuperAdminGuide from './guide';
import SuperAdminSecurity from './security';
import SuperAdminShahobchalar from './shahobchalar';
import SuperAdminCertificates from './certificates';
import SuperAdminCryptoKat from './crypto-kat';

export default function SuperAdminPanelPage() {
  const [page, setPage] = useState('dashboard');

  return (
    <div className="min-h-screen bg-slate-50">
      <SuperAdminNavbar page={page} setPage={setPage} />
      <main className="institutional-content min-h-[calc(100dvh-4rem)] w-full">
        {page === 'dashboard' && <SuperAdminDashboard />}
        {page === 'security' && <SuperAdminSecurity />}
        {page === 'shahobchalar' && <SuperAdminShahobchalar />}
        {page === 'users' && <SuperAdminUsers />}
        {page === 'certificates' && <SuperAdminCertificates />}
        {page === 'crypto' && <SuperAdminCryptoKat />}
        {page === 'guide' && <SuperAdminGuide />}
      </main>
    </div>
  );
}
