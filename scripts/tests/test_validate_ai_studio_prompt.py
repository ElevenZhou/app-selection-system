"""Tests for scripts/validate_ai_studio_prompt.py."""

from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPTS = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SCRIPTS))

from validate_ai_studio_prompt import validate  # noqa: E402

FIXTURE = (Path(__file__).parent / "fixtures" / "valid-prompt.md").read_text(encoding="utf-8")
COMPETITORS = ["Match Factory"]


def mutate(old: str, new: str) -> str:
    assert old in FIXTURE, old
    return FIXTURE.replace(old, new, 1)


def has(problems: list[str], needle: str) -> bool:
    return any(needle.lower() in p.lower() for p in problems)


class ValidateTests(unittest.TestCase):
    def test_valid_fixture_passes(self):
        self.assertEqual(validate(FIXTURE, COMPETITORS), [])

    def test_missing_section_reported(self):
        text = mutate("## 自由发挥\n", "")
        self.assertTrue(has(validate(text, COMPETITORS), "自由发挥"))

    def test_kickoff_section_required(self):
        start = FIXTURE.index("## 开工流程\n")
        end = FIXTURE.index("## 自由发挥\n")
        text = FIXTURE[:start] + FIXTURE[end:]
        self.assertTrue(has(validate(text, COMPETITORS), "开工流程"))

    def test_section_order_reported(self):
        text = mutate("## 目标\n", "## 占位\n").replace("## 核心循环\n", "## 目标\n", 1)
        text = text.replace("## 占位\n", "## 核心循环\n", 1)
        self.assertTrue(has(validate(text, COMPETITORS), "order"))

    def test_nested_fence_rejected(self):
        text = mutate("## 核心循环\n", "```json\n{}\n```\n## 核心循环\n")
        self.assertTrue(has(validate(text, COMPETITORS), "fence"))

    def test_length_limit_counts_chinese_characters(self):
        text = mutate("## 首版不做\n", "## 首版不做\n" + "字" * 5001 + "\n")
        self.assertTrue(has(validate(text, COMPETITORS), "5000"))

    def test_descriptive_words_allowed(self):
        text = mutate("清空所有商品即过关。", "消除要流畅、有趣，等等。清空所有商品即过关。")
        self.assertEqual(validate(text, COMPETITORS), [])

    def test_references_need_link(self):
        start = FIXTURE.index("- 商店页：")
        end = FIXTURE.index("## 自由发挥")
        text = FIXTURE[:start] + FIXTURE[end:]
        self.assertTrue(has(validate(text, COMPETITORS), "link"))

    def test_competitor_allowed_in_goal_and_references_only(self):
        self.assertEqual(validate(FIXTURE, ["Match Factory", "match-factory"]), [])
        text = mutate("请做得比", "照搬 Match Factory。请做得比")
        self.assertTrue(has(validate(text, COMPETITORS), "Match Factory"))
        later = mutate("然后自行检查", "参考 Match Factory 风格。然后自行检查")
        self.assertTrue(has(validate(later, COMPETITORS), "Match Factory"))

    def test_unfilled_placeholder_rejected(self):
        text = mutate("1. 主模式不计时。", "{{草案确认的 1–3 点}}")
        self.assertTrue(has(validate(text, COMPETITORS), "placeholder"))
        polish = mutate("加入简短的新手引导", "{{打磨项}}加入简短的新手引导")
        self.assertTrue(has(validate(polish, COMPETITORS), "placeholder"))

    def test_playtest_placeholder_allowed(self):
        self.assertIn("{{PLAYTEST_ISSUES}}", FIXTURE)
        self.assertEqual(validate(FIXTURE, COMPETITORS), [])

    def test_platform_needs_operator_choice(self):
        text = mutate("目标平台：【操作员填写：H5 网页 / 原生 Android / 原生 iOS / 跨端】\n", "")
        self.assertTrue(has(validate(text, COMPETITORS), "目标平台"))

    def test_platform_needs_reference_tech_research(self):
        text = mutate("请先分析参考产品使用的技术和后端", "请使用 React")
        self.assertTrue(has(validate(text, COMPETITORS), "参考产品"))

    def test_cli_exit_codes(self):
        script = SCRIPTS / "validate_ai_studio_prompt.py"
        with tempfile.TemporaryDirectory() as tmp:
            good = Path(tmp) / "good.md"
            good.write_text(FIXTURE, encoding="utf-8")
            bad = Path(tmp) / "bad.md"
            bad.write_text(mutate("## 自由发挥\n", ""), encoding="utf-8")
            ok = subprocess.run([sys.executable, str(script), str(good),
                                 "--competitor", "Match Factory"], capture_output=True, text=True,
                                encoding="utf-8")
            self.assertEqual(ok.returncode, 0, ok.stdout + ok.stderr)
            self.assertIn("OK", ok.stdout)
            fail = subprocess.run([sys.executable, str(script), str(bad)],
                                  capture_output=True, text=True, encoding="utf-8")
            self.assertEqual(fail.returncode, 1)
            self.assertIn("FAIL:", fail.stdout)


if __name__ == "__main__":
    unittest.main()
