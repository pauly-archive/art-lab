/**
 * 최근 문제 기록. 저장 공간 부족, 동기화 오류, 충돌, 로그인 만료나 거절, 가져오기 실패를 최근 20개까지 남깁니다.
 * 키는 `art-lab:status-log` 하나이고 계정 공간이 아니라 앱 전체에 하나입니다. 이 브라우저에만 두고 동기화하지 않습니다.
 */
import { useMemo, useSyncExternalStore } from 'react';
import { APP } from './store';
import { createStatusLog, type StatusEvent } from './common';

export const STATUS_LOG_KEY = `${APP}:status-log`;

function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export const statusLog = createStatusLog(STATUS_LOG_KEY, browserStorage());

// 목록은 부를 때마다 새 배열이라 바뀐 횟수를 화면 갱신 기준으로 씁니다
let version = 0;
statusLog.subscribe(() => { version += 1; });

export function useStatusEvents(): StatusEvent[] {
  const v = useSyncExternalStore(statusLog.subscribe, () => version);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => statusLog.list(), [v]);
}

/** 저장 공간이 가득 찬 오류인지 봅니다. 브라우저마다 이름이 조금 다릅니다 */
export function isQuotaError(e: unknown): boolean {
  return e instanceof DOMException && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22);
}
