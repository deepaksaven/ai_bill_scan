from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import List
import random
import io
import json
import hashlib
import time
import base64
import os

try:
    from PIL import Image
    PILLOW_AVAILABLE = True
except ImportError:
    PILLOW_AVAILABLE = False

try:
    import anthropic as _anthropic_module
    _anthropic_key = os.environ.get("ANTHROPIC_API_KEY", "")
    CLAUDE_CLIENT = _anthropic_module.Anthropic(api_key=_anthropic_key) if _anthropic_key else None
except ImportError:
    CLAUDE_CLIENT = None


class Product(BaseModel):
    name: str
    quantity: int
    confidence: float

class DetectionResponse(BaseModel):
    products: List[Product]
    image_width: int
    image_height: int
    processing_time_ms: float

class InventoryMatch(BaseModel):
    id: str
    name: str
    confidence: float

class InventoryDetectionResponse(BaseModel):
    status: str
    matches: List[InventoryMatch]
    image_width: int
    image_height: int
    processing_time_ms: float
    message: str


PRODUCT_CATALOG = [
    ("Milk", 0.95), ("Bread", 0.92), ("Eggs", 0.88), ("Butter", 0.85),
    ("Cheese", 0.90), ("Yogurt", 0.87), ("Orange Juice", 0.83),
    ("Paneer", 0.91), ("Rice", 0.89), ("Biscuits", 0.84),
    ("Chips", 0.86), ("Water Bottle", 0.93), ("Cooking Oil", 0.88),
    ("Tomato Sauce", 0.82), ("Cereal", 0.79),
]

app = FastAPI(title="AI Product Detection Service", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def health_check():
    return {
        "status": "ok",
        "message": "AI Product Detection Service is running",
        "version": "2.0.0",
        "claude_vision": CLAUDE_CLIENT is not None,
    }


@app.get("/products/catalog")
def get_catalog():
    return {"products": [name for name, _ in PRODUCT_CATALOG], "total": len(PRODUCT_CATALOG)}


def _simulate_detection(filename, file_size, width, height):
    detected = []
    milk_confidence = 0.95 + random.uniform(-0.02, 0.02)
    detected.append({"name": "Milk", "quantity": 2, "confidence": round(milk_confidence, 2)})
    extra_count = 0
    if file_size > 100_000: extra_count += 1
    if file_size > 500_000: extra_count += 1
    if file_size > 1_000_000: extra_count += 1
    if width * height > 500_000: extra_count += 1
    remaining = PRODUCT_CATALOG[1:]
    random.seed(file_size)
    chosen = random.sample(remaining, min(extra_count, len(remaining)))
    for name, base_conf in chosen:
        noise = random.uniform(-0.05, 0.05)
        detected.append({"name": name, "quantity": random.randint(1, 4), "confidence": round(min(1.0, base_conf + noise), 2)})
    return detected


@app.post("/detect", response_model=DetectionResponse)
async def detect_products(image: UploadFile = File(...)):
    ALLOWED = {"image/jpeg", "image/png", "image/webp", "image/bmp"}
    if image.content_type not in ALLOWED:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: '{image.content_type}'.")
    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(image_bytes) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large. Max 20 MB.")
    img_width, img_height = 0, 0
    if PILLOW_AVAILABLE:
        try:
            pil_image = Image.open(io.BytesIO(image_bytes))
            img_width, img_height = pil_image.size
        except Exception:
            pass
    start_time = time.perf_counter()
    raw_products = _simulate_detection(image.filename or "unknown.jpg", len(image_bytes), img_width, img_height)
    processing_ms = (time.perf_counter() - start_time) * 1000
    return DetectionResponse(
        products=[Product(**p) for p in raw_products],
        image_width=img_width,
        image_height=img_height,
        processing_time_ms=round(processing_ms, 3),
    )


def _claude_detect(image_bytes: bytes, mime_type: str, inventory: list) -> dict:
    """Call Claude Vision API to identify a product from the inventory."""
    inventory_text = "\n".join(f"- id={item['id']} name={item['name']}" for item in inventory)
    image_b64 = base64.standard_b64encode(image_bytes).decode("utf-8")

    prompt = (
        "You are a product scanner for a grocery/supermarket store.\n"
        "Look at this camera image and identify which product from the inventory is being shown.\n\n"
        f"Inventory:\n{inventory_text}\n\n"
        "Return ONLY valid JSON (no markdown, no extra text):\n"
        "{\"status\": \"detected\", \"matches\": [{\"id\": \"...\", \"name\": \"...\", \"confidence\": 0.95}]}\n\n"
        "Rules:\n"
        "- Include the top 1-3 best matches from the inventory only\n"
        "- confidence is 0.0-1.0 (how certain you are this product is shown in the image)\n"
        "- If image is too blurry: {\"status\": \"blurry\", \"matches\": []}\n"
        "- If no inventory product is visible: {\"status\": \"not_found\", \"matches\": []}\n"
        "- id and name MUST exactly match entries from the inventory list\n"
        "- Sort matches by confidence descending"
    )

    response = CLAUDE_CLIENT.messages.create(
        model="claude-haiku-4-5",
        max_tokens=512,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": mime_type,
                            "data": image_b64,
                        },
                    },
                    {"type": "text", "text": prompt},
                ],
            }
        ],
    )

    text = response.content[0].text.strip()
    # Strip markdown code fences if Claude wraps output
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    return json.loads(text.strip())


