/**
 * 동기화하고 백업 파일에 담는 기록 키와 모양 검사.
 * 화면이 useStored 로 쓰는 계정 기록 키는 모두 여기에 있어야 합니다. backup.test.ts 가 빠진 키를 잡습니다.
 * 테마와 연결 정보 같은 이 브라우저 전용 값은 store.ts 의 예약 키이고 여기에 넣지 않습니다.
 */
import { isArrayOf, isNum, isObj, isReserved, isStr } from './store';
import { isSaved } from './catalogue';
import { isCollection } from './favorites';

/** 시카고 작품 검색 즐겨찾기. 새 항목이 앞에 옵니다 */
export interface Fav {
  id: number;
  title: string;
  artist: string;
  date: string;
  /** 공개 도메인 작품만 채웁니다 */
  image_id: string;
  /** 담은 시각. 예전에 담은 항목에는 없습니다 */
  addedAt?: number;
}
/** 시카고 작품 감상 기록 */
export interface Entry {
  id: string;
  artId: number;
  artTitle: string;
  date: string;
  text: string;
}
export interface Score {
  right: number;
  total: number;
}

export const isFav = (x: unknown): x is Fav => isObj(x) && isNum(x.id) && isStr(x.title) && isStr(x.artist) && isStr(x.date) && isStr(x.image_id);
export const isEntry = (x: unknown): x is Entry => isObj(x) && isStr(x.id) && isNum(x.artId) && isStr(x.artTitle) && isStr(x.date) && isStr(x.text);
export const isScore = (x: unknown): x is Score => isObj(x) && isNum(x.right) && isNum(x.total);
export const isFavList = isArrayOf(isFav);
export const isEntryList = isArrayOf(isEntry);

type Rule = { label: string; item: (x: unknown) => boolean } | { label: string; value: (x: unknown) => boolean };

/** 계정 기록 키와 화면에 보일 이름과 검사 함수. 목록은 항목마다, 값은 통째로 검사합니다 */
export const RECORDS: Record<string, Rule> = {
  favorites: { label: '시카고 작품 즐겨찾기', item: isFav },
  journal: { label: '시카고 작품 감상 기록', item: isEntry },
  'quiz-score': { label: '퀴즈 점수', value: isScore },
  'public-museum-records': { label: '박물관 둘러보기 내 목록', item: isSaved },
  collections: { label: '즐겨찾기 모음', item: isCollection },
};

export interface CheckedRecords {
  data: Record<string, unknown>;
  /** 모양이 맞지 않아 버린 목록 항목, 값, 모르는 키의 수 */
  dropped: number;
}

/**
 * 파일에서 읽은 기록을 이 앱의 검사 함수로 거릅니다.
 * 목록은 맞는 항목만 남기고, 값이 틀리거나 모르는 키는 버립니다. 이 브라우저 전용 키(테마 등)는 세지 않고 넘어갑니다.
 */
export function checkRecords(input: Record<string, unknown>): CheckedRecords {
  const data: Record<string, unknown> = {};
  let dropped = 0;
  for (const [key, value] of Object.entries(input)) {
    if (isReserved(key)) continue;
    const rule = Object.hasOwn(RECORDS, key) ? RECORDS[key] : undefined;
    if (!rule) { dropped += 1; continue; }
    if ('item' in rule) {
      if (!Array.isArray(value)) { dropped += 1; continue; }
      const kept = value.filter((x) => rule.item(x));
      dropped += value.length - kept.length;
      data[key] = kept;
    } else if (rule.value(value)) data[key] = value;
    else dropped += 1;
  }
  return { data, dropped };
}

/** "시카고 작품 즐겨찾기 3개, 퀴즈 점수" 처럼 기록 내용을 짧게 적습니다 */
export function describeRecords(data: Record<string, unknown>): string {
  const parts = Object.entries(data).flatMap(([key, value]) => {
    const rule = Object.hasOwn(RECORDS, key) ? RECORDS[key] : undefined;
    if (!rule) return [];
    return [Array.isArray(value) ? `${rule.label} ${value.length}개` : rule.label];
  });
  return parts.length ? parts.join(', ') : '기록 없음';
}
