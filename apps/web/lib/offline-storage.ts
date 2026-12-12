// Module: Trainee Portal Offline Storage
// Purpose: IndexedDB-backed offline storage via localforage for downloaded PDFs, drafts, and shell data
// Key Features: Zero data loss during network dropouts, offline PDF access, draft queue

import localforage from 'localforage';

// Stores
const pdfStore = localforage.createInstance({
  name: 'AsSunnahTraineePortal',
  storeName: 'downloaded_pdfs',
});

const draftStore = localforage.createInstance({
  name: 'AsSunnahTraineePortal',
  storeName: 'fieldwork_drafts',
});

const cacheStore = localforage.createInstance({
  name: 'AsSunnahTraineePortal',
  storeName: 'portal_cache',
});

export interface OfflinePdfItem {
  id: string;
  title: string;
  type: string;
  topic: string;
  savedAt: string;
  fileSize: number;
  dataUrl: string; // Base64 or Blob Data URL
}

export interface OfflineDraftFieldWork {
  id: string;
  month: string;
  masjid: string;
  activityType: string;
  attendeesCount: number;
  activityDetails: string;
  fileUrl?: string;
  savedAt: string;
  synced: boolean;
}

/**
 * Saves a downloaded PDF or resource to IndexedDB
 */
export async function savePdfOffline(
  resource: { id: string; title: string; type: string; topic: string; fileSize?: number },
  blobOrDataUrl: string | Blob,
): Promise<void> {
  let dataUrl = '';
  if (typeof blobOrDataUrl === 'string') {
    dataUrl = blobOrDataUrl;
  } else {
    dataUrl = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.readAsDataURL(blobOrDataUrl);
    });
  }

  const item: OfflinePdfItem = {
    id: resource.id,
    title: resource.title,
    type: resource.type,
    topic: resource.topic,
    savedAt: new Date().toISOString(),
    fileSize: resource.fileSize || 250000,
    dataUrl,
  };

  await pdfStore.setItem(resource.id, item);
}

/**
 * Checks if a specific resource is downloaded offline
 */
export async function isPdfSaved(id: string): Promise<boolean> {
  try {
    const item = await pdfStore.getItem(id);
    return Boolean(item);
  } catch {
    return false;
  }
}

/**
 * Retrieves a specific downloaded PDF from IndexedDB
 */
export async function getDownloadedPdf(id: string): Promise<OfflinePdfItem | null> {
  try {
    return await pdfStore.getItem<OfflinePdfItem>(id);
  } catch {
    return null;
  }
}

/**
 * Lists all downloaded PDFs available offline
 */
export async function getAllDownloadedPdfs(): Promise<OfflinePdfItem[]> {
  try {
    const items: OfflinePdfItem[] = [];
    await pdfStore.iterate<OfflinePdfItem, void>((value) => {
      items.push(value);
    });
    return items;
  } catch {
    return [];
  }
}

/**
 * Removes a downloaded PDF from IndexedDB
 */
export async function removeDownloadedPdf(id: string): Promise<void> {
  await pdfStore.removeItem(id);
}

/**
 * Saves an offline draft of a field work report
 */
export async function saveDraftFieldWork(draft: Omit<OfflineDraftFieldWork, 'id' | 'savedAt' | 'synced'>): Promise<string> {
  const id = `draft-${Date.now()}`;
  const fullDraft: OfflineDraftFieldWork = {
    ...draft,
    id,
    savedAt: new Date().toISOString(),
    synced: false,
  };
  await draftStore.setItem(id, fullDraft);
  return id;
}

/**
 * Retrieves all offline field work drafts
 */
export async function getDraftFieldWorks(): Promise<OfflineDraftFieldWork[]> {
  try {
    const items: OfflineDraftFieldWork[] = [];
    await draftStore.iterate<OfflineDraftFieldWork, void>((value) => {
      items.push(value);
    });
    return items;
  } catch {
    return [];
  }
}

/**
 * Deletes a draft once synced
 */
export async function removeDraftFieldWork(id: string): Promise<void> {
  await draftStore.removeItem(id);
}

/**
 * Cache dashboard data for instant offline rendering on low-end 3G devices
 */
export async function cacheDashboardData<T = unknown>(data: T): Promise<void> {
  try {
    await cacheStore.setItem('dashboard', {
      data,
      cachedAt: new Date().toISOString(),
    });
  } catch {}
}

/**
 * Get cached dashboard data
 */
export async function getCachedDashboardData<T = unknown>(): Promise<T | null> {
  try {
    const res = await cacheStore.getItem<{ data: T; cachedAt: string }>('dashboard');
    return res ? res.data : null;
  } catch {
    return null;
  }
}

