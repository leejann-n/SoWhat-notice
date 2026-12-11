"""Pretendard 가변 글꼴을 실제로 쓰는 글자·굵기만 남겨 두 조각으로 만든다 (QUALITY P1, D58).

실행: npm run fonts   (필요: pip install fonttools. 이 파일이 TTF 두 개와 pretendard.generated.ts를 만들고, woff2.mjs가 woff2로 압축한다)
- 글자 범위: 한글 KS X 1001 완성형 2,350자 + 한글 자모 + 영문·숫자·기호(라틴·문장부호·화살표·도형·전각 기호)
- 굵기: 400–800만 남긴다(앱이 쓰는 건 400·600·700·800). 이 범위 안의 모양은 원본과 똑같다.
- 조각 1(core): 영문·숫자·ASCII와, 앱 소스(app·components·lib·hooks, 테스트 제외)에 실제로 쓰인 글자. 첫 화면이 받는다.
- 조각 2(rest): 나머지. 사용자가 올린 공지에 그 글자가 있을 때만 브라우저가 받는다(unicode-range).
- 이 범위 밖의 글자(희귀 한글 등)는 글꼴 목록의 다음 글꼴(시스템 글꼴)로 대신 그려진다.
- 앱 문구를 바꿔 새 글자가 생기면 다시 실행한다. 안 해도 그 글자는 조각 2로 그려져 화면이 깨지지는 않는다.
"""
import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "node_modules/pretendard/dist/public/variable/PretendardVariable.ttf"
OUT_DIR = ROOT / "app/fonts"  # *.ttf는 임시 파일(woff2.mjs가 woff2로 만들고 지운다)
SOURCE_DIRS = ["app", "components", "lib", "hooks"]


def ksx1001_hangul() -> set[int]:
    """EUC-KR 완성형 한글 영역(0xB0A1–0xC8FE)의 2,350자"""
    chars: set[int] = set()
    for hi in range(0xB0, 0xC9):
        for lo in range(0xA1, 0xFF):
            try:
                chars.add(ord(bytes([hi, lo]).decode("euc-kr")))
            except UnicodeDecodeError:
                pass
    return chars


def ranges(*spans: tuple[int, int]) -> set[int]:
    return {c for a, b in spans for c in range(a, b + 1)}


OTHERS = ranges(
    (0x20, 0x7E),  # 영문·숫자·ASCII 기호
    (0xA0, 0xFF),  # 라틴-1 (·, ×, ÷ 등)
    (0x2010, 0x2027),  # 줄표·따옴표·말줄임표·글머리표
    (0x2030, 0x205E),  # 퍼밀·프라임 등 문장부호
    (0x20A9, 0x20A9),  # ₩
    (0x2190, 0x2199),  # 화살표
    (0x2260, 0x2260),  # ≠
    (0x2318, 0x2318),  # ⌘ (붙여넣기 안내)
    (0x2460, 0x24FF),  # 동그라미 숫자
    (0x25A0, 0x25FF),  # 도형 (●○■□▲▶ 등)
    (0x2600, 0x2606),  # ☀☁ 등
    (0x2713, 0x2716),  # ✓✕ 등
    (0x3000, 0x303F),  # CJK 문장부호 (「」『』 등)
    (0x3131, 0x318E),  # 한글 호환 자모 (ㄱ ㅏ 등)
    (0xFF01, 0xFF5E),  # 전각 기호 (＋ ～ 등)
)
ALL = ksx1001_hangul() | OTHERS


def used_in_source() -> set[int]:
    chars: set[int] = set()
    for d in SOURCE_DIRS:
        for f in (ROOT / d).rglob("*"):
            if f.suffix not in {".ts", ".tsx"} or ".test." in f.name or ".generated." in f.name:
                continue
            chars |= {ord(c) for c in f.read_text(encoding="utf-8", errors="ignore")}
    return chars


def css_ranges(codes: set[int]) -> str:
    """unicode-range 값 (연속한 글자는 한 범위로 합친다)"""
    out: list[str] = []
    xs = sorted(codes)
    start = prev = xs[0]
    for c in xs[1:] + [None]:  # type: ignore[list-item]
        if c is not None and c == prev + 1:
            prev = c
            continue
        out.append(f"U+{start:X}" if start == prev else f"U+{start:X}-{prev:X}")
        if c is not None:
            start = prev = c
    return ",".join(out)


def build(unicodes: set[int], out: Path) -> None:
    font = TTFont(SRC)
    opts = subset.Options()
    opts.layout_features = ["*"]
    opts.name_IDs = [1, 2, 3, 4, 6]
    opts.notdef_outline = True
    opts.glyph_names = False
    opts.hinting = False
    sub = subset.Subsetter(opts)
    sub.populate(unicodes=sorted(unicodes))
    sub.subset(font)
    # 글자를 줄인 뒤 굵기 범위를 줄인다(순서를 바꾸면 fontTools가 실패한다)
    font = instancer.instantiateVariableFont(font, {"wght": (400, 800)})
    font.save(out)
    print(f"{out.name}: TTF {out.stat().st_size / 1024:,.0f}KB, 글자 {len(font.getBestCmap()):,}개")


def write_loader(core: str, rest: str) -> None:
    """next/font는 옵션이 직접 쓴 문자열이어야 해서, 글꼴 불러오기 코드를 파일로 만든다"""
    text = f'''// 자동 생성: npm run fonts (scripts/fonts/subset.py). 직접 고치지 않는다.
// Pretendard 가변 글꼴(굵기 400–800)을 두 조각으로 나눠 자체 호스팅한다 (D31, D58).
// core(앱 문구에 쓰인 글자)만 미리 받고, rest는 공지 내용에 그 글자가 있을 때만 브라우저가 받는다(unicode-range).
import localFont from "next/font/local";

export const pretendard = localFont({{
  src: "./PretendardCore.woff2",
  variable: "--font-pretendard",
  weight: "400 800",
  display: "swap",
  preload: false, // 켜면 첫 화면 JS와 대역폭을 다퉈 LCP가 약 0.35초 늦어졌다(Lighthouse 모바일 3회, QUALITY P1)
  declarations: [{{ prop: "unicode-range", value: "{core}" }}],
}});

export const pretendardRest = localFont({{
  src: "./PretendardRest.woff2",
  variable: "--font-pretendard-rest",
  weight: "400 800",
  display: "swap",
  preload: false,
  declarations: [{{ prop: "unicode-range", value: "{rest}" }}],
}});
'''
    (OUT_DIR / "pretendard.generated.ts").write_text(text, encoding="utf-8")


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    core = {c for c in ALL if c <= 0x7E or c in used_in_source()}
    rest = ALL - core
    build(core, OUT_DIR / "PretendardCore.ttf")
    build(rest, OUT_DIR / "PretendardRest.ttf")
    write_loader(css_ranges(core), css_ranges(rest))
    print(f"core {len(core):,}자 / rest {len(rest):,}자")


if __name__ == "__main__":
    main()
