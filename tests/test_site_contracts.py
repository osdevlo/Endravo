"""Static-site unit checks: validate generated document contracts without a browser."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urlsplit
import unittest

ROOT = Path(__file__).resolve().parents[1]

class Document(HTMLParser):
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.ids, self.duplicates, self.links, self.assets = set(), [], [], []
        self.language = None
        self.titles = self.headings = 0
        self.feed(path.read_text())
    def handle_starttag(self, tag, pairs):
        a = dict(pairs)
        if tag == 'html': self.language = a.get('lang')
        if tag == 'title': self.titles += 1
        if tag == 'h1': self.headings += 1
        if 'id' in a:
            if a['id'] in self.ids: self.duplicates.append(a['id'])
            self.ids.add(a['id'])
        if tag == 'a' and 'href' in a: self.links.append(a['href'])
        if tag in ('img', 'script') and 'src' in a: self.assets.append(a['src'])
        if tag == 'link' and a.get('rel') in ('stylesheet', 'icon') and 'href' in a: self.assets.append(a['href'])

class PrimaryNav(HTMLParser):
    """The links in a page's top bar (the nav labelled Primary navigation), as (href, text)."""
    def __init__(self, path):
        super().__init__(convert_charrefs=True)
        self.links, self.depth, self.href, self.text = [], 0, None, ''
        self.feed(path.read_text())
    def handle_starttag(self, tag, pairs):
        a = dict(pairs)
        if tag == 'nav' and a.get('aria-label') == 'Primary navigation': self.depth = 1
        elif tag == 'nav' and self.depth: self.depth += 1
        if self.depth and tag == 'a': self.href, self.text = a.get('href'), ''
    def handle_data(self, data):
        if self.href is not None: self.text += data
    def handle_endtag(self, tag):
        if tag == 'a' and self.href is not None:
            self.links.append((self.href, ' '.join(self.text.split()))); self.href = None
        if tag == 'nav' and self.depth: self.depth -= 1

class PublicSiteContracts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.docs = {p.name: Document(p) for p in ROOT.glob('*.html')}
    def test_each_page_has_language_title_and_one_primary_heading(self):
        for name, doc in self.docs.items():
            with self.subTest(page=name):
                self.assertTrue(doc.language)
                self.assertEqual(doc.titles, 1)
                self.assertEqual(doc.headings, 1)
    def test_local_navigation_resolves_files_and_sections(self):
        for name, doc in self.docs.items():
            for href in doc.links:
                url = urlsplit(href)
                if url.scheme or url.netloc: continue
                target = unquote(url.path) or name
                with self.subTest(page=name, href=href):
                    self.assertTrue((ROOT / target).exists(), 'Broken local link')
                    if url.fragment and target.endswith('.html'):
                        self.assertIn(url.fragment, self.docs[target].ids, 'Broken section link')
    def test_local_images_scripts_and_styles_exist(self):
        for name, doc in self.docs.items():
            for src in doc.assets:
                url = urlsplit(src)
                if url.scheme or url.netloc: continue
                with self.subTest(page=name, src=src):
                    self.assertTrue((ROOT / unquote(url.path)).is_file(), 'Missing asset')
    def test_section_ids_are_unique(self):
        for name, doc in self.docs.items():
            with self.subTest(page=name): self.assertEqual(doc.duplicates, [])
    def test_landing_top_bar_has_only_features_beta_coming_soon_and_log_in(self):
        self.assertEqual(PrimaryNav(ROOT / 'index.html').links, [
            ('#features', 'Features'), ('#beta', 'Beta features'), ('#coming-soon', 'Coming soon'),
            ('https://dashboard.endravo.app', 'Log in')])
        doc = self.docs['index.html']
        for section in ('features', 'beta', 'coming-soon'):
            with self.subTest(section=section): self.assertIn(section, doc.ids)
        text = (ROOT / 'index.html').read_text()
        for phrase in ('Coaching, now in beta.', 'Coaching is in beta, so some parts may change.',
                       '<strong>Android app</strong>', '<strong>Wear OS app</strong>',
                       '<strong>COROS</strong>', '<strong>Suunto</strong>', 'not available yet'):
            with self.subTest(phrase=phrase): self.assertIn(phrase, text)
    def test_privacy_policy_covers_connected_services(self):
        doc = self.docs['privacy-policy.html']
        for section in ('strava', 'garmin', 'garmin-ai', 'coros'):
            with self.subTest(section=section): self.assertIn(section, doc.ids)
        text = (ROOT / 'privacy-policy.html').read_text()
        for phrase in ('AI Transparency Statement for Garmin data', 'does not sell, rent, or trade Garmin data',
                       'never used to train, evaluate, or improve', 'Disconnect Garmin', 'Disconnect COROS',
                       'Who processes Garmin data', 'https://www.garmin.com/en-US/privacy/connect/policy/',
                       'https://us.coros.com/privacy', 'mailto:info@osvaldolopez.us?subject=Garmin%20data%20request'):
            with self.subTest(phrase=phrase): self.assertIn(phrase, text)

if __name__ == '__main__': unittest.main()
