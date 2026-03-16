export type QueueStatus = 'waiting' | 'calling' | 'completed';

export interface QueueItem {
  id: number;
  number: string;
  process_type: string;
  status: QueueStatus;
  window_number?: number;
  created_at: string;
  called_at?: string;
}

export const PROCESS_TYPES = [
  { id: 'enrollment', name: 'Enrollment', description: 'New student registration and subject encoding', color: 'bg-blue-500' },
  { id: 'transcript', name: 'Transcript of Records', description: 'Request for grades and official documents', color: 'bg-emerald-500' },
  { id: 'clearance', name: 'Student Clearance', description: 'Signing of clearance for graduation or transfer', color: 'bg-amber-500' },
  { id: 'scholarship', name: 'Scholarship & Grants', description: 'Application and validation of scholarships', color: 'bg-purple-500' },
  { id: 'id-processing', name: 'ID Processing', description: 'New ID application and replacement', color: 'bg-rose-500' },
];
