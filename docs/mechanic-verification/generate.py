"""Generate 20 fictional Palestinian vocational qualification card specimens."""
import argparse
import json
import random
from datetime import date
from pathlib import Path

import arabic_reshaper
import numpy as np
from bidi.algorithm import get_display
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from template import REGIONS, SIZE

IDENTITIES = [
    ("Tarin Ordel", "تارين أوردل"), ("Niva Meral", "نيفا ميرال"),
    ("Sorin Belan", "سورين بيلان"), ("Rima Norel", "ريما نوريل"),
    ("Lina Verdan", "لينا فيردان"), ("Darin Selvar", "دارين سيلفار"),
    ("Narin Brodel", "نارين برودل"), ("Mira Salven", "ميرا سالفين"),
    ("Sami Norven", "سامي نورفين"), ("Nora Teldan", "نورا تيلدان"),
    ("Salim Verdor", "سليم فيردور"), ("Maya Belvar", "مايا بيلفار"),
    ("Rami Dolven", "رامي دولفين"), ("Dana Melvar", "دانا ميلفار"),
    ("Nabil Tarev", "نبيل تاريف"), ("Lana Sorven", "لانا سورفين"),
    ("Karim Eldor", "كريم إلدور"), ("Nadia Telvan", "ناديا تيلفان"),
    ("Amir Volen", "أمير فولين"), ("Sara Reldan", "سارا ريلدان"),
]
SPECIALTIES = (("Petrol Engines", "محركات البنزين"), ("Brakes", "المكابح"),
               ("Tires", "الإطارات"), ("Diesel Engines", "محركات الديزل"))
GOVERNORATES = (("Nablus", "نابلس"), ("Hebron", "الخليل"), ("Jenin", "جنين"),
                ("Bethlehem", "بيت لحم"), ("Jericho", "أريحا"), ("Gaza", "غزة"))
CASES = ("matching", "mismatching", "expired", "unclear")


def rtl(value):
    return get_display(arabic_reshaper.reshape(value))


