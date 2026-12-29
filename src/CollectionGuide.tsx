import index from './cmaGuide.json';
import { ArtImage } from './ArtImage';
import type { MuseumItem } from './catalogue';

const related: Record<string,MuseumItem[]> = index.related;
const guides: Record<string,{material:string; culture:string; size:string}> = index.guides;

export function ExhibitionWorks({id}:{id:string}) {
  const rows = related[id];
  if (!/^cma-exhi-\d+$/.test(id) || !rows?.length) return null;
  return <section aria-label="전시 참여 작품" className="space-y-4">
    <h2 className="font-semibold">전시 참여 작품</h2>
    {rows.map(item=><figure key={item.id}>
      <ArtImage item={item} large />
      <figcaption className="mt-2 text-sm"><a className="link" href={item.url} target="_blank" rel="noreferrer">{item.title}</a>
        <p>{[item.artist,item.date].filter(Boolean).join(', ')}</p>
        <p className="muted">클리블랜드 미술관 CC0</p>
      </figcaption>
    </figure>)}
  </section>;
}

export function CollectionGuide({id}:{id:string}) {
  const data = guides[id];
  if (!/^cma-\d+$/.test(id) || !data) return null;
  const {material,culture,size}=data;
  const hint = /oil on/i.test(material) ? '유화의 밝은 부분과 그늘진 부분에서 붓 자국과 색의 경계가 어떻게 달라지는지 살펴봅니다.'
    : /gold/i.test(material) ? '금색이 쓰인 곳과 주변 색을 비교해 시선이 어디에 모이는지 살펴봅니다.'
    : /bronze|marble|stone|wood/i.test(material) ? '재료의 표면을 따라 빛과 그림자가 형태를 어떻게 드러내는지 살펴봅니다.'
    : '작품의 실제 크기를 떠올리며 화면에서 반복되는 형태와 재료의 질감을 살펴봅니다.';
  return <section className="my-4 space-y-2 text-sm">
    <h2 className="font-semibold">작품 감상</h2>
    <dl>{[['문화권',culture],['재료와 기법',material],['치수',size]].map(([label,value])=>value ?
      <div key={label} className="grid grid-cols-[6rem_1fr] gap-2"><dt className="muted">{label}</dt><dd>{value}</dd></div>:null)}</dl>
    <p>{hint}</p>
  </section>;
}

export const hasWorks = (id:string) => /^cma-exhi-\d+$/.test(id) && !!related[id]?.length;
