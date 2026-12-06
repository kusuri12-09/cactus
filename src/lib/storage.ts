import { openDB } from 'idb';
import type { AppState } from './domain';
import { api, preserveCachedAttempts } from './cloud';

let cloud = false;
export function setCloudStorageMode(enabled: boolean) {
  cloud = enabled;
}

async function upload(id: string, file: File, kind: 'image' | 'document') {
  const form = new FormData();
  form.set('id', id);
  form.set('file', file);
  form.set('kind', kind);
  return api<{ url: string }>('/api/files', { method: 'POST', body: form });
}

const database = () =>
  openDB('moa-study-preview', 1, {
    upgrade(db) {
      db.createObjectStore('state');
      db.createObjectStore('files');
    },
  });
export async function readState(): Promise<AppState | undefined> {
  return (await database()).get('state', 'current');
}
export async function writeState(state: AppState) {
  const db = await database();
  await db.put(
    'state',
    cloud ? preserveCachedAttempts(await db.get('state', 'current'), state) : state,
    'current',
  );
}
export async function backupLocalState(state: AppState) {
  const db = await database();
  if (!(await db.get('state', 'pre-cloud-backup')))
    await db.put('state', state, 'pre-cloud-backup');
}
export async function saveFile(id: string, file: File) {
  if (cloud) {
    await upload(id, file, 'document');
    return;
  }
  await (await database()).put('files', file, id);
}
export async function readFile(id: string): Promise<File | undefined> {
  if (cloud) {
    const response = await fetch(`/api/files/${encodeURIComponent(id)}`, { cache: 'no-store' });
    if (response.status === 404) return undefined;
    if (!response.ok) throw new Error('파일을 다운로드하지 못했어요.');
    return new File([await response.blob()], id);
  }
  return (await database()).get('files', id);
}
export async function removeFile(id: string) {
  if (cloud) {
    await api(`/api/files/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return;
  }
  await (await database()).delete('files', id);
}
export async function readImage(file: File): Promise<string> {
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type))
    throw new Error('JPG, PNG, WEBP, SVG 이미지를 선택해주세요.');
  if (file.size >= 5_000_000) throw new Error('이미지는 5MB 미만이어야 해요.');
  if (cloud) return (await upload(crypto.randomUUID(), file, 'image')).url;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('이미지를 읽지 못했어요. 다시 선택해주세요.'));
    reader.readAsDataURL(file);
  });
}
