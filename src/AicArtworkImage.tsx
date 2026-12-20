import { useEffect, useState } from 'react';
import { imageUrl } from './aic';
import { loadCommonsCopies, type CommonsCopy } from './commons';

export function AicArtworkImage({id,imageId,alt,className,large=false,sourceLink=true}: {id:number; imageId:string; alt:string; className:string; large?:boolean; sourceLink?:boolean}) {
  const [copies,setCopies]=useState<Record<string,CommonsCopy>|null>(null);
  const [failed,setFailed]=useState<string[]>([]);
  useEffect(()=>{
    let active=true;
    void loadCommonsCopies().then(data=>{if(active)setCopies(data);});
    return ()=>{active=false;};
  },[]);
  const copy=copies?.['aic-'+id];
  const official=imageUrl(imageId,large?843:400);
  const src = copies === null ? '' : [copy?.image,official].find(x=>x&&!failed.includes(x)) ?? '';
  return copies === null ? <p className="muted p-2 text-xs">이미지를 불러오는 중입니다.</p> : src ?
    <div>
      <img src={src} alt={alt} className={className} loading={large?'eager':'lazy'} referrerPolicy="no-referrer" onError={()=>setFailed(prev=>[...prev,src])}/>
      {copy&&src===copy.image ? <p className="faint text-xs">이미지: {sourceLink ? <a className="link" href={copy.source} target="_blank" rel="noreferrer">Wikimedia Commons</a> : "Wikimedia Commons"}, 공개 도메인</p> : null}
    </div> : <p className="muted p-3 text-xs">이미지를 불러오지 못했습니다.</p>;
}
