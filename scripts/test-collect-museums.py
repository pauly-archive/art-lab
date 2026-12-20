"""Rights and source-identity tests; never contact museum servers."""
import runpy
import tempfile
import unittest
from pathlib import Path
import json

ns = runpy.run_path(str(Path(__file__).with_name('collect-museums.py')))
approved = ns['approved_nmk_images']
verified = ns['verified_nmk_detail']
GALLERY = '<div class="gallery-top"><img src="/relic_image/P/123.jpg"></div><div class="gallery-thumbs"><img src="/relic_image//P/700/123.jpg"></div>'
LICENSE = '<div class="codeCopyright"><img class="new-img-opentype01" alt="공공누리 1유형"><a href="https://www.kogl.or.kr/info/licenseType1.do">출처표시</a></div>'
DETAIL = '<strong class="outveiw-tit">유물</strong>\nvar relSrcId = 123;\n'

class ImageTests(unittest.TestCase):
    def test_item_license_and_gallery(self):
        image = verified({'id':'nmk-123'}, DETAIL+GALLERY+LICENSE)
        self.assertEqual(image['imageLicense'], 'KOGL-1')
        self.assertEqual(image['image'], 'https://www.museum.go.kr/relic_image/P/700/123.jpg')
        self.assertEqual(image['imageLarge'], 'https://www.museum.go.kr/relic_image/P/123.jpg')

    def test_no_license(self):
        self.assertEqual(approved(GALLERY), {})
        self.assertEqual(approved(GALLERY+LICENSE.replace('1유형','4유형')), {})
        self.assertEqual(approved(GALLERY+LICENSE.replace('codeCopyright','footer')), {})

    def test_no_external_or_noncollection_image(self):
        self.assertEqual(approved(GALLERY.replace('/relic_image/', 'https://other.example/relic_image/')+LICENSE), {})
        self.assertEqual(approved(GALLERY.replace('gallery-top','logo')+LICENSE), {})

    def test_wrong_detail(self):
        with self.assertRaises(ValueError):
            verified({'id':'nmk-456'}, DETAIL+GALLERY+LICENSE)
        with self.assertRaises(ValueError):
            verified({'id':'nmk-123'}, GALLERY+LICENSE)

    def test_collection_refresh_preserves_image(self):
        output = ns['output']
        old = {'id':'nmk-123','image':'approved','imageLicense':'KOGL-1','imageCheckedAt':'today','imageAttemptedAt':'today'}
        glob = output.__globals__
        original = glob['OUT']
        with tempfile.TemporaryDirectory() as tmp:
            try:
                glob['OUT'] = Path(tmp)
                target = glob['OUT'] / 'nmk-collection.json'
                target.write_text(json.dumps({'items':[old]}))
                output('nmk-collection',[{'id':'nmk-123','title':'유물','image':''}])
                updated = json.loads(target.read_text())['items'][0]
                self.assertEqual(updated['image'], 'approved')
                self.assertEqual(updated['imageLicense'], 'KOGL-1')
                self.assertEqual(updated['title'], '유물')
            finally:
                glob['OUT'] = original

if __name__ == '__main__':
    unittest.main()
