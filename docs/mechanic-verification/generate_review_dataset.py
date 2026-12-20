"""Generate marked academic cards for the MOTEXA reviewer. Reference pixels are never copied."""

import argparse
from datetime import date
import json
from pathlib import Path
import random

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

from generate import GOVERNORATES, IDENTITIES, draw_card
from template import REGIONS


CASES = ("matching", "wrong_id", "wrong_name", "wrong_specialty", "expired", "unclear")
SPECIALTIES = (
    ("Petrol Engines", "محركات البنزين"), ("Diesel Engines", "محركات الديزل"),
    ("Electric Vehicles", "المركبات الكهربائية"), ("Transmission", "ناقل الحركة"),
    ("Auto Electrical", "كهرباء السيارات"), ("Suspension", "نظام التعليق"),
)
FAMILIES = (("Tivan", "تيفان"), ("Sernal", "سيرنال"), ("Dovar", "دوفار"), ("Tarelin", "تارلين"))


def capture_contrast(reference):
    if reference is None:
        return .9
    with Image.open(reference) as original:
        image = original.convert("L")
        width, height = image.size
        # Only the printed template header, above the portrait and applicant fields.
        header = np.asarray(image.crop((int(.33 * width), int(.04 * height), int(.61 * width), int(.16 * height))))
    span = np.percentile(header, 90) - np.percentile(header, 10)
    return float(np.clip(span / 155, .78, 1.05))


def render_dataset(output, font, reference):
    output.mkdir(parents=True, exist_ok=True)
    rng = random.Random(413697)
    people = rng.sample(range(1000, 9900), 72)
    contrast = capture_contrast(reference)
    manifest = []
    for index, identifier in enumerate(people):
        case = CASES[index % len(CASES)]
        split = "train" if index < 48 else "test"
        en_first, ar_first = (value.split()[0] for value in IDENTITIES[index % len(IDENTITIES)])
        en_last, ar_last = FAMILIES[index // len(IDENTITIES)]
        specialty_index = ((index // len(CASES)) + index % len(CASES)) % len(SPECIALTIES)
        specialty, specialty_ar = SPECIALTIES[specialty_index]
        registration = {"id": f"AX-{identifier}", "name": f"{en_first} {en_last}",
                        "name_ar": f"{ar_first} {ar_last}", "specialty": specialty, "specialty_ar": specialty_ar}
        governorate, governorate_ar = GOVERNORATES[index % len(GOVERNORATES)]
        document = dict(registration, governorate=governorate, governorate_ar=governorate_ar,
                        dob=date(1980 + index % 24, 1 + index % 12, 2 + index % 24).strftime("%d/%m/%Y"),
                        qualification=f"FQ-{index + 1400}", card_number=f"SC-{index + 3100}",
                        issue=f"12/{1 + index % 12:02}/2022", expiry=f"18/{1 + index % 12:02}/{2025 if case == 'expired' else 2031}")
        if case == "wrong_id":
            document["id"] = f"AX-{identifier // 10 * 10 + (identifier + 1) % 10}"
        if case == "wrong_name":
            document["name"] += "n"
            document["name_ar"] += "ن"
        if case == "wrong_specialty":
            document["specialty"], document["specialty_ar"] = SPECIALTIES[(specialty_index + 1) % len(SPECIALTIES)]
        image = draw_card(index, document, case, font, rng)
        capture = (index // len(CASES)) % 4
        if capture == 1:
            image = ImageEnhance.Contrast(image).enhance(contrast)
        if capture == 2:
            image = ImageEnhance.Brightness(image).enhance(.86)
        if capture == 3 and case != "unclear":
            for field in ("id", "name", "name_ar", "specialty", "specialty_ar", "expiry"):
                bounds = REGIONS[field]
                image.paste(image.crop(bounds).filter(ImageFilter.GaussianBlur(.55)), bounds)
        key = f"review-{index + 1:03}"
        filename = key + (".jpg" if capture in (1,3) else ".png")
        image.save(output / filename, quality=74, optimize=True)
        manifest.append(dict(sample=key,file=filename,split=split,case=case,registration=registration,document=document))
    (output / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n",encoding="utf-8")
    print(f"Generated {len(manifest)} marked cards across {len(CASES)} cases (48 train, 24 held out).")


if __name__ == "__main__":
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument("--output",type=Path,required=True)
    args.add_argument("--font",type=Path,required=True)
    args.add_argument("--reference",type=Path,help="Use only anonymized contrast from the printed reference header")
    options=args.parse_args()
    render_dataset(options.output,options.font,options.reference)
