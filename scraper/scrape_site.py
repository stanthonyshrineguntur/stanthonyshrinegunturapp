"""
Full-fidelity Playwright + BeautifulSoup4 scraper for St. Anthony Shrine, Guntur
Target: https://www.stanthonyshrineguntur.com (New Google Sites)

Extracts:
- Official header/favicon logo -> data/assets/shrine-logo.png (+ mobile app icon copies)
- All site images (content <img>, CSS background-image banners, icons) archived by SHA-256 byte hash
- All 16+ Telugu, English (/home*), and shared bilingual pages
- Collapsed accordion contents (expanded via Playwright click before extraction)
- Embedded widgets (YouTube, Google Forms, Vatican News, CatholicGallery, Google Maps, custom tickers)
- Bilingual slug pairing (te <-> en) and change-aware manifest.json
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import ssl
import sys
import urllib.request
from collections import deque
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urljoin, urlparse

import requests
from bs4 import BeautifulSoup, Tag
from PIL import Image
from playwright.sync_api import Page, sync_playwright

BASE_URL = "https://www.stanthonyshrineguntur.com"
ALLOWED_HOST = "www.stanthonyshrineguntur.com"
TELUGU_RE = re.compile(r"[\u0C00-\u0C7F]")
BG_URL_RE = re.compile(r'url\(["\']?(https?://[^"\')\s]+)["\']?\)')
YOUTUBE_ID_RE = re.compile(
    r"(?:youtube\.com/(?:embed/|watch\?v=|shorts/)|youtu\.be/)([A-Za-z0-9_-]{11})"
)

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
ASSETS_DIR = DATA_DIR / "assets"
MOBILE_IMAGES_DIR = ROOT_DIR / "mobile" / "assets" / "images"
MOBILE_BUNDLED_ASSETS_TS = ROOT_DIR / "mobile" / "src" / "data" / "bundledAssets.ts"

# Canonical route mapping for clean ASCII IDs while keeping exact Google Sites paths
CANONICAL_ID_MAP = {
    "/": "home",
    "/సవగత": "home",
    "/home": "home",
    "/మతరణల-సదశ": "bishops-message",
    "/home/most-rev-bishops-message": "bishops-message",
    "/వచరణ-గరవల-సదశ": "rectors-message",
    "/home/shrine-rectors-message": "rectors-message",
    "/అనదన-పరరథనల": "prayers",
    "/home/prayers": "prayers",
    "/దవయబలపజ": "order-of-mass",
    "/home/the-order-of-mass": "order-of-mass",
    "/జపమల": "holy-rosary",
    "/home/holy-rosary": "holy-rosary",
    "/పరశదధ-సలవ-మరగమ": "stations-of-cross",
    "/home/stations-of-the-cross": "stations-of-cross",
    "/సతయపదశ-సకషపమ": "catechism",
    "/home/catechism-of-the-catholic-church": "catechism",
    "/పజ-కరయకరమమల": "shrine-timings",
    "/home/shrine-timings": "shrine-timings",
    "/మమ": "about-us",
    "/home/about-us": "about-us",
    "/పనత-అతనవర-ఆతమగత": "aathmageetham",
    "/home/punitha-anthony-vaari-aathmageetham": "aathmageetham",
    "/అదభతల-miracles": "miracles",
    "/vatican-news": "vatican-news",
    "/gallery": "gallery",
    "/feedback": "feedback",
    "/సపరదచడ": "contact-us",
    "/home/contact-us": "contact-us",
}

SHARED_PATHS = {
    "/అదభతల-miracles",
    "/vatican-news",
    "/gallery",
    "/feedback",
}

REQUEST_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    )
}


def normalize_path(raw_url: str) -> str | None:
    """Normalize internal URLs to decoded site paths without trailing slashes or fragments."""
    if not raw_url:
        return None
    raw_url = raw_url.strip()
    if raw_url.startswith(("mailto:", "tel:", "javascript:", "#")):
        return None

    full = urljoin(BASE_URL, raw_url)
    parsed = urlparse(full)
    if parsed.netloc and parsed.netloc.lower() not in {
        ALLOWED_HOST,
        "stanthonyshrineguntur.com",
    }:
        return None

    path = unquote(parsed.path or "/")
    if not path.startswith("/"):
        path = "/" + path
    if len(path) > 1 and path.endswith("/"):
        path = path.rstrip("/")

    # Deduplicate site root '/' with '/సవగత'
    if path == "/":
        return "/సవగత"
    return path


def has_telugu(text: str) -> bool:
    return bool(TELUGU_RE.search(text or ""))


def clean_text(text: str) -> str:
    return re.sub(r"[ \t\r\f\v]+", " ", (text or "").replace("\xa0", " ")).strip()


def clean_multiline(text: str) -> str:
    lines = [clean_text(line) for line in (text or "").splitlines()]
    lines = [line for line in lines if line]
    joined = "\n".join(lines)
    return re.sub(r"(\d)\n(\d)", r"\1\2", joined)


def make_page_id(path: str, lang: str) -> str:
    base_slug = CANONICAL_ID_MAP.get(path)
    if not base_slug:
        ascii_part = re.sub(r"[^a-z0-9-]+", "-", path.lower()).strip("-")
        if not ascii_part:
            ascii_part = hashlib.sha1(path.encode("utf-8")).hexdigest()[:10]
        base_slug = ascii_part
    return f"{lang}-{base_slug}"


def unwrap_google_redirect(url: str) -> str:
    """Unwrap Google Sites https://www.google.com/url?q=... redirects."""
    if not url:
        return ""
    parsed = urlparse(url)
    if "google.com" in parsed.netloc and parsed.path == "/url":
        from urllib.parse import parse_qs

        qs = parse_qs(parsed.query)
        target = qs.get("q", qs.get("url", [None]))[0]
        if target:
            return target
    return url


SYSTEM_SSL_CTX = ssl.create_default_context()


