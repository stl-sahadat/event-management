export interface CheckInRecord {
  id?: string;
  offlineId?: string;
  profileId: string;
  eventId: string;
  gateId?: string;
  status: string;
  timestamp?: string;
  syncStatus?: 'PENDING' | 'SYNCED' | 'FAILED';
  _storageKey?: string;
  [key: string]: unknown;
}

export interface CheckInSyncResult {
  id?: string;
  status?: string;
  message?: string;
  [key: string]: unknown;
}
