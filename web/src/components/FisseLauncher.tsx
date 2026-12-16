'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import FisseExperience from '@/components/FisseExperience';

export default function FisseLauncher() {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const [autoOpen, setAutoOpen] = useState(false);

  useEffect(() => {
    if (loading || !user || pathname === '/') return;

    const key = `fisse-welcome-seen:${user._id}`;
    if (!sessionStorage.getItem(key)) {
      sessionStorage.setItem(key, 'true');
      setAutoOpen(true);
    }
  }, [loading, user, pathname]);

  if (loading || !user || pathname === '/') return null;

  return <FisseExperience compact autoOpen={autoOpen} />;
}
