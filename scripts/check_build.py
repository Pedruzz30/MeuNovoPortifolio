#!/usr/bin/env python3
"""Structural checks for the built static portfolio. No runtime dependencies."""
from html.parser import HTMLParser
from pathlib import Path
import re

DIST = Path(__file__).resolve().parent.parent / "dist"


class PortfolioParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = []
        self.links = []
        self.images = []
        self.preloaded_images = []
        self.preloaded_fonts = []
        self.stylesheets = []
        self.hero_image = None
        self.main_count = 0
        self.h1_count = 0

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if data.get("id"):
            self.ids.append(data["id"])
        if tag == "a" and data.get("href"):
            self.links.append(data["href"])
        if tag == "img":
            self.images.append(data.get("src", ""))
            if "hero__figure" in data.get("class", "").split():
                self.hero_image = data
        if tag == "link" and data.get("rel") == "preload" and data.get("as") == "image":
            self.preloaded_images.append(data.get("href", ""))
        if tag == "link" and data.get("rel") == "preload" and data.get("as") == "font":
            assert "crossorigin" in data, "Font preload requires crossorigin"
            self.preloaded_fonts.append(data.get("href", ""))
        if tag == "link" and data.get("rel") == "stylesheet":
            self.stylesheets.append(data.get("href", ""))
        if tag == "main":
            self.main_count += 1
        if tag == "h1":
            self.h1_count += 1


def main():
    html = (DIST / "index.html").read_text(encoding="utf-8")
    parser = PortfolioParser()
    parser.feed(html)
    assert parser.main_count == 1, f"Expected one main, got {parser.main_count}"
    assert parser.h1_count == 1, f"Expected one h1, got {parser.h1_count}"
    assert len(set(parser.ids)) == len(parser.ids), "Duplicate HTML ids"
    for link in parser.links:
        if link.startswith("#"):
            assert link[1:] in parser.ids, f"Broken page anchor: {link}"
    for image in parser.images:
        assert image.endswith(".webp"), f"Unoptimized image reference: {image}"
        assert (DIST / image).resolve().is_file(), f"Image missing: {image}"
    assert parser.hero_image, "Missing hero portrait"
    assert parser.hero_image.get("src") == "./assets/images/PerfilFotoHeroIMG_cinematic.webp", "Incorrect hero asset"
    assert parser.hero_image.get("fetchpriority") == "high", "Hero portrait must have high priority"
    assert parser.hero_image.get("loading") != "lazy", "Hero portrait must not be lazy loaded"
    assert "./assets/images/FundoHeroIMG.webp" in parser.preloaded_images, "Missing hero background preload"
    for image in parser.preloaded_images:
        assert (DIST / image).is_file(), f"Preloaded image missing: {image}"
    assert parser.stylesheets == ["./css/portfolio.min.css"], "Expected one bundled stylesheet"
    css_path = DIST / parser.stylesheets[0]
    assert css_path.is_file(), "Missing CSS bundle"
    css = css_path.read_text(encoding="utf-8")
    font_urls = re.findall(r"url\(([^)]+\.woff2)\)", css)
    assert len(font_urls) == 10, f"Unexpected font declarations: {len(font_urls)}"
    for url in font_urls:
        assert (css_path.parent / url.strip("\"'")).resolve().is_file(), f"Missing font: {url}"
    assert len(parser.preloaded_fonts) == 2, "Expected two priority fonts"
    for url in parser.preloaded_fonts:
        assert (DIST / url).is_file(), f"Missing priority font: {url}"
    assert "fonts.googleapis.com" not in html and "fonts.gstatic.com" not in html
    assert "og:image" in html and "rel=\"canonical\"" in html, "Missing SEO metadata"
    assert "project-stories-title" in parser.ids, "Missing project studies"
    assert (DIST / "assets" / "favicon.svg").is_file(), "Missing favicon"
    for path in ["robots.txt", "sitemap.xml", ".nojekyll"]:
        assert (DIST / path).exists(), f"Missing deployment asset: {path}"
    print("Build structure and SEO checks passed.")


if __name__ == "__main__":
    main()
