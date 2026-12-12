import localforage from 'localforage';
import { CheckInRecord } from '@as-sunnah/shared';

localforage.config({
  name: 'event-management-checkin',
  storeName: 'checkin_queue'
});

export async function saveCheckIn(checkIn: CheckInRecord) {
  const offlineId = checkIn.offlineId || checkIn.id || `offline_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  const key = `checkin_${offlineId}`;
  await localforage.setItem(key, { ...checkIn, offlineId, id: offlineId, syncStatus: 'PENDING' });
  return offlineId;
}

export async function getPendingCheckIns(): Promise<CheckInRecord[]> {
  const pending: CheckInRecord[] = [];
  await localforage.iterate<CheckInRecord, void>((value, key) => {
    if (value && value.syncStatus === 'PENDING') {
      pending.push({ ...value, _storageKey: key, id: value.id || value.offlineId || key });
    }
  });
  return pending;
}

export async function markSynced(keys: string[]) {
    // For simplicity, just remove them or update status. 
    // In a robust system, update status.
    for (const key of keys) {
        await localforage.removeItem(key);
    }
}
