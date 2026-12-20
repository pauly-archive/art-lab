import { isObj, isStr } from './store';

export type CommonsCopy = { image: string; source: string; license: 'Public domain' | 'CC0' };
export function isCommonsCopy(x: unknown): x is CommonsCopy {
  if (!isObj(x) || !isStr(x.image) || !isStr(x.source) || (x.license !== 'Public domain' && x.license !== 'CC0')) return false;
  try {
    const image = new URL(x.image), source = new URL(x.source);
    return image.protocol === 'https:' && ['thumb.wikimedia.org','upload.wikimedia.org'].includes(image.host)
      && image.pathname.startsWith('/wikipedia/commons/') && !image.username && !image.password
      && source.protocol === 'https:' && source.host === 'commons.wikimedia.org' && source.pathname.startsWith('/wiki/File:')
      && !source.username && !source.password;
  } catch { return false; }
}
let pending: Promise<Record<string,CommonsCopy>> | undefined;
export function loadCommonsCopies() {
  if (pending) return pending;
  pending = fetch(import.meta.env.BASE_URL+'data/aic-images.json').then(async res=>{
    if (!res.ok) throw Error('Image catalogue unavailable');
    const data: unknown = await res.json();
    if (!isObj(data) || !isObj(data.copies)) throw Error('Invalid image catalogue');
    return Object.fromEntries(Object.entries(data.copies).filter((entry):entry is [string,CommonsCopy]=>/^aic-\d+$/.test(entry[0]) && isCommonsCopy(entry[1])));
  }).catch(()=>{
    pending=undefined;
    return {};
  });
  return pending;
}
