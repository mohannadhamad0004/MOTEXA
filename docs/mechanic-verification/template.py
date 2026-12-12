"""Field locations for the fictional Palestinian vocational card template."""

SIZE = (1200, 715)

# Each row has a bilingual label; values are cropped independently for OCR.
# Arabic name and specialty occupy the upper lanes of their bilingual rows.
REGIONS = {
    "governorate": (146, 205, 377, 237),
    "governorate_ar": (146, 237, 377, 267),
    "dob": (146, 300, 377, 339),
    "id": (146, 396, 377, 435),
    "name_ar": (552, 169, 887, 208),
    "name": (552, 212, 887, 251),
    "specialty_ar": (552, 254, 887, 293),
    "specialty": (552, 297, 887, 336),
    "qualification": (552, 357, 887, 396),
    "issue": (552, 425, 887, 464),
    "expiry": (552, 493, 887, 532),
    "card_number": (919, 493, 1173, 532),
}
