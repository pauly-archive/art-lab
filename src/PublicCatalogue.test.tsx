import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicCatalogue } from './PublicCatalogue';
import type { MuseumItem } from './catalogue';

const item: MuseumItem = {id:'nmk-329',museum:'국립중앙박물관',title:'흑갈유 병',artist:'',date:'',image:'https://www.museum.go.kr/relic_image/P/700/123.jpg',imageLarge:'https://www.museum.go.kr/relic_image/P/123.jpg',url:'https://www.museum.go.kr/MUSEUM/contents/M0502000000.do?relicId=329',type:'소장품',imageLicense:'KOGL-1'};
const listing: MuseumItem = {...item,id:'nmk-330',title:'이미지 없는 소장품',image:'',imageLarge:'',imageLicense:''};
let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(()=>{
  Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
  localStorage.clear();
  host=document.createElement('div');
  document.body.appendChild(host);
  root=createRoot(host);
  vi.spyOn(window,'scrollTo').mockImplementation(()=>{});
  vi.stubGlobal('fetch',vi.fn(async (url:string)=>({
    ok:true, json:async()=>({updatedAt:'2026-12-20',items:url.includes('nmk-collection')?[item,listing]:[],copies:{}})
  })));
});
afterEach(async()=>{
  await act(async()=>root.unmount());
  host.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});
async function show(path='/'){
  await act(async()=>root.render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/" element={<PublicCatalogue/>}/><Route path="/museum/:museumItemId" element={<PublicCatalogue/>}/></Routes></MemoryRouter>));
  await act(async()=>{});
}
async function click(el:Element){
  await act(async()=>el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
  await act(async()=>{});
}

describe('public catalogue navigation',()=>{
  it('opens the artwork in the app and shows the source and full image without external navigation',async()=>{
    await show('/?museum=국립중앙박물관');
    expect(host.querySelector('img')?.getAttribute('src')).toBe(item.image);
    const link=host.querySelector('a[href^="/museum/nmk-329"]')!;
    expect(link).not.toBeNull();
    await click(link);
    expect(host.querySelector('h1')?.textContent).toBe(item.title);
    expect(host.querySelector('img')?.getAttribute('src')).toBe(item.imageLarge);
    expect(host.textContent).toContain('공공누리 제1유형');
    expect(host.querySelector('a[href="'+item.url+'"]')).not.toBeNull();
    const back=[...host.querySelectorAll('a')].find(a=>a.textContent==='목록으로')!;
    await click(back);
    expect(host.querySelector('h1')?.textContent).toBe('박물관과 미술관');
  });
  it('falls back to the thumbnail and then a readable error',async()=>{
    await show('/museum/nmk-329');
    const img=host.querySelector('img')!;
    await act(async()=>img.dispatchEvent(new Event('error')));
    expect(host.querySelector('img')?.getAttribute('src')).toBe(item.image);
    await act(async()=>host.querySelector('img')!.dispatchEvent(new Event('error')));
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toContain('이미지를 불러오지 못했습니다.');
  });
  it('filters out records with no licensed image',async()=>{
    await show('/?images=1');
    expect(host.textContent).toContain(item.title);
    expect(host.textContent).not.toContain(listing.title);
  });
});
