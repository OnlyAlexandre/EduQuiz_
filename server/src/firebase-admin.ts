import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';

const projectId = process.env.GCLOUD_PROJECT ?? 'eduquiz-test';

if (getApps().length === 0) {
  initializeApp({
    // Em produção GOOGLE_APPLICATION_CREDENTIALS aponta para o service account;
    // nos emuladores nenhuma credencial é necessária.
    credential: process.env.GOOGLE_APPLICATION_CREDENTIALS ? applicationDefault() : undefined,
    projectId,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET ?? `${projectId}.appspot.com`,
  });
}

export const auth = getAuth();
export const db = getFirestore();
export const storage = getStorage();
