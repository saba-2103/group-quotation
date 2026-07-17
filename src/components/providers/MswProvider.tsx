'use client';

import { useEffect, useState } from 'react';

export function MswProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const timeout = new Promise<void>(resolve => setTimeout(resolve, 2000));
    import('@/mocks/browser')
      .then(({ worker }) => Promise.race([
        worker.start({ onUnhandledRequest: 'bypass' }),
        timeout,
      ]))
      .catch(() => {/* MSW unavailable */})
      .finally(() => setReady(true));
  }, []);

  if (!ready) return null;
  return <>{children}</>;
}