def download_bytes(
    url: str, session: requests.Session, page: Page | None = None
) -> bytes | None:
    if not url or url.startswith("data:"):
        return None
    try:
        resp = session.get(url, timeout=20)
        if resp.status_code == 200 and resp.content:
            return resp.content
    except Exception:
        pass
    try:
        req = urllib.request.Request(url, headers=REQUEST_HEADERS)
        with urllib.request.urlopen(req, context=SYSTEM_SSL_CTX, timeout=20) as r:
            if r.status == 200:
                return r.read()
    except Exception:
        pass
    if page is not None:
        try:
            api_resp = page.context.request.get(url, timeout=20000)
            if api_resp.ok:
                return api_resp.body()
        except Exception:
            pass
    return None


def save_logo_variants(raw_bytes: bytes) -> dict[str, Any]:
    """Save official scraped logo to data/assets/shrine-logo.png and mobile icon sizes."""
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    MOBILE_IMAGES_DIR.mkdir(parents=True, exist_ok=True)

    img = Image.open(BytesIO(raw_bytes)).convert("RGBA")

    # Save clean 512x512 RGBA PNG preserving transparency for UI header & splash
    logo_512 = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    fitted = img.copy()
    fitted.thumbnail((512, 512), Image.Resampling.LANCZOS)
    ox = (512 - fitted.width) // 2
    oy = (512 - fitted.height) // 2
    logo_512.paste(fitted, (ox, oy), fitted)

    shrine_logo_path = ASSETS_DIR / "shrine-logo.png"
    logo_512.save(shrine_logo_path, format="PNG", optimize=True)
    logo_512.save(MOBILE_IMAGES_DIR / "shrine-logo.png", format="PNG", optimize=True)
    logo_512.save(MOBILE_IMAGES_DIR / "splash-icon.png", format="PNG", optimize=True)

    # iOS app icon requires opaque 1024x1024 PNG (deep shrine charcoal-maroon backdrop)
    icon_1024 = Image.new("RGB", (1024, 1024), (18, 9, 7))
    fitted_icon = img.copy()
    fitted_icon.thumbnail((840, 840), Image.Resampling.LANCZOS)
    ix = (1024 - fitted_icon.width) // 2
    iy = (1024 - fitted_icon.height) // 2
    icon_1024.paste(fitted_icon, (ix, iy), fitted_icon)
    icon_1024.save(MOBILE_IMAGES_DIR / "icon.png", format="PNG", optimize=True)

    # Android adaptive foreground (safe-zone padded inside 1024x1024 transparent canvas)
    adaptive_1024 = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
    fitted_adaptive = img.copy()
    fitted_adaptive.thumbnail((660, 660), Image.Resampling.LANCZOS)
    ax = (1024 - fitted_adaptive.width) // 2
    ay = (1024 - fitted_adaptive.height) // 2
    adaptive_1024.paste(fitted_adaptive, (ax, ay), fitted_adaptive)
    adaptive_1024.save(
        MOBILE_IMAGES_DIR / "adaptive-icon.png", format="PNG", optimize=True
    )

    return {
        "filename": "shrine-logo.png",
        "width": img.width,
        "height": img.height,
        "sha256": hashlib.sha256(shrine_logo_path.read_bytes()).hexdigest()[:16],
    }


def archive_image(
    url: str,
    session: requests.Session,
    page: Page,
    url_cache: dict[str, dict[str, Any]],
    asset_registry: dict[str, dict[str, Any]],
    source_path: str,
) -> dict[str, Any] | None:
    """Download, optimize for mobile/GitHub, and store deterministically by source SHA-256."""
    if not url or url.startswith("data:"):
        return None
    if url in url_cache:
        meta = url_cache[url]
        if source_path not in meta["source_pages"]:
            meta["source_pages"].append(source_path)
        return meta

    raw = download_bytes(url, session, page)
    if not raw or len(raw) < 120:
        return None

    digest = hashlib.sha256(raw).hexdigest()[:16]

    try:
        with Image.open(BytesIO(raw)) as im:
            orig_w, orig_h = im.size
            fmt = (im.format or "PNG").upper()
            # Skip 1x1 tracking pixels
            if orig_w <= 2 and orig_h <= 2:
                return None

            has_alpha = False
            if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                rgba = im.convert("RGBA")
                extrema = rgba.getchannel("A").getextrema()
                has_alpha = extrema[0] < 250

            if fmt == "GIF":
                ext = "gif"
                out_bytes = raw
                width, height = orig_w, orig_h
            elif has_alpha:
                ext = "png"
                work = im.convert("RGBA")
                if work.width > 1080 or work.height > 1080:
                    work.thumbnail((1080, 1080), Image.Resampling.LANCZOS)
                width, height = work.size
                buf = BytesIO()
                work.save(buf, format="PNG", optimize=True)
                out_bytes = buf.getvalue()
            else:
                ext = "jpg"
                work = im.convert("RGB")
                if work.width > 1000 or work.height > 1000:
                    work.thumbnail((1000, 1000), Image.Resampling.LANCZOS)
                width, height = work.size
                buf = BytesIO()
                work.save(buf, format="JPEG", quality=78, optimize=True, progressive=True)
                out_bytes = buf.getvalue()
    except Exception:
        return None

    filename = f"img_{digest}.{ext}"
    dest = ASSETS_DIR / filename
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    if not dest.exists():
        dest.write_bytes(out_bytes)

    if filename in asset_registry:
        meta = asset_registry[filename]
        if source_path not in meta["source_pages"]:
            meta["source_pages"].append(source_path)
    else:
        meta = {
            "filename": filename,
            "width": width,
            "height": height,
            "bytes": len(out_bytes),
            "sha256": digest,
            "source_pages": [source_path],
        }
        asset_registry[filename] = meta

    url_cache[url] = meta
    return meta


def wait_and_expand_page(page: Page) -> None:
    """Scroll full page and click every collapsed accordion until DOM stabilizes."""
    try:
        page.wait_for_load_state("networkidle", timeout=4000)
    except Exception:
        pass
    page.wait_for_timeout(600)

    # Incremental scroll to trigger any lazy images/carousels/widgets
    total_height = page.evaluate("() => document.body.scrollHeight || 2000")
    pos = 0
    while pos < total_height:
        pos += 600
        page.evaluate(f"window.scrollTo(0, {pos})")
        page.wait_for_timeout(200)
        total_height = page.evaluate("() => document.body.scrollHeight || 2000")
    page.evaluate("window.scrollTo(0, 0)")
    page.wait_for_timeout(300)

    # Expand all visible collapsed accordions inside sections via JS click (avoids hidden duplicate timeouts)
    for _ in range(4):
        clicked_count = page.evaluate(
            """() => {
                let count = 0;
                const btns = document.querySelectorAll('section div[role="button"][aria-expanded="false"]');
                btns.forEach(btn => {
                    if (btn.offsetParent !== null) {
                        btn.click();
                        count += 1;
                    }
                });
                return count;
            }"""
        )
        if not clicked_count:
            break
        page.wait_for_timeout(450)


