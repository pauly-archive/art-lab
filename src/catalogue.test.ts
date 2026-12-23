import { describe, expect, it } from 'vitest';
import { artworkImage, currentSavedItems, filterCatalogue, isItem, museumNotes, museumPath, type MuseumItem } from './catalogue';

const nmk: MuseumItem = {id:'nmk-329',museum:'국립중앙박물관',title:'흑갈유 병',artist:'',date:'',image:'https://www.museum.go.kr/relic_image/P/700/123.jpg',imageLarge:'https://www.museum.go.kr/relic_image/P/123.jpg',url:'https://www.museum.go.kr/MUSEUM/contents/M0502000000.do?relicId=329',type:'소장품',imageLicense:'KOGL-1'};
const aic: MuseumItem = {id:'aic-1',museum:'시카고 미술관',title:'Painting',artist:'Artist',date:'1900',image:'https://www.artic.edu/iiif/2/abc-123/full/400,/0/default.jpg',url:'https://www.artic.edu/artworks/1',type:'작품'};

describe('museum gallery',()=>{
  it('shows only approved NMK images',()=>{
    expect(artworkImage(nmk)).toBe(nmk.image);
    expect(artworkImage(nmk,true)).toBe(nmk.imageLarge);
    expect(artworkImage({...nmk,imageLicense:undefined})).toBe('');
    expect(artworkImage({...nmk,imageLicense:'KOGL-4'})).toBe('');
  });
  it('uses the allowed IIIF detail size',()=>{
    expect(artworkImage(aic,true)).toContain('/full/843,/');
    expect(artworkImage(aic)).toContain('/full/400,/');
  });
  it('uses an exact ID matched and independently licensed Commons copy',()=>{
    const copy={image:'https://thumb.wikimedia.org/wikipedia/commons/thumb/P/abc.jpg', source:'https://commons.wikimedia.org/wiki/File:Abc.jpg',license:'Public domain' as const};
    expect(artworkImage({...aic,commons:copy})).toBe(copy.image);
    expect(artworkImage({...aic,commons:{...copy,image:'https://bad.test/a.jpg'}})).toBe(aic.image);
    expect(artworkImage({...nmk,commons:copy})).toBe(nmk.image);
  });
  it('rejects unexpected sources and poster URLs',()=>{
    expect(artworkImage({...nmk,image:'https://other.test/relic_image/a.jpg'})).toBe('');
    expect(artworkImage({...aic,id:'aic-exhi-1'})).toBe('');
    expect(artworkImage({...aic,image:'http://www.artic.edu/iiif/2/abc/full/400,/0/default.jpg'})).toBe('');
    expect(artworkImage({...nmk,imageLarge:'https://other.test/large.jpg'},true)).toBe(nmk.image);
  });
  it('filters image records and sorts them first without deleting title-only records',()=>{
    const titleOnly = {...nmk,id:'nmk-330',image:''};
    expect(filterCatalogue([titleOnly,aic,nmk],'전체','전체','',false).map(x=>x.id)).toEqual([aic.id,nmk.id,titleOnly.id]);
    expect(filterCatalogue([titleOnly,aic,nmk],'전체','전체','',true)).toEqual([aic,nmk]);
    expect(filterCatalogue([aic,nmk],'전체','전체','artist',false)).toEqual([aic]);
  });
  it('keeps old saved records and uses current rights rather than stale cached URLs',()=>{
    const old = {...nmk,image:'',imageLicense:undefined};
    const saved=[{id:old.id,title:old.title,note:'기존 감상',item:old}];
    expect(isItem(old)).toBe(true);
    expect(currentSavedItems([nmk],saved)).toEqual([nmk]);
    expect(currentSavedItems([],[{...saved[0]!,item:nmk}])[0]?.image).toBe('');
    expect(saved[0]?.note).toBe('기존 감상');
  });
});

describe('my museum list',()=>{
  it('keeps only records with a note, newest first',()=>{
    const a={id:'a',title:'A',note:'좋았다',item:nmk}, b={id:'b',title:'B',note:'  ',item:aic}, c={id:'c',title:'C',note:'다시 보기',item:aic};
    expect(museumNotes([a,b,c]).map(r=>r.id)).toEqual(['c','a']);
    expect(museumNotes([])).toEqual([]);
  });
  it('encodes the detail path',()=>{
    expect(museumPath('nmk-329')).toBe('/museum/nmk-329');
    expect(museumPath('met 1/2')).toBe('/museum/met%201%2F2');
  });
});
