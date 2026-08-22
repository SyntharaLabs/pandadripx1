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
        self.assertIn('<span class="gradient-text">ORIGINAL MECHANICS.</span>', self.home)
        self.assertNotIn('<span class="gradient-text">HEX-INSPIRED.</span>', self.home)
        self.assertIn('<span>BUILT ON X1.</span>', self.home)
        self.assertIn('Quiet by design.', self.home)
        self.assertGreaterEqual(self.home.count('assets/blue-panda-head.png?v=634b3574bf63'), 2)

    def test_social_preview_uses_absolute_versioned_blue_panda_card(self):
        social_url = 'https://pandadripx1.vercel.app/assets/panda-drip-social-blue-v2.png'
        social_card = ROOT / 'assets' / 'panda-drip-social-blue-v2.png'
        self.assertTrue(social_card.exists())
        self.assertEqual(hashlib.sha256(social_card.read_bytes()).hexdigest(), '701a0532313a06f2c3b573e56056e0260935d2a1652855579d3fd8a302ff7086')
        self.assertIn(f'<meta property="og:image" content="{social_url}" />', self.home)
        self.assertIn(f'<meta property="og:image:secure_url" content="{social_url}" />', self.home)
        self.assertIn('<meta property="og:image:width" content="1200" />', self.home)
        self.assertIn('<meta property="og:image:height" content="630" />', self.home)
        self.assertIn('<meta property="og:image:alt" content="Blue dripping Panda DRIP bear" />', self.home)
        self.assertIn('<meta name="twitter:card" content="summary_large_image" />', self.home)
        self.assertIn(f'<meta name="twitter:image" content="{social_url}" />', self.home)
        self.assertIn('!assets/panda-drip-social-blue-v2.png', self.vercel_ignore)

    def test_landing_footer_has_collapsed_notice_dropdown(self):
        independence = (
            "Panda DRIP is an independent protocol built on X1 with an original codebase. "
            "Its design was informed by long-term participation concepts used across crypto, "
            "including concepts popularized by HEX. Panda DRIP is not affiliated with, endorsed "
            "by, or sponsored by HEX, and does not use HEX code."
        )
        self.assertIn('<details><summary>Important notices</summary>', self.home)
        self.assertIn('PandaDrip Notice.', self.home)
        self.assertIn('Deposits, claims, reinvestments, exits, swaps, and protocol interactions', self.home)
        self.assertIn(independence, self.home)
        self.assertNotIn('<details open><summary>Important notices</summary>', self.home)
        self.assertIn('.landing-page footer details {', self.styles)
        self.assertIn('border:1px solid rgba(0,183,255,.2);', self.styles)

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
        self.assertEqual(
            hashlib.sha256(root_logo.read_bytes()).hexdigest(),
            '634b3574bf631b5c529abbbc3210f6435f015b049410d31cb34bcfcf3570aba8',
        )
        self.assertEqual(hashlib.sha256(root_logo.read_bytes()).hexdigest(), hashlib.sha256(drip_logo.read_bytes()).hexdigest())
        mobile_logo = ROOT / 'drip-mobile' / 'assets' / 'blue-panda-head.png'
        self.assertEqual(hashlib.sha256(root_logo.read_bytes()).hexdigest(), hashlib.sha256(mobile_logo.read_bytes()).hexdigest())
        self.assertIn('!assets/blue-panda-head.png', self.vercel_ignore)


if __name__ == '__main__':
    unittest.main()
