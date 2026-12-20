#!/usr/bin/env python3
"""Check every link in courses.json and keep the videos' embed flags current.

- Videos: asks YouTube's oEmbed endpoint. 200 means the video can play inside
  the page, 401 means its owner blocks that (or made it private), 404/400 means
  it's gone. The script sets or clears "embed": false to match.
- Playlists: only checked for existence. Their oEmbed answer says nothing about
  whether the videos in them can be embedded, so their embed flag stays manual.
- Every other https link (slides, exams, notebooks, the course text): fetched,
  and a 404 or 410 counts as broken.

Writes courses.json back only if a flag changed, prints a report (also to the
GitHub job summary), and exits 1 if anything is broken.
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "courses.json")
UA = "learning-app-link-checker/1.0"
GONE = {400, 404, 410}


def status(url, method="GET"):
    """HTTP status for url, retrying network errors and 5xx/429 twice. None if unreachable."""
    for attempt in range(3):
        req = urllib.request.Request(url, method=method, headers={"User-Agent": UA, "Range": "bytes=0-1023"})
        try:
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status
        except urllib.error.HTTPError as e:
            if e.code < 500 and e.code != 429:
                return e.code
            code = e.code
        except (urllib.error.URLError, TimeoutError, OSError):
            code = None
        time.sleep(2 * (attempt + 1))
    return code


def oembed(kind, yt):
    page = ("https://www.youtube.com/playlist?list=" if kind == "playlist" else "https://www.youtube.com/watch?v=") + yt
    return status("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(page, safe=""))


def urls_in(value):
    """Every https URL in a JSON value, including [text](url) links inside strings."""
    if isinstance(value, dict):
        for v in value.values():
            yield from urls_in(v)
    elif isinstance(value, list):
        for v in value:
            yield from urls_in(v)
    elif isinstance(value, str):
        if value.startswith("https://"):
            yield value
        yield from re.findall(r"\]\((https://[^)\s]+)\)", value)


def main():
    with open(PATH, encoding="utf-8") as f:
        data = json.load(f)

    broken, warnings, changes = [], [], []
    seen = {}  # the same video appears in several courses: ask YouTube once

    for course in data["courses"]:
        for week in course["weeks"]:
            for item in week["items"]:
                kind = item.get("kind")
                if kind not in ("video", "playlist"):
                    continue
                key = (kind, item["yt"])
                if key not in seen:
                    seen[key] = oembed(kind, item["yt"])
                code = seen[key]
                where = f'{course["short"]} › {item["title"]}'
                if code in GONE:
                    broken.append(f"{where}: YouTube {kind} {item['yt']} is gone ({code})")
                elif code is None or code >= 500 or code == 429:
                    warnings.append(f"{where}: YouTube didn't answer ({code}), checked again tomorrow")
                elif kind == "video":
                    embeddable = code == 200
                    if embeddable and item.get("embed") is False:
                        del item["embed"]
                        changes.append(f"{where}: now plays inside the page")
                    elif not embeddable and item.get("embed") is not False:
                        item["embed"] = False
                        changes.append(f"{where}: now opens on YouTube (owner blocks embedding, or it went private)")

    for url in sorted(set(urls_in(data))):
        code = status(url)
        if code in GONE:
            broken.append(f"{url} is gone ({code})")
        elif code is None or code >= 400:
            warnings.append(f"{url} answered {code}")

    if changes:
        with open(PATH, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write("\n")

    checked = len(seen) + len(set(urls_in(data)))
    lines = [f"## Link check: {checked} links", ""]
    for title, rows in (("Broken", broken), ("Embed flags changed", changes), ("Warnings", warnings)):
        if rows:
            lines += [f"### {title}", *[f"- {r}" for r in rows], ""]
    if not (broken or changes or warnings):
        lines.append("Everything is reachable, and every embed flag matches YouTube.")
    report = "\n".join(lines)
    print(report)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write(report + "\n")
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
