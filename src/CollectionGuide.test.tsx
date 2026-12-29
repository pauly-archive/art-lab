import { expect, test } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExhibitionWorks, CollectionGuide } from './CollectionGuide';
import { artworkImage } from './catalogue';
import index from './cmaGuide.json';

test('전시와 작품 식별자를 구별하고 공개 작품만 표시합니다',()=>{
  for (const [id,rows] of Object.entries(index.related)) {
    const html=renderToStaticMarkup(<ExhibitionWorks id={id}/>);
    expect(rows.length).toBeLessThanOrEqual(3);
    for(const row of rows) {
      expect(row.imageLicense).toBe('CC0');
      expect(artworkImage(row)).toMatch(/^https:\/\/openaccess-cdn\.clevelandart\.org\//);
      expect(html).toContain(row.image);
      expect(artworkImage({...row,id})).toBe('');
    }
  }
  expect(renderToStaticMarkup(<ExhibitionWorks id="nmk-94979"/>)).toBe('');
  expect(renderToStaticMarkup(<CollectionGuide id="cma-94979"/>)).toContain('oil on canvas');
});
