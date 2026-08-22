import hashlib
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent


class LandingThemeRegressionTest(unittest.TestCase):
    def setUp(self):
        self.home = (ROOT / "index.html").read_text()
        self.styles = (ROOT / "styles.css").read_text()
        self.vercel_ignore = (ROOT / ".vercelignore").read_text()

    def test_landing_uses_blue_drip_brand_and_sleeper_message(self):
        self.assertIn('<body class="landing-page">', self.home)
        self.assertIn('<span>THE PANDA</span>', self.home)
        self.assertIn('<span>IS A SLEEPER.</span>', self.home)
        self.assertIn('<span class="gradient-text">HEX-INSPIRED.</span>', self.home)
        self.assertIn('<span>BUILT ON X1.</span>', self.home)
        self.assertIn('Quiet by design.', self.home)
        self.assertGreaterEqual(self.home.count('assets/blue-panda-head.png'), 2)
        self.assertIn('<meta property="og:image" content="assets/blue-panda-head.png" />', self.home)

    def test_signal_section_is_removed(self):
        self.assertNotIn('class="manifesto section"', self.home)
        self.assertNotIn('SMALL PAWS.', self.home)
        self.assertNotIn('LOUD FOOTPRINT.', self.home)
        self.assertNotIn('No boardroom energy.', self.home)

    def test_landing_ui_uses_pdrip_not_bamboo(self):
        self.assertNotIn('BAMBOO', self.home)
        self.assertIn('pDRIP', self.home)

    def test_landing_theme_is_blue_black_and_circle_free(self):
        self.assertIn('.landing-page {', self.styles)
        self.assertIn('--gold: #00b7ff;', self.styles)
        self.assertIn('--gold-2: #62cfff;', self.styles)
        self.assertIn('.landing-page .hero-frame {', self.styles)
        self.assertIn('border: 0;', self.styles)
        self.assertIn('border-radius: 0;', self.styles)
        self.assertIn('.landing-page .orbit { display:none; }', self.styles)
        self.assertIn('.landing-page .site-header nav { display:none; }', self.styles)

    def test_runtime_logo_is_exact_dashboard_asset_and_packaged(self):
        root_logo = ROOT / 'assets' / 'blue-panda-head.png'
        drip_logo = ROOT / 'drip' / 'assets' / 'blue-panda-head.png'
        self.assertTrue(root_logo.exists())
        self.assertEqual(hashlib.sha256(root_logo.read_bytes()).hexdigest(), hashlib.sha256(drip_logo.read_bytes()).hexdigest())
        self.assertIn('!assets/blue-panda-head.png', self.vercel_ignore)


if __name__ == '__main__':
    unittest.main()