def draw_card(i, document, case, font_path, rng):
    image = Image.new("RGB", SIZE, rng.choice(("#f4e8d4", "#f3e6d9", "#f1e9d8", "#f8efe1")))
    draw = ImageDraw.Draw(image)
    font = lambda size: ImageFont.truetype(str(font_path), size)
    ink, dark_green, red = "#242a24", "#214336", "#a12e3e"

    draw.rounded_rectangle((10, 10, 1190, 705), 25, outline=dark_green, width=3)
    draw.rectangle((28, 24, 1172, 66), fill=red)
    draw.text((47, 29), "SYNTHETIC TRAINING SPECIMEN", font=font(27), fill="white")
    draw.text((1153, 29), rtl("عينة تدريبية اصطناعية"), font=font(27), fill="white", anchor="ra")
    draw.text((42, 82), rtl("بطاقة تأهيل مهني"), font=font(31), fill=ink)
    draw.text((42, 116), "Vocational Qualification Card", font=font(25), fill=ink)
    draw.text((570, 88), "Palestine | Vocational training", font=font(22), fill=dark_green)
    draw.text((1151, 86), rtl("فلسطين | التدريب المهني"), font=font(26),
              fill=dark_green, anchor="ra")
    draw.line((34, 151, 1166, 151), fill=dark_green, width=2)
    for x in (393, 902):
        draw.line((x, 168, x, 544), fill="#c9bcaa", width=2)

    labels = [
        (43, 175, "Governorate", "المحافظة"), (43, 267, "Date of birth", "تاريخ الميلاد"),
        (43, 363, "ID number", "رقم الهوية"), (412, 175, "Name", "الاسم"),
        (412, 260, "Specialty", "التخصص"), (412, 351, "Qualification no.", "رقم التأهيل"),
        (412, 419, "Issue date", "تاريخ الإصدار"), (412, 487, "Expiry date", "تاريخ الانتهاء"),
        (928, 456, "Card no.", "رقم البطاقة"),
    ]
    for x, y, en, ar in labels:
        draw.text((x, y), rtl(ar), font=font(20), fill=dark_green)
        offset = 102 if x in (43, 928) else 0
        draw.text((x + offset, y + 24 if not offset else y), en, font=font(17), fill=dark_green)
    for key, value in document.items():
        left, top, right, bottom = REGIONS[key]
        draw.rounded_rectangle((left - 3, top, right, bottom), 5, fill="#fffaf2")
        is_ar = key.endswith("_ar")
        x = right - 14 if is_ar else left + 10
        draw.text((x + rng.randint(-3, 3), top + 2), rtl(value) if is_ar else value,
                  font=font(22 if key == "governorate_ar" else 25 + i % 3),
                  fill=ink, anchor="ra" if is_ar else "la")

    draw.rounded_rectangle((926, 171, 1169, 435), 12, fill="#ded8ca", outline="#b2a998")
    draw.ellipse((1023, 218, 1072, 267), fill="#aaa195")
    draw.rounded_rectangle((987, 282, 1108, 353), 28, fill="#aaa195")
    draw.text((1047, 375), "PORTRAIT PLACEHOLDER", font=font(16), fill=ink, anchor="ma")
    draw.text((1047, 397), rtl("موضع الصورة"), font=font(18), fill=ink, anchor="ma")

    draw.polygon([(26, 582), (1174, 566), (1174, 591), (26, 610)], fill="#272724")
    draw.polygon([(26, 614), (1174, 596), (1174, 623), (26, 641)], fill="#fffaf2")
    draw.polygon([(26, 645), (1174, 628), (1174, 648), (26, 671)], fill=dark_green)
    draw.polygon([(26, 582), (206, 625), (26, 671)], fill=red)
    draw.text((45, 677), "FICTIONAL DATA • ACADEMIC USE ONLY", font=font(17), fill=ink)
    draw.text((1160, 676), rtl("بيانات خيالية للاستخدام الأكاديمي فقط"), font=font(20),
              fill=ink, anchor="ra")

    if case == "unclear":
        raster = np.random.default_rng(200 + i)
        for key in ("id", "name", "name_ar", "specialty", "specialty_ar", "expiry"):
            box = REGIONS[key]
            crop = image.crop(box).filter(ImageFilter.GaussianBlur(6 + i % 5))
            pixels = np.array(crop, dtype=np.int16)
            noise = raster.integers(-72, 38, (*pixels.shape[:2], 1))
            image.paste(Image.fromarray(np.clip(pixels + noise, 0, 255).astype("uint8")), box)
    return image


def create(output, font_path):
    output.mkdir(parents=True, exist_ok=True)
    rng = random.Random(5802)
    identities = rng.sample(range(2341, 9877), len(IDENTITIES))
    manifest = []
    for i, (name, name_ar) in enumerate(IDENTITIES):
        split = "train" if i < 12 else "test"
        case = CASES[i % len(CASES)]
        specialty, specialty_ar = SPECIALTIES[(i // 2) % len(SPECIALTIES)]
        governorate, governorate_ar = GOVERNORATES[i % len(GOVERNORATES)]
        registration = {"id": f"AX-{identities[i]}", "name": name, "name_ar": name_ar,
                        "specialty": specialty, "specialty_ar": specialty_ar}
        document = dict(
            registration, governorate=governorate, governorate_ar=governorate_ar,
            dob=date(1982 + i, i % 12 + 1, i % 20 + 3).strftime("%d/%m/%Y"),
            qualification=f"FQ-{6200 + i}", card_number=f"SC-{9001 + i}",
            issue=date(2022, i % 10 + 1, 8 + i % 16).strftime("%d/%m/%Y"),
            expiry=date(2025 if case == "expired" else 2030,
                        i % 10 + 1, 10 + i % 16).strftime("%d/%m/%Y"),
        )
        if case == "mismatching":
            document["id"] = f"BX-{identities[i]}"
        image = draw_card(i, document, case, font_path, rng)
        sample = f"sample-{i + 1:02}"
        filename = sample + (".jpg" if i % 3 == 1 else ".png")
        image.save(output / filename, quality=72 + i % 15, optimize=True)
        manifest.append({"sample": sample, "file": filename, "split": split, "case": case,
                         "registration": registration, "document": document})
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
                                          encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--font", type=Path, required=True, help="An Arabic-capable font such as Arial")
    args = parser.parse_args()
    create(args.output, args.font)

