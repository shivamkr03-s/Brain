"""MRI classification. The small demo uses only the notebook's labeled montage."""
from hashlib import sha256
from io import BytesIO
import os
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[1]
LABELS = ("glioma", "meningioma", "no_tumor", "pituitary")
MAX_BYTES = 10 * 1024**2
# The original file is the untrained EfficientNet-B0 from the benchmark cell.
BENCHMARK_SHA = "cb44dbc7372c07252efd7a2d6664071199fd2e9268224f9796a7d673b9fc95c9"


def decode(data: bytes) -> Image.Image:
    try:
        with Image.open(BytesIO(data), formats=["JPEG", "PNG"]) as original:
            if original.width * original.height > 16_000_000 or min(original.size) < 32:
                raise ValueError("Use an image at least 32 pixels per side and up to 16 megapixels.")
            if getattr(original, "is_animated", False):
                raise ValueError("Choose a single MRI slice.")
            image = ImageOps.exif_transpose(original).convert("RGB")
    except (OSError, SyntaxError, Image.DecompressionBombError) as exc:
        raise ValueError("Choose a readable PNG or JPEG image.") from exc
    low, high = image.convert("L").getextrema()
    if high - low < 5:
        raise ValueError("This image looks blank. Choose another scan.")
    return image


def features(image):
    gray = image.convert("L")
    # Remove empty borders, retain the relative position of structures.
    bounds = gray.point(lambda v: 255 if v > 20 else 0).getbbox()
    resized = gray.crop(bounds).resize((96, 96), Image.Resampling.BICUBIC)
    pixels = np.asarray(resized, dtype=np.float32)

    def unit(array):
        return array.ravel() / max(float(np.linalg.norm(array)), 1e-8)

    def pool(array):
        return array.reshape(12, 8, 12, 8).mean((1, 3))

    intensities = pool(pixels - pixels.mean())
    edges = pool(np.hypot(*np.gradient(pixels)))
    histogram, _ = np.histogram(pixels, bins=24, range=(0, 256))
    return unit(np.concatenate([unit(intensities), unit(edges), unit(histogram)]))


class DemoClassifier:
    name = "Nearest neighbor"
    demo = True
    device = "cpu"

    def __init__(self):
        self.references = []
        for label in LABELS:
            paths = sorted((ROOT / "server" / "training").glob(f"{label}-*.png"))
            self.references.append(np.stack([features(decode(p.read_bytes())) for p in paths]))

    def predict(self, image):
        vector = features(image)
        # Best cosine match per class. Similarities are independent, not probabilities.
        return [float(np.clip((refs @ vector).max(), 0, 1)) for refs in self.references]


class DreamerClassifier:
    name = "DreamerVision"
    demo = False

    def __init__(self, path):
        import torch
        from .dreamer import DreamerVision

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.network = DreamerVision(dropout=0.2)
        weights = torch.load(path, map_location="cpu", weights_only=True)
        self.network.load_state_dict(weights, strict=True)
        self.network.to(self.device).eval()

    def predict(self, image):
        import torch

        resized = image.resize((224, 224), Image.Resampling.BILINEAR)
        x = torch.from_numpy(np.array(resized)).permute(2, 0, 1).float() / 255
        x = (x - torch.tensor([0.485, 0.456, 0.406])[:, None, None]) / torch.tensor(
            [0.229, 0.224, 0.225]
        )[:, None, None]
        with torch.inference_mode():
            logits = self.network(x.unsqueeze(0).to(self.device))
            return logits.softmax(dim=1)[0].tolist()


def load_model():
    override = os.getenv("BRAIN_WEIGHTS")
    path = Path(override) if override else ROOT / "dreamer_vision_tumor.pth"
    if not override and (not path.exists() or sha256(path.read_bytes()).hexdigest() == BENCHMARK_SHA):
        return DemoClassifier()
    return DreamerClassifier(path)

