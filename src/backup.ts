/**
 * 기록 파일: 내보내기, 가져오기, 충돌 사본.
 * 모양은 pauly-archive 공통 백업 형식입니다(common.ts). 예전 내보내기 파일과 예전 충돌 백업(sync-backup.json)도 읽습니다.
 * 내보내는 기록은 지금 보고 있는 저장 공간(로그인한 계정 공간 또는 로그인 전 공간)뿐이고 동기화가 서버에 올리는 것과 같습니다.
 */
import { APP, isObj, markChanged, recordPrefix, records, replaceLocal } from './store';
import { backupFileName, backupText, makeBackup, parseBackup, type BackupFile } from './common';
import { checkRecords } from './records';

/** 지금 저장 공간의 기록으로 내보내기 파일을 만듭니다 */
export function exportBackup(now = new Date()): BackupFile {
  return makeBackup(APP, records(), 'export', now);
}

/** 예전 내보내기 파일과 예전 충돌 백업의 모양 { app: 'art-lab', exportedAt, data } 를 공통 data 로 바꿉니다 */
export function legacyBackup(raw: Record<string, unknown>): Record<string, unknown> | null {
  return raw.app === APP && isObj(raw.data) ? raw.data : null;
}

export type ReadResult =
  | { ok: true; data: Record<string, unknown>; dropped: number; legacy: boolean; exportedAt: string | null }
  | { ok: false; error: string };

/** 파일 글을 읽고 이 앱의 검사 함수로 거릅니다. 다른 앱, 다른 버전, 깨진 JSON 은 이유와 함께 거절합니다 */
export function readBackup(text: string): ReadResult {
  const parsed = parseBackup(text, APP, legacyBackup);
  if (!parsed.ok) return parsed;
  const { data, dropped } = checkRecords(parsed.data);
  if (Object.keys(data).length === 0) {
    return { ok: false, error: dropped ? `가져올 수 있는 기록이 없습니다. 모양이 맞지 않는 ${dropped}개를 버렸습니다.` : '파일에 가져올 기록이 없습니다.' };
  }
  return { ok: true, data, dropped, legacy: parsed.legacy, exportedAt: parsed.exportedAt };
}

/** 충돌 사본은 저장 공간마다 한 칸입니다. 새로 남기면 이전 사본은 바뀝니다 */
export const conflictBackupKey = () => recordPrefix() + 'conflict-backup';

/** 기록을 덮어쓰기 전에 지금 기록을 충돌 사본으로 남깁니다. 저장 공간이 가득 차면 던지고 아무것도 바꾸지 않습니다 */
export function preserve(data: Record<string, unknown>, now = new Date()) {
  localStorage.setItem(conflictBackupKey(), backupText(makeBackup(APP, data, 'conflict-backup', now)));
}

/** 남겨 둔 충돌 사본. 예전 모양으로 남은 사본도 공통 형식으로 바꿔 돌려줍니다 */
export function conflictBackupFile(): BackupFile | null {
  let text: string | null;
  try { text = localStorage.getItem(conflictBackupKey()); } catch { return null; }
  if (!text) return null;
  const parsed = parseBackup(text, APP, legacyBackup);
  if (!parsed.ok) return null;
  const at = new Date(parsed.exportedAt ?? '');
  return makeBackup(APP, parsed.data, 'conflict-backup', Number.isNaN(at.getTime()) ? new Date() : at);
}

/**
 * 가져오기: 지금 기록을 충돌 사본으로 남긴 뒤 파일 내용을 키 단위로 합칩니다.
 * 같은 키는 파일이 이기고 나머지 키는 그대로 둡니다. 로그인 중이면 평소 자동 동기화가 올립니다.
 */
export function importBackup(data: Record<string, unknown>) {
  const current = records();
  preserve(current);
  replaceLocal({ ...current, ...data });
  markChanged('import');
}

/** 파일 이름: art-lab-backup-YYYY-MM-DD.json 또는 art-lab-conflict-backup-YYYY-MM-DD.json */
export function downloadBackup(file: BackupFile) {
  const url = URL.createObjectURL(new Blob([backupText(file)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = backupFileName(APP, file.kind);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
