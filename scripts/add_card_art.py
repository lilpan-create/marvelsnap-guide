#!/usr/bin/env python3
"""Add small card pictures: add_card_art.py CardId=picture.webp [...]

Expects SnapComplete's whole-card picture. Cuts off the effect text below the
frame, shrinks the rest and lists the card. Use --native for transparent base
art from the supplied cards.json image URL (no effect text).
"""
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BOX = (44 / 384, 30 / 492, 334 / 384, 411 / 492)  # frame, cost, power and name
WIDTH = 192


def card_slug(name):
    plain = "".join(c for c in unicodedata.normalize("NFD", name) if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", re.sub(r"['’]", "", plain).lower()).strip("-")


def main(args):
    from PIL import Image

    cards = {c["id"]: c for c in json.loads((ROOT / "data/cards.json").read_text("utf-8"))["cards"]}
    listing = ROOT / "data/card-art.json"
    data = json.loads(listing.read_text("utf-8"))
    native = args[:1] == ["--native"]
    if native:
        args = args[1:]
    if not args:
        sys.exit(__doc__)
    for arg in args:
        card_id, _, path = arg.partition("=")
        if card_id not in cards or not path:
            sys.exit(f"카드 id를 찾을 수 없습니다: {arg}")
        image = Image.open(path)
        if native:
            if image.format != "WEBP" or image.mode != "RGBA" or image.size != (920, 994):
                sys.exit(f"기본 그림의 규격이 다릅니다: {path} {image.format} {image.mode} {image.size}")
            bbox = image.getchannel("A").getbbox()
            if not bbox or bbox == (0, 0, image.width, image.height):
                sys.exit(f"투명 여백을 확인할 수 없습니다: {path}")
            # Preserve every nontransparent pixel, including art outside the frame.
            image = image.crop(bbox)
            image.thumbnail((WIDTH, 252), Image.LANCZOS)
            canvas = Image.new("RGBA", (WIDTH, 252))
            canvas.paste(image, ((WIDTH - image.width) // 2, (252 - image.height) // 2))
            image = canvas
        else:
            image = image.convert("RGBA")
            if abs(image.width / image.height - 384 / 492) > 0.03:
                sys.exit(f"그림 비율이 달라 자를 곳을 알 수 없습니다: {path} {image.size}")
            size = (image.width, image.height, image.width, image.height)
            image = image.crop(tuple(round(a * b) for a, b in zip(BOX, size)))
            image = image.resize((WIDTH, round(WIDTH * image.height / image.width)), Image.LANCZOS)
        slug = card_slug(cards[card_id]["nameEn"])
        image.save(ROOT / f"assets/cards/{slug}.webp", quality=82, method=6)
        data["cards"] = sorted({*data["cards"], card_id})
        print(f"{cards[card_id]['nameKo']}: https://snapcomplete.com/cards/{slug}")
    listing.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")


if __name__ == "__main__":
    main(sys.argv[1:])
