import React from 'react';
import { getMatrixHub } from '@/lib/server/matrix-hub';
import { MatrixDeskClient } from '@/components/matrix/MatrixDeskClient';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const hub = getMatrixHub();
  const initialData = hub.getInitialPayload();

  return <MatrixDeskClient initialData={initialData} />;
}
