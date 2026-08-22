import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ENTRIES = ("drip", "drip-mobile")


class PandaDripUICopyTest(unittest.TestCase):
    def test_header_and_hero_copy_are_v1_pdrip_branding(self):
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertIn(
                '<span class="brand-copy"><strong>Panda DRIP</strong><span aria-hidden="true"></span></span>',
                html,
            )
            self.assertIn('<span class="eyebrow" aria-hidden="true"></span>', html)
            self.assertIn(
                '<h1 class="split-title"><span>Stake X1P.</span><span>Earn pDRIP.</span></h1>',
                html,
            )
            self.assertIn(
                '<p class="hero-lead">Stake X1P, build pDRIP weight, and watch activity-driven Sleepy Yield from one clear position view.</p>',
                html,
            )

    def test_only_top_right_wallet_control_is_visible(self):
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertIn('id="connectWallet" class="button wallet-connect"', html)
            self.assertIn(
                '<button class="button primary" type="button" data-wallet-menu hidden aria-hidden="true" tabindex="-1">',
                html,
            )
            self.assertIn('.wallet-connect{', html)
            self.assertIn('animation:wallet-glow 3.2s ease-in-out infinite', html)

    def test_pdrip_copy_replaces_bamboo_without_removing_bound_nodes(self):
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertNotIn("BAMBOO", html)
            self.assertIn('<div class="weight-unit">pDRIP</div>', html)
            self.assertEqual(html.count('class="weight-unit"'), 1)
            self.assertIn("Your pDRIP and rewards.", html)
            self.assertIn('.bamboo-mark{display:none}', html)

    def test_dynamic_runtime_copy_uses_pdrip_but_internal_names_remain_stable(self):
        for entry in ENTRIES:
            js = (ROOT / entry / "app.js").read_text()
            self.assertNotIn("BAMBOO", js)
            self.assertIn("describeBambooCelebration", js)
            self.assertIn("playBambooCelebration", js)
            self.assertIn("pDRIP secured", js)

    def test_desktop_hero_logo_is_larger_and_shifted_left(self):
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertIn(
                '@media(min-width:1025px){.hero-logo{width:290px;max-width:none;transform:translateX(-24px)}}',
                html,
            )
            self.assertIn('@media(max-width:520px){\n  .dashboard-market{display:none}', html)


if __name__ == "__main__":
    unittest.main()
