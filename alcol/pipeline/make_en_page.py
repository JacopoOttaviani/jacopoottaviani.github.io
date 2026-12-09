"""Writes the English pages from the Italian ones: ../en/index.html from ../it/index.html (the map) and
../en/costs/index.html from ../it/costi/index.html (the cost of alcohol). Same markup, scripts and styles (../app.css, ../app.js,
../costi.css and ../costi.js are shared and read the page's lang), with the Italian text swapped for the English below.
Run it after every change to an Italian page. It stops, and writes nothing, if
- an Italian passage it translates is no longer in the Italian page, or is there more times than expected, so the two
  pages never drift apart silently;
- an English passage has lost a number of its Italian (1.306 and 1,306 count as the same number);
- Italian is left in the English page, outside the passages marked lang="it" (titles of Italian documents and the like).
usage: python3 make_en_page.py"""
import os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, HERE)
from en_texts import PAGES   # {italian page: (english page, [(italian, english), ...])}


def digits(s):
    """the numbers of a text, separators dropped: 1.306 and 1,306 are both 1306; 74,5 and 74.5 both 745"""
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"(?<=\d)[.,](?=\d)", "", s)
    return re.findall(r"\d+", s)


# words that only Italian has, to catch a passage left untranslated; lang="it" passages are skipped
ITALIAN = re.compile(r"\b(della|delle|degli|dalla|dalle|nella|nelle|sono|anche|perché|quanti|ogni|mappa|morti|ricoveri|regioni|"
                     r"fonte|fonti|abitanti|anni|tutti|tutte|quelli|quella|questo|questa|cosa|dove|più)\b", re.I)


def leftovers(html):
    body = re.sub(r"<script.*?</script>|<style.*?</style>", " ", html, flags=re.S)
    # drop elements marked lang="it" (they may nest one level: <i lang="it">…</i>, <span lang="it">…</span>, <a … lang="it">…</a>)
    body = re.sub(r'<(\w+)[^>]*\blang="it"[^>]*>.*?</\1>', " ", body, flags=re.S)
    attrs = " ".join(re.findall(r'(?:aria-label|title|content|alt)="([^"]*)"', body))
    text = re.sub(r"<[^>]+>", " ", body) + " " + attrs
    text = re.sub(r"https?://\S+", " ", text)
    return sorted({m.group(0).lower() for m in ITALIAN.finditer(text)})


def build(src, dst, pairs):
    html = open(os.path.join(ROOT, src), encoding="utf-8").read()
    bad = []
    for item in pairs:
        it, en, n = (item + (1,))[:3] if len(item) == 2 else item
        c = html.count(it)
        if c != n:
            bad.append(f"{src}: found {c} times, expected {n}: {it[:90]!r}")
            continue
        miss = [d for d in digits(it) if d not in digits(en)]
        if miss:
            bad.append(f"{src}: numbers missing from the English {miss}: {it[:90]!r}")
            continue
        html = html.replace(it, en)
    if not bad:
        left = leftovers(html)
        if left:
            bad.append(f"{dst}: Italian words left: {left}")
    return html, bad


def main():
    out, bad = {}, []
    for src, (dst, pairs) in PAGES.items():
        if not os.path.exists(os.path.join(ROOT, src)):
            continue
        html, b = build(src, dst, pairs)
        out[dst] = html
        bad += b
    if bad:
        print("\n".join(bad))
        sys.exit("make_en_page: nothing written")
    for dst, html in out.items():
        p = os.path.join(ROOT, dst)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "w", encoding="utf-8").write(html)
        print("wrote", dst)


if __name__ == "__main__":
    main()
