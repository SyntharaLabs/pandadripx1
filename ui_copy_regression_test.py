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
            self.assertIn("Your DRIP rewards", html)
            self.assertNotIn("Your pDRIP and rewards.", html)
            self.assertIn('.bamboo-mark{display:none}', html)

    def test_dashboard_uses_landing_blue_black_visual_tokens(self):
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertIn('--gold:#00b7ff;', html, entry)
            self.assertIn('--gold-light:#62cfff;', html, entry)
            self.assertIn('--gold-deep:#065a78;', html, entry)
            self.assertIn('--line:#18303b;', html, entry)
            self.assertIn('--portal-gold:#00b7ff;', html, entry)
            self.assertNotIn('rgba(216,173,87', html, entry)
            self.assertNotIn('rgba(240,207,133', html, entry)

    def test_dashboard_footer_has_collapsed_notice_dropdown(self):
        independence = (
            "Panda DRIP is an independent protocol built on X1 with an original codebase. "
            "Its design was informed by long-term participation concepts used across crypto, "
            "including concepts popularized by HEX. Panda DRIP is not affiliated with, endorsed "
            "by, or sponsored by HEX, and does not use HEX code."
        )
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertIn('<details><summary>Important notices</summary>', html, entry)
            self.assertIn('PandaDrip Notice.', html, entry)
            self.assertIn('Deposits, claims, reinvestments, exits, swaps, and protocol interactions', html, entry)
            self.assertIn(independence, html, entry)
            self.assertNotIn('<details open><summary>Important notices</summary>', html, entry)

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

    def test_mobile_hero_logo_is_visible_top_right_without_overlap(self):
        expected = (
            '.hero-copy{padding-top:122px}.hero-art{display:grid;position:absolute;right:-6px;top:28px;'
            'width:clamp(88px,27vw,104px);height:clamp(88px,27vw,104px);min-height:0;'
            'place-items:center;pointer-events:none}.hero-art .hero-logo{width:100%;max-width:none;transform:none}'
        )
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertNotIn('.hero-art{display:none}', html, entry)
            self.assertIn(expected, html, entry)

    def test_position_summary_is_simplified_without_removing_bound_nodes(self):
        for entry in ENTRIES:
            html = (ROOT / entry / "index.html").read_text()
            self.assertIn('<div class="hero-stats" hidden aria-hidden="true"', html)
            self.assertIn('<span class="label bamboo-label">Your DRIP ', html)
            self.assertIn('<div class="weight-unit">pDRIP</div>', html)
            self.assertIn('<span class="label">Total X1P converted to DRIP</span>', html)
            self.assertIn('<section class="protocol-strip" aria-label="Protocol facts">', html, entry)
            self.assertIn('.weight-value{font-size:clamp(29px,9.6vw,40px);white-space:nowrap;overflow-wrap:normal}', html, entry)
            self.assertIn('<a class="hero-link" href="#how" hidden aria-hidden="true" tabindex="-1">Explore the mechanics</a>', html)
            self.assertIn('.quickfacts{grid-column:1/-1;display:grid;grid-template-columns:repeat(2,minmax(0,1fr))', html)
            self.assertGreater(html.index('<section class="protocol-strip"'), html.index('<section class="card how" id="how">'))
            self.assertIn('background:linear-gradient(145deg,rgba(8,19,26,.9),rgba(5,9,12,.82))', html)
            self.assertIn('.protocol-strip .label{color:#62cfff}', html)

    def test_live_total_drip_uses_existing_protocol_weight(self):
        for entry in ENTRIES:
            js = (ROOT / entry / "app.js").read_text()
            self.assertIn("facts[3].textContent = `${formatXnmDisplay(protocol.totalGlowWeight)} pDRIP`;", js)
            self.assertNotIn("facts[3].textContent = `${formatXnmDisplay(protocol.vaultXnm)} X1P`;", js)


if __name__ == "__main__":
    unittest.main()