@app.post("/detect-inventory", response_model=InventoryDetectionResponse)
async def detect_with_inventory(
    image: UploadFile = File(...),
    products: str = Form(default="[]"),
):
    t0 = time.perf_counter()

    ALLOWED = {"image/jpeg", "image/png", "image/webp", "image/bmp"}
    if image.content_type not in ALLOWED:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: '{image.content_type}'.")

    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(image_bytes) > 20 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large. Max 20 MB.")

    try:
        inventory = json.loads(products)
    except (json.JSONDecodeError, TypeError):
        inventory = []

    img_width, img_height = 0, 0
    is_blurry = False

    if PILLOW_AVAILABLE:
        try:
            from PIL import ImageFilter, ImageStat as PILStat
            pil_img = Image.open(io.BytesIO(image_bytes))
            img_width, img_height = pil_img.size
            gray = pil_img.convert("L")
            edges = gray.filter(ImageFilter.FIND_EDGES)
            stat = PILStat.Stat(edges)
            is_blurry = stat.mean[0] < 2.0
        except Exception:
            pass

    def empty(status: str, msg: str) -> InventoryDetectionResponse:
        return InventoryDetectionResponse(
            status=status, matches=[],
            image_width=img_width, image_height=img_height,
            processing_time_ms=round((time.perf_counter() - t0) * 1000, 2),
            message=msg,
        )

    if is_blurry:
        return empty("blurry", "Image too blurry. Hold the product steady and try again.")

    if not inventory:
        return empty("not_found", "No products in inventory to match against.")

    # ── Real Claude Vision API ──────────────────────────────────────────────
    if CLAUDE_CLIENT:
        try:
            result = _claude_detect(image_bytes, image.content_type, inventory)
            status = result.get("status", "detected")
            raw_matches = result.get("matches", [])

            if status == "blurry":
                return empty("blurry", "Image too blurry. Hold the product steady and try again.")
            if status == "not_found" or not raw_matches:
                return empty("not_found", "No matching product found. Try a closer, clearer shot.")

            matches = [
                InventoryMatch(
                    id=m.get("id", ""),
                    name=m.get("name", ""),
                    confidence=round(max(0.0, min(1.0, float(m.get("confidence", 0.5)))), 2),
                )
                for m in raw_matches[:3]
            ]
            matches.sort(key=lambda m: m.confidence, reverse=True)
            return InventoryDetectionResponse(
                status="detected",
                matches=matches,
                image_width=img_width,
                image_height=img_height,
                processing_time_ms=round((time.perf_counter() - t0) * 1000, 2),
                message=f"Claude Vision identified {len(matches)} match(es).",
            )
        except Exception as e:
            print(f"[Claude Vision] Error: {e} — falling back to simulation")

    # ── Fallback simulation (no API key or Claude errored) ──────────────────
    import re as _re
    _norm = lambda s: _re.sub(r'[^a-z0-9]', '', s.lower())
    _fname_norm = _norm(image.filename or "")
    boosted_item = None
    for item in inventory:
        item_norm = _norm(item.get("name", ""))
        if item_norm and len(item_norm) > 3 and item_norm in _fname_norm:
            boosted_item = item
            break

    file_hash = hashlib.md5(image_bytes[:2048]).hexdigest()
    random.seed(int(file_hash[:8], 16))

    n = min(3, len(inventory))
    pool = [i for i in inventory if i.get("id") != (boosted_item or {}).get("id")]
    chosen = ([boosted_item] if boosted_item else []) + random.sample(pool, max(0, n - (1 if boosted_item else 0)))
    chosen = chosen[:n]

    size_bonus = min(0.12, len(image_bytes) / (800 * 1024) * 0.12)
    base_conf = 0.95 + random.uniform(0, 0.04) if boosted_item else 0.68 + random.random() * 0.28 + size_bonus

    sim_matches = []
    for i, item in enumerate(chosen):
        conf = base_conf * (0.72 ** i) + random.uniform(-0.03, 0.03)
        sim_matches.append(InventoryMatch(
            id=item.get("id", ""),
            name=item.get("name", ""),
            confidence=round(max(0.10, min(0.99, conf)), 2),
        ))
    sim_matches.sort(key=lambda m: m.confidence, reverse=True)

    return InventoryDetectionResponse(
        status="detected",
        matches=sim_matches,
        image_width=img_width,
        image_height=img_height,
        processing_time_ms=round((time.perf_counter() - t0) * 1000, 2),
        message=f"[Simulation] Set ANTHROPIC_API_KEY for real AI vision.",
    )