def collect_all_image_urls(page: Page) -> list[str]:
    """Collect every image URL from <img> tags, CSS background-image, and SVG <image>."""
    urls: list[str] = page.evaluate(
        """() => {
            const found = new Set();
            const addUrl = (u) => {
                if (u && typeof u === 'string' && u.startsWith('http')) {
                    found.add(u);
                }
            };
            document.querySelectorAll('img').forEach(img => {
                // Skip tiny header/nav logo duplicates (handled separately as shrine-logo.png)
                if (img.closest('a.GAuSPc') || img.getAttribute('aria-label') === 'Site home') {
                    return;
                }
                const best = img.src || img.currentSrc || img.getAttribute('data-src');
                if (best) {
                    addUrl(best);
                } else {
                    const srcset = img.getAttribute('srcset') || '';
                    const parts = srcset.split(',').map(p => p.trim().split(/\\s+/)[0]).filter(Boolean);
                    if (parts.length) addUrl(parts[parts.length - 1]);
                }
            });
            document.querySelectorAll('source[srcset]').forEach(src => {
                (src.getAttribute('srcset') || '').split(',').forEach(part => {
                    addUrl(part.trim().split(/\\s+/)[0]);
                });
            });
            document.querySelectorAll('*').forEach(el => {
                const bg = getComputedStyle(el).backgroundImage;
                if (bg && bg !== 'none') {
                    const matches = bg.matchAll(/url\\(["']?(https?:\\/\\/[^"')\\s]+)["']?\\)/g);
                    for (const m of matches) addUrl(m[1]);
                }
            });
            document.querySelectorAll('svg image').forEach(el => {
                addUrl(el.getAttribute('href') || el.getAttribute('xlink:href'));
            });
            return Array.from(found);
        }"""
    )
    return urls


def parse_embed_data(
    raw_code: str, raw_url: str, iframe_src: str, title_hint: str
) -> list[dict[str, Any]]:
    """Convert Google Sites w536ob[data-code]/[data-url] or direct iframe into rich blocks."""
    blocks: list[dict[str, Any]] = []
    combined = f"{raw_code or ''}\n{raw_url or ''}\n{iframe_src or ''}"

    yt_match = YOUTUBE_ID_RE.search(combined)
    if yt_match:
        vid = yt_match.group(1)
        blocks.append(
            {
                "type": "embed",
                "kind": "youtube",
                "video_id": vid,
                "title": title_hint or "YouTube Video",
                "url": f"https://www.youtube.com/watch?v={vid}",
                "embed_url": f"https://www.youtube.com/embed/{vid}",
            }
        )
        return blocks

    if "vaticannews.va" in combined:
        blocks.append(
            {
                "type": "embed",
                "kind": "vatican_news",
                "title": "Vatican News",
                "url": "https://www.vaticannews.va/en.html",
            }
        )
        return blocks

    if "catholicgallery.org" in combined or "cg_mrc_widget" in combined:
        blocks.append(
            {
                "type": "embed",
                "kind": "daily_readings",
                "title": "Catholic Daily Mass Readings",
                "url": "https://www.catholicgallery.org/mass-reading/",
            }
        )
        return blocks

    if "forms.gle" in combined or "docs.google.com/forms" in combined:
        url_match = re.search(r'https?://[^\s"\'<>]+', combined)
        form_url = url_match.group(0) if url_match else raw_url
        embed_form_url = form_url
        if "forms.gle" in form_url:
            try:
                req = urllib.request.Request(form_url, headers=REQUEST_HEADERS)
                with urllib.request.urlopen(req, context=SYSTEM_SSL_CTX, timeout=12) as resp:
                    resolved = resp.geturl()
                    if "docs.google.com/forms" in resolved:
                        embed_form_url = resolved
            except Exception:
                pass
        if "docs.google.com/forms" in embed_form_url:
            base_form = embed_form_url.split("?")[0]
            embed_form_url = f"{base_form}?embedded=true"
        blocks.append(
            {
                "type": "embed",
                "kind": "form",
                "title": "Shrine Feedback Form",
                "url": form_url,
                "embed_url": embed_form_url,
            }
        )
        return blocks

    if "maps-api-ssl.google.com/maps" in combined or "google.com/maps" in combined:
        blocks.append(
            {
                "type": "embed",
                "kind": "map",
                "title": "St. Anthony Shrine, Guntur — Map",
                "lat": 16.29195,
                "lng": 80.439725,
                "url": "https://maps.google.com/?q=16.29195,80.439725",
            }
        )
        return blocks

    # Ignore internal Google Sites iframe wrappers / empty OBS overlays
    if (
        "atari-embeds.googleusercontent.com" in combined
        or "gstatic.com/atari/embeds" in combined
    ):
        if raw_code:
            sub_soup = BeautifulSoup(raw_code, "lxml")
            for tag in sub_soup(["script", "style"]):
                tag.decompose()
            txt = clean_multiline(sub_soup.get_text("\n"))
            if txt and len(txt) > 15 and "ADVENT" not in txt[:12].upper():
                blocks.append(
                    {
                        "type": "callout",
                        "title": title_hint or "Shrine Announcement",
                        "text": txt,
                    }
                )
        return blocks

    # Custom HTML widget (e.g., Christmas/New Year 2026-2027 schedule ticker)
    if raw_code:
        sub_soup = BeautifulSoup(raw_code, "lxml")
        for tag in sub_soup(["script", "style"]):
            tag.decompose()
        txt = clean_multiline(sub_soup.get_text("\n"))
        if txt and len(txt) > 15 and "ADVENT" not in txt[:12].upper():
            blocks.append(
                {
                    "type": "callout",
                    "title": title_hint or "Shrine Announcement",
                    "text": txt,
                }
            )
    return blocks


