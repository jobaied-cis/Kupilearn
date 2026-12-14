"""OCR (Tesseract) for scanned NCTB textbook pages and photographed worksheets.
Bengali + English (`ben+eng` language data required)."""
from __future__ import annotations


def ocr_image(path: str, languages: str = "ben+eng") -> dict:
    import pytesseract
    from PIL import Image

    image = Image.open(path)
    text = pytesseract.image_to_string(image, lang=languages)
    data = pytesseract.image_to_data(image, lang=languages, output_type=pytesseract.Output.DICT)
    confidences = [float(c) for c in data["conf"] if str(c) not in ("-1", "")]
    return {"text": text, "mean_confidence": sum(confidences) / len(confidences) if confidences else 0.0, "engine": "tesseract", "languages": languages}
