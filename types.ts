
export interface Note {
  id: string;
  title: string;
  content: string;
  aiSummary?: string;
  userId: string;
  createdAt: number;
  updatedAt: number;
  tags: string[];
  color: string;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
}

export type AuthMode = 'login' | 'signup' | 'forgot';
