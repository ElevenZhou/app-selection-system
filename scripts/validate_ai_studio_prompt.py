#!/usr/bin/env python3
"""Validate a generated Google AI Studio game prompt file.

Checks the machine-checkable parts of the ai-studio-game-prompt skill's
self-review: structure, length, reference links, competitor names, and the
operator-chosen platform section. Prompts are intentionally light so Gemini keeps
creative room; this script does not judge gameplay quality.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

ROUNDS = ["## 1. 主提示词", "## 2. 第二轮：试玩修复", "## 3. 第三轮：上架打磨"]
SECTIONS = ["目标", "平台与技术", "核心循环", "核心规则", "微创新", "参考资料", "开工流程", "自由发挥", "首版不做"]
NAME_ALLOWED = ("目标", "参考资料")
MAX_LENGTH = 3000  # Chinese characters + Latin words


def prompt_length(text: str) -> int:
    return len(re.findall(r"[一-鿿]", text)) + len(re.findall(r"[A-Za-z0-9']+", text))


def contains_word(text: str, phrase: str) -> bool:
    return re.search(rf"(?<![A-Za-z]){re.escape(phrase)}(?![A-Za-z])", text, re.IGNORECASE) is not None


def split_rounds(text: str, problems: list[str]) -> list[str | None]:
    """Return the prompt body of each round, or None when it cannot be read."""
    positions = [text.find(f"\n{title}\n") for title in ROUNDS]
    bodies: list[str | None] = []
    for index, title in enumerate(ROUNDS):
        start = positions[index]
        if start < 0:
            problems.append(f"missing round heading '{title}'")
            bodies.append(None)
            continue
        later = [p for p in positions[index + 1:] if p > start]
        chunk = text[start: min(later) if later else len(text)]
        fences = [m.start() for m in re.finditer(r"^```", chunk, re.MULTILINE)]
        if not fences or not chunk[fences[0]:].startswith("```text"):
            problems.append(f"'{title}' has no ```text code block")
            bodies.append(None)
            continue
        if len(fences) != 2:
            problems.append(f"'{title}' has {len(fences)} code fence lines (expected 2); nested ``` breaks copy-paste")
            bodies.append(None)
            continue
        bodies.append(chunk[chunk.index("\n", fences[0]) + 1: fences[1]])
    return bodies


def split_sections(main: str, problems: list[str]) -> dict[str, str]:
    found = [(m.group(1).strip(), m.start(), m.end()) for m in re.finditer(r"^## (.+)$", main, re.MULTILINE)]
    names = [name for name, _, _ in found]
    for name in SECTIONS:
        if name not in names:
            problems.append(f"main prompt is missing section '## {name}'")
    present = [name for name in names if name in SECTIONS]
    if present != [name for name in SECTIONS if name in present]:
        problems.append("main prompt sections are out of order: " + ", ".join(present))
    sections: dict[str, str] = {}
    for index, (name, _, end) in enumerate(found):
        stop = found[index + 1][1] if index + 1 < len(found) else len(main)
        sections[name] = main[end:stop]
    return sections


def validate(text: str, competitors: list[str]) -> list[str]:
    problems: list[str] = []
    main, round2, round3 = split_rounds("\n" + text, problems)
    if main is None:
        return problems

    for title, body in ((ROUNDS[0], main), (ROUNDS[2], round3)):
        if body and "{{" in body:
            problems.append(f"'{title}' still contains an unfilled {{{{…}}}} placeholder")
    if round2 and "{{" in round2.replace("{{PLAYTEST_ISSUES}}", ""):
        problems.append(f"'{ROUNDS[1]}' contains a placeholder other than {{{{PLAYTEST_ISSUES}}}}")

    length = prompt_length(main)
    if length > MAX_LENGTH:
        problems.append(f"main prompt length is {length} (limit {MAX_LENGTH} Chinese characters + Latin words)")

    sections = split_sections(main, problems)

    if not re.search(r"https?://", sections.get("参考资料", "")):
        problems.append("'## 参考资料' has no link")

    elsewhere = [body for name, body in sections.items() if name not in NAME_ALLOWED]
    elsewhere += [body for body in (round2, round3) if body]
    for competitor in competitors:
        if any(contains_word(body, competitor) for body in elsewhere):
            problems.append(f"competitor name '{competitor}' appears outside '## 目标' / '## 参考资料'")

    tech = sections.get("平台与技术", "")
    if not re.search(r"^目标平台[：:]", tech, re.MULTILINE):
        problems.append("'## 平台与技术' is missing the operator line '目标平台：…'")
    if "参考产品" not in tech:
        problems.append("'## 平台与技术' does not ask Gemini to study the 参考产品 tech and backend")

    return problems


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("file", type=Path)
    parser.add_argument("--competitor", action="append", default=[], help="reference game name; repeatable")
    args = parser.parse_args()
    sys.stdout.reconfigure(encoding="utf-8")
    problems = validate(args.file.read_text(encoding="utf-8-sig"), args.competitor)
    for problem in problems:
        print(f"FAIL: {problem}")
    if problems:
        return 1
    print("OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
