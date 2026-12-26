/**
 * 비교 보기: 주소의 작품 ID 읽기와 기관 공개 API 에서 재료와 크기 받기.
 * 공개 자료 파일에는 재료와 크기가 없어 비교하는 2~4개 작품만 그때 받습니다. 받은 값은 탭을 닫을 때까지 다시 받지 않습니다.
 * 세 기관의 작품 정보는 CC0 입니다(각 기관 API 문서, 2026-12-25 확인). 국립중앙박물관 자료는 이 앱이 재료와 크기를 받지 않습니다.
 * 요청에는 사용자 정보를 넣지 않고 리퍼러도 보내지 않습니다.
 */
import { useEffect, useState } from 'react';
import { detail } from './aic';
import { isObj, isStr } from './store';

export const MIN_COMPARE = 2;
export const MAX_COMPARE = 4;
/** 비교할 수 있는 작품 ID. 전시 자료는 비교하지 않습니다 */
export const COMPARABLE = /^(nmk|met|aic|cma)-\d+$/;
export const canCompare = (id: string) => COMPARABLE.test(id);

export const MUSEUM_NAMES: Record<string, string> = { nmk: '국립중앙박물관', met: '메트로폴리탄 미술관', aic: '시카고 미술관', cma: '클리블랜드 미술관' };
export const museumOfId = (id: string) => MUSEUM_NAMES[id.split('-')[0]!] ?? '';

export interface ParsedIds {
  ids: string[];
  /** 알 수 없는 ID 의 수 */
  invalid: number;
  /** 4개를 넘어 뺀 수 */
  extra: number;
}

export function parseIds(raw: string | null): ParsedIds {
  const parts = (raw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const valid = [...new Set(parts.filter(canCompare))];
  return { ids: valid.slice(0, MAX_COMPARE), invalid: parts.filter((p) => !canCompare(p)).length, extra: Math.max(0, valid.length - MAX_COMPARE) };
}

export const compareLink = (ids: string[]) => '/compare?ids=' + ids.join(',');

/** 기관 API 에서 받은 작품 정보. 없는 값은 비워 둡니다 */
export interface Facts {
  title?: string;
  artist?: string;
  date?: string;
  medium?: string;
  dimensions?: string;
  url?: string;
  /** 시카고 작품만: 공개 도메인 여부와 이미지 번호 */
  publicDomain?: boolean;
  imageId?: string;
}

const text = (x: unknown) => (isStr(x) && x.trim() ? x.trim() : undefined);
const https = (x: unknown) => {
  const s = text(x);
  if (!s) return undefined;
  try {
    return new URL(s).protocol === 'https:' ? s : undefined;
  } catch {
    return undefined;
  }
};

async function getJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal, referrerPolicy: 'no-referrer', credentials: 'omit' });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

export const metUrl = (n: string) => `https://collectionapi.metmuseum.org/public/collection/v1/objects/${n}`;
export const cmaUrl = (n: string) => `https://openaccess-api.clevelandart.org/api/artworks/${n}?fields=id,title,creators,creation_date,technique,measurements,url`;

/** 국립중앙박물관 자료는 null 입니다 */
export async function fetchFacts(id: string, signal?: AbortSignal): Promise<Facts | null> {
  const [kind, n = ''] = id.split('-');
  if (!canCompare(id)) return null;
  if (kind === 'aic') {
    const a = await detail(Number(n), signal);
    return {
      title: text(a.title), artist: text(a.artist_display) ?? text(a.artist_title), date: text(a.date_display), medium: text(a.medium_display),
      dimensions: text(a.dimensions), url: `https://www.artic.edu/artworks/${n}`, publicDomain: a.is_public_domain === true, imageId: text(a.image_id),
    };
  }
  if (kind === 'met') {
    const o = await getJson(metUrl(n), signal);
    if (!isObj(o)) throw new Error('모양');
    return { title: text(o.title), artist: text(o.artistDisplayName), date: text(o.objectDate), medium: text(o.medium), dimensions: text(o.dimensions), url: https(o.objectURL) };
  }
  if (kind === 'cma') {
    const o = await getJson(cmaUrl(n), signal);
    const d = isObj(o) && isObj(o.data) ? o.data : null;
    if (!d) throw new Error('모양');
    const creators = Array.isArray(d.creators) ? d.creators.map((c) => (isObj(c) ? text(c.description) : undefined)).filter((x): x is string => !!x) : [];
    return { title: text(d.title), artist: creators.join(', ') || undefined, date: text(d.creation_date), medium: text(d.technique), dimensions: text(d.measurements), url: https(d.url) };
  }
  return null;
}

const cache = new Map<string, Promise<Facts | null>>();
/** 테스트에서만 씁니다 */
export const clearFactsCache = () => cache.clear();

export function loadFacts(id: string): Promise<Facts | null> {
  const hit = cache.get(id);
  if (hit) return hit;
  const signal = typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(15_000) : undefined;
  const p = fetchFacts(id, signal);
  // 받지 못하면 다음에 다시 시도합니다
  p.catch(() => cache.delete(id));
  cache.set(id, p);
  return p;
}

export type FactState = { status: 'done'; facts: Facts | null } | { status: 'failed' };

/** 받는 동안 null 입니다 */
export function useFacts(ids: string[]): Record<string, FactState> | null {
  const key = ids.join(',');
  const [state, setState] = useState<{ key: string; results: Record<string, FactState> }>({ key: '', results: {} });
  useEffect(() => {
    if (!key) return;
    let active = true;
    const list = key.split(',');
    void Promise.allSettled(list.map(loadFacts)).then((rs) => {
      if (!active) return;
      const results: Record<string, FactState> = {};
      rs.forEach((r, i) => {
        results[list[i]!] = r.status === 'fulfilled' ? { status: 'done', facts: r.value } : { status: 'failed' };
      });
      setState({ key, results });
    });
    return () => {
      active = false;
    };
  }, [key]);
  if (!key) return {};
  return state.key === key ? state.results : null;
}
