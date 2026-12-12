export interface TraineeProfile {
  id: string;
  name?: string | null;
  mobile: string;
  email?: string | null;
  category: string;
  status: string;
  total_points?: number;
  district?: { nameBn?: string; name?: string };
  createdAt?: Date | string;
  [key: string]: unknown;
}

export interface Trainer {
  id: string;
  name: string;
  bio?: string;
  photoUrl?: string;
  contact?: string;
}

export interface Training {
  id: string;
  title: string;
  batchName: string;
  enrollmentDate: string;
  status: string;
  progress: number;
  totalModules: number;
  completedModules: number;
  venue: string;
  schedule: string;
  trainers: Trainer[];
}

export interface DeviceSession {
  id: string;
  deviceId: string;
  deviceName: string | null;
  ipAddress: string;
  lastActive: string;
  createdAt: string;
  isCurrent: boolean;
}