def get_align(el: Tag) -> str:
    align = (el.get("data-align") or "").lower()
    if align in {"center", "left", "right", "justify"}:
        return align
    if align == "start":
        return "left"
    if align == "end":
        return "right"
    return "left"


def extract_accordion_blocks(
    container: Tag,
    url_cache: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    """Extract expanded accordion heading + body items from an accordion wrapper."""
    items: list[dict[str, Any]] = []
    # In Google Sites, heading text sits in the header row with the role=button toggle,
    # and revealed body lives in the sibling container inside the accordion item.
    for el in container.find_all(["p", "ul", "ol", "h2", "h3", "h4", "img"], recursive=True):
        if el.name in {"h2", "h3", "h4"}:
            t = clean_text(el.get_text(" "))
            if t:
                items.append({"type": "subheading", "text": t, "align": get_align(el)})
        elif el.name == "p":
            if el.find_parent(["ul", "ol"]):
                continue
            t = clean_multiline(el.get_text("\n"))
            if t:
                items.append({"type": "paragraph", "text": t, "align": get_align(el)})
        elif el.name in {"ul", "ol"}:
            li_texts = [clean_multiline(li.get_text("\n")) for li in el.find_all("li", recursive=False)]
            li_texts = [x for x in li_texts if x]
            if li_texts:
                items.append({"type": "list", "ordered": el.name == "ol", "items": li_texts, "align": get_align(el)})
        elif el.name == "img":
            src = el.get("src") or el.get("data-src") or ""
            asset = url_cache.get(src)
            if asset:
                items.append(
                    {
                        "type": "image",
                        "asset": asset["filename"],
                        "alt": clean_text(el.get("alt") or ""),
                        "width": asset["width"],
                        "height": asset["height"],
                    }
                )
    return items


def parse_container_blocks(
    container: Tag,
    hero_title: str,
    url_cache: dict[str, dict[str, Any]],
) -> tuple[list[dict[str, Any]], str | None, str | None]:
    """Walk an arbitrary Google Sites section or column container into ordered blocks."""
    out_blocks: list[dict[str, Any]] = []
    paired_href_hint: str | None = None
    paired_label_hint: str | None = None
    visited_nodes: set[int] = set()

    def mark_visited(node: Tag) -> None:
        visited_nodes.add(id(node))
        for child in node.descendants:
            if isinstance(child, Tag):
                visited_nodes.add(id(child))

    for el in container.descendants:
        if not isinstance(el, Tag) or id(el) in visited_nodes:
            continue

        # 1. Language switch button container (div.axx72)
        if el.name == "div" and "axx72" in (el.get("class") or []):
            a = el.find("a", href=True)
            if a:
                lbl = clean_text(a.get_text(" "))
                norm = normalize_path(a["href"])
                if norm and (
                    "english" in lbl.lower()
                    or "తెలుగు" in lbl
                    or "telugu only" in lbl.lower()
                ):
                    paired_href_hint = norm
                    paired_label_hint = lbl
                    mark_visited(el)
                    continue

        # 2. Custom embeds (div.w536ob[data-code] / [data-url])
        if el.name == "div" and (el.has_attr("data-code") or el.has_attr("data-url")):
            raw_code = el.get("data-code") or ""
            raw_url = el.get("data-url") or ""
            embed_blocks = parse_embed_data(raw_code, raw_url, "", hero_title)
            out_blocks.extend(embed_blocks)
            mark_visited(el)
            continue

        # 3. Direct iframes (YouTube / Google Maps)
        if el.name == "iframe" and el.get("src"):
            iframe_src = el.get("src") or ""
            if (
                "gstatic.com/atari/embeds" not in iframe_src
                and "atari-embeds.googleusercontent.com" not in iframe_src
            ):
                title_hint = clean_text(el.get("aria-label") or el.get("title") or "")
                out_blocks.extend(parse_embed_data("", "", iframe_src, title_hint))
            mark_visited(el)
            continue

        # 4. Standalone Google Sites CTA buttons
        if el.name == "a" and "FKF6mc" in (el.get("class") or []):
            lbl = clean_text(el.get_text(" "))
            href = el.get("href") or ""
            if lbl and href:
                real_href = unwrap_google_redirect(href)
                norm_internal = normalize_path(real_href)
                out_blocks.append(
                    {
                        "type": "button",
                        "label": lbl,
                        "url": real_href if not norm_internal else norm_internal,
                        "is_internal": bool(norm_internal),
                        "target_path": norm_internal,
                    }
                )
            mark_visited(el)
            continue

        # 5. Images (img.CENy8b or other content images)
        if el.name == "img":
            candidates = [el.get("src") or "", el.get("data-src") or ""]
            srcset = el.get("srcset") or ""
            for part in srcset.split(","):
                c = part.strip().split()
                if c:
                    candidates.append(c[0])
            asset = next((url_cache[c] for c in candidates if c in url_cache), None)
            if asset:
                parent_a = el.find_parent("a", href=True)
                link_url = (
                    unwrap_google_redirect(parent_a["href"]) if parent_a else None
                )
                out_blocks.append(
                    {
                        "type": "image",
                        "asset": asset["filename"],
                        "alt": clean_text(el.get("alt") or el.get("aria-label") or ""),
                        "width": asset["width"],
                        "height": asset["height"],
                        "link_url": link_url,
                    }
                )
            mark_visited(el)
            continue

        # 6. Headings
        if el.name in {"h1", "h2", "h3", "h4"}:
            txt = clean_text(el.get_text(" "))
            if txt:
                out_blocks.append(
                    {
                        "type": "heading",
                        "level": int(el.name[1]),
                        "text": txt,
                        "align": get_align(el),
                    }
                )
            mark_visited(el)
            continue

        # 7. Lists
        if el.name in {"ul", "ol"}:
            items = [
                clean_multiline(li.get_text("\n"))
                for li in el.find_all("li", recursive=False)
            ]
            items = [x for x in items if x]
            if items:
                out_blocks.append(
                    {
                        "type": "list",
                        "ordered": el.name == "ol",
                        "items": items,
                        "align": get_align(el),
                    }
                )
            mark_visited(el)
            continue

        # 8. Paragraphs
        if el.name == "p":
            txt = clean_multiline(el.get_text("\n"))
            if txt:
                links = []
                for a in el.find_all("a", href=True):
                    href = unwrap_google_redirect(a["href"])
                    links.append(
                        {
                            "label": clean_text(a.get_text(" ")) or href,
                            "url": href,
                            "internal_path": normalize_path(href),
                        }
                    )
                out_blocks.append(
                    {
                        "type": "paragraph",
                        "text": txt,
                        "align": get_align(el),
                        "links": links,
                    }
                )
            mark_visited(el)
            continue

    return out_blocks, paired_href_hint, paired_label_hint


def parse_page_content(
    html: str,
    path: str,
    bg_images_by_section: list[str | None],
    carousels_by_section: list[list[str]],
    url_cache: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    soup = BeautifulSoup(html, "lxml")

    # Announcement banner (Telugu #980000 top bar)
    announcement = ""
    banner_el = soup.select_one('div[role="region"][jsname="NKtjmd"]')
    if banner_el:
        announcement = clean_text(banner_el.get_text(" "))

    sections = soup.find_all("section")
    # Keep top-level content sections (exclude footer and nested sections)
    top_sections = [
        s for s in sections if not s.find_parent("footer") and not s.find_parent("section")
    ]

    blocks: list[dict[str, Any]] = []
    paired_href_hint: str | None = None
    paired_label_hint: str | None = None
    hero_title: str = ""
    hero_asset: str | None = None

    for sec_idx, sec in enumerate(top_sections):
        bg_url = bg_images_by_section[sec_idx] if sec_idx < len(bg_images_by_section) else None
        bg_asset_meta = url_cache.get(bg_url) if bg_url else None
        bg_filename = bg_asset_meta["filename"] if bg_asset_meta else None

        # Detect hero banner (usually sec_idx == 0 with IFuOkc background)
        if sec_idx == 0:
            h1 = sec.find(["h1", "h2"])
            hero_title = clean_text(h1.get_text(" ")) if h1 else ""
            sub_ps = [
                clean_text(p.get_text(" "))
                for p in sec.find_all(["h2", "p"])
                if clean_text(p.get_text(" ")) and clean_text(p.get_text(" ")) != hero_title
            ]
            hero_subtitle = " ".join(sub_ps[:2])
            if bg_filename:
                hero_asset = bg_filename
            if hero_title or hero_asset:
                blocks.append(
                    {
                        "type": "hero",
                        "title": hero_title,
                        "subtitle": hero_subtitle,
                        "asset": hero_asset,
                        "align": get_align(h1) if h1 else "center",
                    }
                )
            continue

        if bg_filename:
            blocks.append(
                {
                    "type": "image",
                    "asset": bg_filename,
                    "alt": "Section banner",
                    "width": bg_asset_meta["width"] if bg_asset_meta else 1200,
                    "height": bg_asset_meta["height"] if bg_asset_meta else 600,
                    "is_banner": True,
                }
            )

        # Google Sites image carousels (.nQBJnb slides)
        slide_urls = (
            carousels_by_section[sec_idx]
            if sec_idx < len(carousels_by_section)
            else []
        )
        if slide_urls:
            seen_assets: set[str] = set()
            carousel_imgs: list[dict[str, Any]] = []
            for su in slide_urls:
                meta = url_cache.get(su)
                if meta and meta["filename"] not in seen_assets:
                    seen_assets.add(meta["filename"])
                    carousel_imgs.append(
                        {
                            "asset": meta["filename"],
                            "width": meta["width"],
                            "height": meta["height"],
                        }
                    )
            if carousel_imgs:
                blocks.append({"type": "carousel", "images": carousel_imgs})
                continue

        # In New Google Sites, each expandable accordion sits in its own <section>
        sec_toggles = sec.select('[role="button"][aria-expanded]')
        if sec_toggles:
            active_toggle = next(
                (t for t in sec_toggles if t.get("aria-expanded") == "true"),
                sec_toggles[0],
            )
            aria_lbl = clean_text(active_toggle.get("aria-label") or "")
            aria_title = re.sub(r"^(Expand|Collapse)\s+", "", aria_lbl, flags=re.I).strip()
            heading_in_sec = sec.find(["h1", "h2", "h3", "h4"])
            acc_title = (
                clean_text(heading_in_sec.get_text(" "))
                if heading_in_sec
                else aria_title
            )
            acc_align = get_align(heading_in_sec) if heading_in_sec else "left"
            if not acc_title:
                acc_title = clean_text(active_toggle.get_text(" "))
            if heading_in_sec:
                heading_in_sec.decompose()
            acc_items = extract_accordion_blocks(sec, url_cache)
            if acc_title or acc_items:
                blocks.append(
                    {
                        "type": "accordion",
                        "title": acc_title,
                        "align": acc_align,
                        "items": acc_items,
                    }
                )
            continue

        # Multi-column side-by-side Google Sites row
        row_cols = [c for c in sec.select('[data-col-group="1"]') if c.find_parent("section") is sec]
        if len(row_cols) >= 2:
            cols_payload: list[list[dict[str, Any]]] = []
            weights: list[int] = []
            for col_el in row_cols:
                c_blocks, p_href, p_lbl = parse_container_blocks(col_el, hero_title, url_cache)
                if p_href:
                    paired_href_hint = p_href
                    paired_label_hint = p_lbl
                if c_blocks:
                    cols_payload.append(c_blocks)
                    try:
                        weights.append(max(1, int(col_el.get("data-col-width") or 1)))
                    except Exception:
                        weights.append(1)
            if len(cols_payload) >= 2:
                blocks.append(
                    {
                        "type": "columns",
                        "columns": cols_payload,
                        "weights": weights,
                    }
                )
                continue
            elif len(cols_payload) == 1:
                blocks.extend(cols_payload[0])
                continue

        sec_blocks, p_href, p_lbl = parse_container_blocks(sec, hero_title, url_cache)
        if p_href:
            paired_href_hint = p_href
            paired_label_hint = p_lbl
        blocks.extend(sec_blocks)

    title = hero_title
    if not title:
        doc_title = clean_text(soup.title.get_text(" ")) if soup.title else ""
        title = doc_title.replace("St. Anthony Shrine, Guntur -", "").strip(" -")

    return {
        "path": path,
        "title": title or path.strip("/"),
        "hero_asset": hero_asset,
        "announcement": announcement,
        "paired_href_hint": paired_href_hint,
        "paired_label_hint": paired_label_hint,
        "blocks": blocks,
    }


def extract_navigation(page: Page) -> tuple[list[dict[str, str]], list[dict[str, str]]]:
    """Extract 16 Telugu sidebar links and 16 English footer links."""
    nav_te = page.evaluate(
        """() => {
            const out = [];
            const seen = new Set();
            document.querySelectorAll('nav a[href]').forEach(a => {
                const href = a.getAttribute('href') || '';
                const label = (a.textContent || '').replace(/\\s+/g, ' ').trim();
                if (href && label && !seen.has(href)) {
                    seen.add(href);
                    out.push({ label, href });
                }
            });
            return out;
        }"""
    )
    nav_en = page.evaluate(
        """() => {
            const out = [];
            const seen = new Set();
            document.querySelectorAll('footer a[href], [role="contentinfo"] a[href]').forEach(a => {
                const href = a.getAttribute('href') || '';
                const label = (a.textContent || '').replace(/\\s+/g, ' ').trim();
                if (href && label && !href.startsWith('mailto:') && !seen.has(href)) {
                    seen.add(href);
                    out.push({ label, href });
                }
            });
            return out;
        }"""
    )
    return nav_te, nav_en


def discover_internal_links(html: str) -> list[str]:
    soup = BeautifulSoup(html, "lxml")
    paths: list[str] = []
    for a in soup.find_all("a", href=True):
        href = unwrap_google_redirect(a["href"])
        norm = normalize_path(href)
        if norm and norm not in paths:
            paths.append(norm)
    return paths


def build_summary_highlights(
    te_pages: list[dict[str, Any]],
    en_pages: list[dict[str, Any]],
) -> tuple[dict[str, Any], dict[str, Any], list[dict[str, str]]]:
    """Extract Annadanam banner, contact details, and Mass timings highlights."""
    announcement_te = ""
    for p in te_pages:
        if p.get("announcement"):
            announcement_te = p["announcement"]
            break

    announcement_en = (
        "For donating to the good cause of offering food for devotees staying at the shrine "
        "every Tuesday (Annadanam), kindly contact our Shrine Rector at 7075047884."
    )
    for p in en_pages:
        if "contact-us" in p["slug"]:
            for blk in p["blocks"]:
                txt = blk.get("text", "")
                if "tuesday" in txt.lower() and "7075047884" in txt:
                    announcement_en = txt
                    break

    annadanam = {
        "te": announcement_te
        or "ప్రతి మంగళవారము నిద్రచేయనున్న భక్తులకు అన్నదానము చేయుటకు విచారణ గురువులను సంప్రదించండి: 7075047884",
        "en": announcement_en,
        "phone": "+91 7075047884",
    }

    contact_info = {
        "name_en": "St. Anthony Shrine, Guntur",
        "name_te": "పునీత అంతోనివారి పుణ్యక్షేత్రం, గుంటూరు",
        "address": "St. Anthony Shrine, Nagarjuna Sagar Road, Nagarampalem, Guntur, Andhra Pradesh 522004",
        "phone": "+91 7075047884",
        "emails": ["support@stanthonyshrineguntur.com", "stantonyshrine6@gmail.com"],
        "coordinates": {"lat": 16.29195, "lng": 80.439725},
        "youtube": "https://www.youtube.com/@StAnthonyShrineGuntur",
    }

    timings_highlights = [
        {
            "title_te": "మంగళవారము ప్రత్యేక ప్రార్థనలు",
            "title_en": "Tuesday Special Devotions",
            "detail_te": "ప్రతి మంగళవారము ఉదయం & సాయంత్రం ప్రత్యేక దివ్యబలిపూజ మరియు నవదిన ప్రార్థనలు",
            "detail_en": "Special Holy Mass, Novena Prayers & Annadanam every Tuesday",
            "page_id_te": "te-shrine-timings",
            "page_id_en": "en-shrine-timings",
        },
        {
            "title_te": "ప్రత్యక్ష ప్రసారము",
            "title_en": "Live Holy Mass Stream",
            "detail_te": "పుణ్యక్షేత్రం నుండి ప్రతిరోజూ యూట్యూబ్ ప్రత్యక్ష ప్రసారం",
            "detail_en": "Watch daily shrine liturgies on YouTube Live",
            "page_id_te": "te-home",
            "page_id_en": "en-home",
        },
    ]

    return annadanam, contact_info, timings_highlights


def write_bundled_assets_ts() -> None:
    """Generate static Metro require map for all archived images in data/assets/."""
    MOBILE_BUNDLED_ASSETS_TS.parent.mkdir(parents=True, exist_ok=True)
    files = sorted(
        f.name
        for f in ASSETS_DIR.iterdir()
        if f.is_file() and f.suffix.lower() in {".png", ".jpg", ".jpeg", ".webp", ".gif"}
    )
    lines = [
        "// Auto-generated by scraper/scrape_site.py — do not edit manually.",
        "export const BUNDLED_ASSETS: Record<string, number> = {",
    ]
    for name in files:
        lines.append(f"  '{name}': require('../../../data/assets/{name}'),")
    lines.append("};")
    lines.append("")
    MOBILE_BUNDLED_ASSETS_TS.write_text("\n".join(lines), encoding="utf-8")


def main() -> int:
    ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    MOBILE_IMAGES_DIR.mkdir(parents=True, exist_ok=True)

    session = requests.Session()
    session.headers.update(REQUEST_HEADERS)

    raw_pages: dict[str, dict[str, Any]] = {}
    url_cache: dict[str, dict[str, Any]] = {}
    asset_registry: dict[str, dict[str, Any]] = {}
    logo_info: dict[str, Any] | None = None
    nav_te_raw: list[dict[str, str]] = []
    nav_en_raw: list[dict[str, str]] = []

    queue: deque[str] = deque(["/సవగత", "/home"])
    visited: set[str] = set()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        context = browser.new_context(
            viewport={"width": 1440, "height": 900},
            user_agent=REQUEST_HEADERS["User-Agent"],
            locale="en-US",
        )
        page = context.new_page()

        while queue and len(visited) < 80:
            path = queue.popleft()
            if path in visited:
                continue
            visited.add(path)

            target_url = BASE_URL if path == "/సవగత" else f"{BASE_URL}{path}"
            print(f"[scrape] ({len(visited)}) {target_url}")

            try:
                page.goto(target_url, wait_until="domcontentloaded", timeout=45000)
            except Exception as exc:
                print(f"  ! Failed to load {target_url}: {exc}", file=sys.stderr)
                continue

            wait_and_expand_page(page)

            # Extract official logo once (preferring header img over favicon)
            if logo_info is None:
                logo_candidates = page.evaluate(
                    """() => {
                        const urls = [];
                        const selectors = [
                            'a.GAuSPc img.lzy1Td',
                            'img[role="img"][aria-label="Site home"]',
                            'header img',
                            '[role="banner"] img',
                            'nav img'
                        ];
                        for (const sel of selectors) {
                            document.querySelectorAll(sel).forEach(el => {
                                if (el.currentSrc || el.src) urls.push(el.currentSrc || el.src);
                            });
                        }
                        document.querySelectorAll('head link[rel*="icon"]').forEach(l => {
                            if (l.href) urls.push(l.href);
                        });
                        return urls;
                    }"""
                )
                for cand in logo_candidates:
                    logo_bytes = download_bytes(cand, session, page)
                    if logo_bytes:
                        try:
                            logo_info = save_logo_variants(logo_bytes)
                            print(
                                f"  + Saved official shrine logo ({logo_info['width']}x{logo_info['height']})"
                            )
                            break
                        except Exception as exc:
                            print(f"  ! Logo candidate failed ({cand}): {exc}")

            # Capture navigation items
            te_links, en_links = extract_navigation(page)
            if te_links and not nav_te_raw:
                nav_te_raw = te_links
            if en_links and not nav_en_raw:
                nav_en_raw = en_links

            # Archive ALL images visible or styled on the page
            all_img_urls = collect_all_image_urls(page)
            for img_url in all_img_urls:
                archive_image(img_url, session, page, url_cache, asset_registry, path)

            # Stamp computed text-align and side-by-side column groups onto live DOM before snapshot
            section_media: dict[str, Any] = page.evaluate(
                """() => {
                    document.querySelectorAll('section h1, section h2, section h3, section h4, section p, section ul, section ol').forEach(el => {
                        const ta = getComputedStyle(el).textAlign;
                        el.setAttribute('data-align', ta === 'start' ? 'left' : (ta === 'end' ? 'right' : ta));
                    });
                    const secs = Array.from(document.querySelectorAll('section')).filter(
                        s => !s.closest('footer') && !s.parentElement?.closest('section')
                    );
                    secs.forEach(sec => {
                        const cols = Array.from(sec.querySelectorAll('.JNdkSc-SmKAyb')).filter(
                            c => c.closest('section') === sec && !c.parentElement?.closest('.JNdkSc-SmKAyb')
                        );
                        if (cols.length >= 2) {
                            const ys = cols.map(c => Math.round(c.getBoundingClientRect().y));
                            const minY = Math.min(...ys);
                            const maxY = Math.max(...ys);
                            if (Math.abs(maxY - minY) < 40) {
                                cols.forEach(c => {
                                    c.setAttribute('data-col-group', '1');
                                    c.setAttribute('data-col-width', String(Math.round(c.getBoundingClientRect().width)));
                                });
                            }
                        }
                    });
                    const bgs = secs.map(sec => {
                        const bgEl = sec.querySelector('.IFuOkc') || sec;
                        const bg = getComputedStyle(bgEl).backgroundImage;
                        if (bg && bg !== 'none') {
                            const m = bg.match(/url\\(["']?(https?:\\/\\/[^"')\\s]+)["']?\\)/);
                            if (m) return m[1];
                        }
                        return null;
                    });
                    const carousels = secs.map(sec => {
                        const slides = Array.from(sec.querySelectorAll('.nQBJnb'));
                        return slides.map(el => {
                            const bg = getComputedStyle(el).backgroundImage;
                            const m = bg && bg.match(/url\\(["']?(https?:\\/\\/[^"')\\s]+)["']?\\)/);
                            return m ? m[1] : null;
                        }).filter(Boolean);
                    });
                    return { bgs, carousels };
                }"""
            )

            html = page.content()
            parsed = parse_page_content(
                html,
                path,
                section_media.get("bgs", []),
                section_media.get("carousels", []),
                url_cache,
            )
            raw_pages[path] = parsed

            for next_path in discover_internal_links(html):
                if next_path not in visited and next_path not in queue:
                    queue.append(next_path)

        browser.close()

    if logo_info is None:
        raise RuntimeError("Failed to extract official shrine logo from website.")

    # Classify pages into Telugu (te) and English (en), duplicating shared bilingual pages
    te_pages: list[dict[str, Any]] = []
    en_pages: list[dict[str, Any]] = []

    def resolve_block_targets(blk_copy: dict[str, Any], lang: str) -> dict[str, Any]:
        if blk_copy.get("type") == "button" and blk_copy.get("target_path"):
            tp = blk_copy["target_path"]
            t_lang = "en" if tp.startswith("/home") else lang
            blk_copy["target_id"] = make_page_id(tp, t_lang)
        elif blk_copy.get("type") == "columns":
            blk_copy["columns"] = [
                [resolve_block_targets(cb, lang) for cb in col]
                for col in blk_copy.get("columns", [])
            ]
        return blk_copy

    def classify_and_finalize(path: str, data: dict[str, Any], lang: str) -> dict[str, Any]:
        pid = make_page_id(path, lang)
        blocks = [
            resolve_block_targets(json.loads(json.dumps(blk)), lang)
            for blk in data["blocks"]
        ]

        return {
            "id": pid,
            "slug": path,
            "lang": lang,
            "title": data["title"],
            "hero_asset": data["hero_asset"],
            "announcement": data["announcement"],
            "paired_href_hint": data["paired_href_hint"],
            "blocks": blocks,
        }

    for path, pdata in raw_pages.items():
        if path in SHARED_PATHS:
            te_pages.append(classify_and_finalize(path, pdata, "te"))
            en_pages.append(classify_and_finalize(path, pdata, "en"))
        elif path.startswith("/home"):
            en_pages.append(classify_and_finalize(path, pdata, "en"))
        else:
            # Verify via Telugu Unicode presence or route structure
            combined_text = pdata["title"] + " " + " ".join(
                b.get("text", "") or b.get("title", "") for b in pdata["blocks"][:5]
            )
            lang = "te" if (has_telugu(combined_text) or not path.isascii()) else "en"
            if lang == "te":
                te_pages.append(classify_and_finalize(path, pdata, "te"))
            else:
                en_pages.append(classify_and_finalize(path, pdata, "en"))

    # Build clean navigation arrays mapped to page IDs
    def build_nav_list(raw_nav: list[dict[str, str]], lang: str) -> list[dict[str, str]]:
        items = []
        for entry in raw_nav:
            norm = normalize_path(entry["href"])
            if not norm:
                continue
            items.append(
                {
                    "id": make_page_id(norm, lang),
                    "slug": norm,
                    "label": entry["label"],
                }
            )
        return items

    nav_te = build_nav_list(nav_te_raw, "te")
    nav_en = build_nav_list(nav_en_raw, "en")

    # Sort pages in nav order first, then any additional discovered pages
    nav_te_order = {item["id"]: idx for idx, item in enumerate(nav_te)}
    nav_en_order = {item["id"]: idx for idx, item in enumerate(nav_en)}
    te_pages.sort(key=lambda p: (nav_te_order.get(p["id"], 999), p["slug"]))
    en_pages.sort(key=lambda p: (nav_en_order.get(p["id"], 999), p["slug"]))

    # Construct bidirectional paired_slugs (id -> paired_id AND slug -> paired_slug)
    te_by_slug = {p["slug"]: p for p in te_pages}
    en_by_slug = {p["slug"]: p for p in en_pages}
    paired_slugs: dict[str, str] = {}

    for tp in te_pages:
        hint = tp.get("paired_href_hint")
        if tp["slug"] in SHARED_PATHS:
            ep = en_by_slug.get(tp["slug"])
            if ep:
                paired_slugs[tp["id"]] = ep["id"]
                paired_slugs[ep["id"]] = tp["id"]
        elif hint and hint in en_by_slug:
            ep = en_by_slug[hint]
            paired_slugs[tp["id"]] = ep["id"]
            paired_slugs[ep["id"]] = tp["id"]

    # Backfill from English -> Telugu hints and canonical map
    for ep in en_pages:
        if ep["id"] not in paired_slugs:
            hint = ep.get("paired_href_hint")
            if hint and hint in te_by_slug:
                tp = te_by_slug[hint]
                paired_slugs[ep["id"]] = tp["id"]
                paired_slugs[tp["id"]] = ep["id"]
            else:
                canon = CANONICAL_ID_MAP.get(ep["slug"])
                if canon and f"te-{canon}" in {p["id"] for p in te_pages}:
                    paired_slugs[ep["id"]] = f"te-{canon}"
                    paired_slugs[f"te-{canon}"] = ep["id"]

    # Prune stale hashed img_* files not referenced in this crawl
    active_filenames = set(asset_registry.keys()) | {"shrine-logo.png"}
    for existing in ASSETS_DIR.iterdir():
        if existing.is_file() and existing.name.startswith("img_") and existing.name not in active_filenames:
            existing.unlink()

    annadanam, contact_info, timings_highlights = build_summary_highlights(
        te_pages, en_pages
    )

    content_te_payload = {"language": "te", "pages": te_pages}
    content_en_payload = {"language": "en", "pages": en_pages}

    semantic_blob = json.dumps(
        {
            "logo": logo_info,
            "te": content_te_payload,
            "en": content_en_payload,
            "nav_te": nav_te,
            "nav_en": nav_en,
            "paired_slugs": paired_slugs,
            "annadanam": annadanam,
            "contact_info": contact_info,
            "timings_highlights": timings_highlights,
            "assets": sorted(asset_registry.keys()),
        },
        ensure_ascii=False,
        sort_keys=True,
    )
    content_hash = hashlib.sha256(semantic_blob.encode("utf-8")).hexdigest()[:16]

    manifest_path = DATA_DIR / "manifest.json"
    existing_hash = None
    if manifest_path.exists():
        try:
            existing_hash = json.loads(manifest_path.read_text(encoding="utf-8")).get(
                "content_hash"
            )
        except Exception:
            existing_hash = None

    if existing_hash == content_hash and (DATA_DIR / "content_te.json").exists():
        print(f"[scrape] No site changes detected (content_hash={content_hash}).")
        return 0

    manifest_payload = {
        "site_url": BASE_URL,
        "app_name": "St. Anthony Shrine, Guntur",
        "bundle_id": "com.stanthonyshrine.guntur",
        "content_hash": content_hash,
        "last_sync_at": datetime.now(timezone.utc).isoformat(),
        "logo_path": "data/assets/shrine-logo.png",
        "logo": logo_info,
        "page_counts": {"te": len(te_pages), "en": len(en_pages)},
        "asset_count": len(asset_registry) + 1,
        "assets": sorted(asset_registry.values(), key=lambda a: a["filename"]),
        "nav_te": nav_te,
        "nav_en": nav_en,
        "paired_slugs": paired_slugs,
        "annadanam": annadanam,
        "contact_info": contact_info,
        "timings_highlights": timings_highlights,
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    (DATA_DIR / "content_te.json").write_text(
        json.dumps(content_te_payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (DATA_DIR / "content_en.json").write_text(
        json.dumps(content_en_payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    manifest_path.write_text(
        json.dumps(manifest_payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    write_bundled_assets_ts()

    print(
        f"[scrape] Done! te={len(te_pages)} pages, en={len(en_pages)} pages, "
        f"assets={len(asset_registry) + 1}, content_hash={content_hash}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
