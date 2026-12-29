"""Fill the single VERSION number into the pages just before deployment.

Source files keep the placeholders "?v=dev" and "V.dev". Run only on a
deployment copy: it rewrites files in place.
"""
import argparse
import re
import sys
from pathlib import Path

QUERY = re.compile(r"([?&](?:amp;)?v=)dev\b")
LABEL = re.compile(r"\bV\.dev\b")
FIXED = re.compile(r"[?&](?:amp;)?v=\d+")

def read_version(root):
    value = (Path(root) / "VERSION").read_text(encoding="utf-8").strip()
    if not re.fullmatch(r"[1-9]\d*", value):
        raise ValueError("VERSION must contain one positive whole number")
    return value

def site_files(root):
    root = Path(root)
    return sorted([*root.glob("*.html"), *root.glob("js/*.js"), *root.glob("css/*.css")])

def fixed_versions(root):
    """Files that still hard-code a cache version instead of the placeholder."""
    return [p.relative_to(root).as_posix() for p in site_files(root) if FIXED.search(p.read_text(encoding="utf-8"))]

def stamp(root):
    version, changed = read_version(root), 0
    for path in site_files(root):
        source = path.read_text(encoding="utf-8")
        result = LABEL.sub("V." + version, QUERY.sub(r"\g<1>" + version, source))
        if result != source:
            path.write_text(result, encoding="utf-8")
            changed += 1
    if not changed:
        raise ValueError("No version placeholders found")
    return version, changed

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", default=".")
    try:
        version, changed = stamp(parser.parse_args().root)
        print(f"Stamped V.{version} into {changed} files")
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        sys.exit(1)
