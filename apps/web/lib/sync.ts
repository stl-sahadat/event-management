import { getPendingCheckIns, markSynced } from './db';
import { CheckInSyncResult } from '@as-sunnah/shared';

export async function syncCheckIns() {
  const pending = await getPendingCheckIns();
  if (pending.length === 0) return { count: 0, results: [] };

  try {
    const response = await fetch('/api/check-in/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(pending),
    });

    if (response.ok) {
      const data = await response.json();
      const results: CheckInSyncResult[] = data?.results || data?.items || [];
      const syncedKeys: string[] = [];

      for (const item of pending) {
        const res = results.find((r: CheckInSyncResult) => r.id === item.id || r.id === item.offlineId);
        // If created or duplicate, the check-in is saved or was already saved on server
        if (res && (res.status === 'created' || res.status === 'duplicate')) {
          if (item._storageKey) {
            syncedKeys.push(item._storageKey);
          }
        }
      }

      if (syncedKeys.length > 0) {
        await markSynced(syncedKeys);
      }
      return data;
    }
  } catch (e) {
    console.error('Sync failed', e);
  }
}
