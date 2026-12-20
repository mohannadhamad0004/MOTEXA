"""Render marked, fictional license documents for the local application demo."""
import json
import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

output = Path(sys.argv[1])
fixture = Path(__file__).parent / "dataset" / "sample-17.jpg"
font_file = os.environ.get("MOTEXA_DEMO_FONT", "C:/Windows/Fonts/arial.ttf" if os.name == "nt"
                           else "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf")
font = ImageFont.truetype(font_file, 27)
card = Image.open(fixture).convert("RGB")

def replace(image, box, text):
    draw = ImageDraw.Draw(image)
    draw.rectangle(box, fill="white")
    draw.text((box[0] + 4, box[1] + 1), text, fill="#171b1b", font=font)

replace(card, (37, 627, 900, 663), "Issued by: Fictional Motexa Training Board")
replace(card, (552, 493, 886, 532), "10/07/2099")

cases = [
    ("clear", "Karim Eldor", "AX-6371", "PETROL_ENGINES"),
    ("name", "Nadia Telvan", "AX-6371", "PETROL_ENGINES"),
    ("id", "Amin Velard", "AX-0001", "PETROL_ENGINES"),
    ("expired", "Lina Bramell", "AX-6371", "PETROL_ENGINES"),
    ("specialty", "Darin Bravil", "AX-6371", "DIESEL_ENGINES"),
    ("blurry", "Maya Tervan", "AX-6371", "PETROL_ENGINES"),
    ("incomplete", "Rami Ordel", "AX-6371", "PETROL_ENGINES"),
    ("unrelated", "Tala Dermon", "AX-6371", "PETROL_ENGINES"),
]
identity = Image.new("RGB", card.size, "white")
replace(identity, (40, 30, 900, 80), "SYNTHETIC TRAINING SPECIMEN - NOT OFFICIAL")
replace(identity, (40, 125, 1100, 173), "FICTIONAL ACADEMIC IDENTITY UPLOAD - TEST ONLY")
identity.save(output / "identity.png")

rows = []
for key, name, national_id, specialty in cases:
    image = card.copy()
    if key not in ("clear", "name", "unrelated"):
        replace(image, (552, 211, 886, 251), name)
        replace(image, (552, 169, 886, 209), "")
    if key == "expired":
        replace(image, (552, 493, 886, 532), "10/07/2024")
    if key == "blurry":
        image = image.filter(ImageFilter.GaussianBlur(11))
        replace(image, (47, 23, 586, 63), "SYNTHETIC TRAINING SPECIMEN")
    if key == "incomplete":
        replace(image, (552, 350, 890, 534), "")
    if key == "unrelated":
        image = identity.copy()
        replace(image, (40, 125, 1150, 173), "FICTIONAL OFFICE SUPPLIES RECEIPT - TEST ONLY")
    filename = key + ".png"
    image.save(output / filename)
    rows.append(dict(key=key, name=name, id=national_id, specialty=specialty, image=filename))
(output / "cases.json").write_text(json.dumps(rows, ensure_ascii=False), encoding="utf-8")
