import { useState } from 'react';
import { artworkImage, type MuseumItem } from './catalogue';

/** 박물관 자료 이미지. 이용 조건이 확인된 주소만 쓰고, 큰 이미지가 안 되면 작은 이미지를, 그래도 안 되면 안내 글을 보여 줍니다 */
export function ArtImage({ item, large = false }: { item: MuseumItem; large?: boolean }) {
  const thumb = artworkImage(item);
  const full = artworkImage(item, true);
  const primary = large ? full : thumb;
  const alternate = large ? thumb : full;
  const [failed, setFailed] = useState<string[]>([]);
  const src = [primary,alternate].find(url => url && !failed.includes(url)) ?? '';
  return <div className={large ? 'flex min-h-48 items-center justify-center rounded-md bg-[var(--bg-subtle)]' : 'flex aspect-[4/3] items-center justify-center overflow-hidden bg-[var(--bg-subtle)]'}>
    {src ? <img key={src} src={src} alt={item.title} referrerPolicy="no-referrer" loading={large ? 'eager' : 'lazy'} decoding="async"
      className={large ? 'mx-auto max-h-[76vh] w-full object-contain' : 'size-full object-contain p-1'}
      onError={() => setFailed(prev => [...prev, src])} />
      : <p className="muted p-4 text-center text-xs">{primary ? '이미지를 불러오지 못했습니다.' : '공개 이미지가 확인되지 않았습니다.'}</p>}
  </div>;
}
