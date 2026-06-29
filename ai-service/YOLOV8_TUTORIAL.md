# YOLOv8 from Scratch — Supermarket Product Detection
## A complete beginner's guide

---

## Table of Contents
1. What is Object Detection?
2. What are Bounding Boxes?
3. What are Confidence Scores?
4. What is YOLO?
5. Dataset Preparation
6. Image Labeling with Label Studio
7. Dataset Structure (YOLO format)
8. Training YOLOv8
9. Inference (running the model on new images)
10. Integrating with FastAPI

---

## 1. What is Object Detection?

**Object detection** answers two questions at once:
- *What* objects are in this image?
- *Where* exactly are they?

### Classification vs Detection vs Segmentation

```
Classification:  "There is a milk bottle in this image."
                 → one label per whole image

Detection:       "There is a milk bottle at position (x=120, y=45,
                  width=80, height=200) and a bread loaf at (x=300 ...)"
                 → label + location for every object

Segmentation:    "These exact 1,240 pixels belong to the milk bottle."
                 → pixel-level mask per object
```

For a supermarket shelf scanner, **detection** is the right choice:
we need to know WHAT product is there AND WHERE on the shelf it is
so we can count, price-check, or reorder stock.

---

## 2. What are Bounding Boxes?

A **bounding box** (bbox) is a rectangle drawn around a detected object.

```
Image (640 × 480 pixels)
┌──────────────────────────────────────────┐
│                                          │
│   ┌──────────┐   ┌────────┐             │
│   │  MILK    │   │ BREAD  │             │
│   │  ●●●●●   │   │ ~~~~~~ │             │
│   └──────────┘   └────────┘             │
│       ↑               ↑                 │
│  bounding box    bounding box           │
└──────────────────────────────────────────┘
```

### Two coordinate formats

**Pixel format** (absolute):
```
x_min=50, y_min=30, x_max=150, y_max=280
```
→ top-left corner at (50, 30), bottom-right at (150, 280)

**YOLO normalized format** (relative to image size):
```
x_center = (50 + 150) / 2 / 640  = 0.156   (center x ÷ image width)
y_center = (30 + 280) / 2 / 480  = 0.323   (center y ÷ image height)
width    = (150 - 50)     / 640  = 0.156   (box width ÷ image width)
height   = (280 - 30)     / 480  = 0.521   (box height ÷ image height)
```
→ All values between 0.0 and 1.0
→ Works for any image size (no hard-coded pixel values)

YOLO always uses the normalized format internally.

---

## 3. What are Confidence Scores?

A **confidence score** is a number between 0.0 and 1.0 that says
how certain the model is about a detection.

```
confidence = 0.95  → 95% sure this is a Milk bottle  ✓
confidence = 0.72  → 72% sure this is Bread           (probably right)
confidence = 0.35  → 35% sure this is Cheese          (likely wrong, discard)
```

### Threshold filtering

We set a **confidence threshold** (commonly 0.5 or 0.25).
Any detection below the threshold is discarded.

```python
threshold = 0.5

detections = [
    {"name": "Milk",   "confidence": 0.95},  # ✓ keep
    {"name": "Bread",  "confidence": 0.72},  # ✓ keep
    {"name": "Cheese", "confidence": 0.35},  # ✗ discard (< 0.5)
]

final = [d for d in detections if d["confidence"] >= threshold]
```

### NMS — Non-Maximum Suppression

The model may draw multiple overlapping boxes on the same object.
NMS keeps only the box with the highest confidence and removes
the overlapping lower-confidence duplicates.

```
Before NMS:          After NMS:
┌──────────┐         ┌──────────┐
│ 0.93 ████│──┐      │ 0.93 ████│
│   ┌──────┤  │  →   └──────────┘
└───┤ 0.87 │  │
    └──────┘──┘
   Two boxes, same milk bottle
```

---

## 4. What is YOLO?

**YOLO = You Only Look Once**

Traditional detection ran a sliding window over the image thousands
of times. YOLO looks at the whole image exactly once — making it
fast enough for real-time video.

### YOLO versions (brief history)

| Version | Year | Key improvement          |
|---------|------|--------------------------|
| YOLOv1  | 2016 | Original — real-time idea|
| YOLOv5  | 2020 | Very popular, easy API   |
| YOLOv8  | 2023 | Ultralytics, best accuracy/speed balance |
| YOLOv11 | 2024 | Latest Ultralytics release |

**We use YOLOv8** — it is the most documented, has the cleanest API,
and runs on a laptop CPU (slowly) or GPU (fast).

### How YOLOv8 works internally (simplified)

```
Input image (640×640 px)
        │
        ▼
┌───────────────────┐
│  Backbone (CSP)   │  Extract features — edges, shapes, textures
│  (feature extractor)│
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  Neck (FPN+PAN)   │  Combine features at different scales
│  (scale combiner) │  (detect small chips AND large milk jugs)
└─────────┬─────────┘
          │
          ▼
┌───────────────────┐
│  Head (Detect)    │  For every cell in a grid, predict:
│                   │    - Is there an object here?
│                   │    - What class is it?
│                   │    - What is the bounding box?
└─────────┬─────────┘
          │
          ▼
Detections: [(Milk, bbox, 0.95), (Bread, bbox, 0.91), ...]
```

---

## 5. Dataset Preparation

### How much data do you need?

| Situation                  | Images per class |
|----------------------------|-----------------|
| Quick prototype            | 50–100          |
| Decent accuracy            | 200–500         |
| Production quality          | 1000+           |

For a supermarket scanner with 15 products → aim for 200+ images per product.

### Where to find images

**Option A — Photograph yourself (best)**
```
- Photograph shelves in different supermarkets
- Vary lighting: bright, dim, fluorescent
- Vary angles: straight-on, slight tilt, close-up
- Include partial occlusion (products partially hidden)
- Include different packaging sizes (500ml vs 1L milk)
```

**Option B — Open datasets**
```
- Open Images Dataset (Google): storage.googleapis.com/openimages
- Roboflow Universe:            universe.roboflow.com
  Search "supermarket" → thousands of labeled datasets
- Kaggle:                       kaggle.com
  Search "grocery detection"
```

**Option C — Data augmentation** (generate more from fewer)
YOLOv8 does this automatically during training:
- flipping, rotating, cropping
- brightness/contrast changes
- adding noise

### Folder structure before labeling

```
supermarket_dataset/
├── images/
│   ├── IMG_001.jpg
│   ├── IMG_002.jpg
│   └── ...
└── labels/           ← we will create this during labeling
```

---

## 6. Image Labeling

Labeling = drawing bounding boxes and assigning class names.
This is the most time-consuming part of any detection project.

### Tool: Label Studio (free, open-source)

```bash
# Install
pip install label-studio

# Start the server
label-studio start

# Opens at http://localhost:8080
```

### Labeling workflow in Label Studio

```
1. Create project → select "Object Detection with Bounding Boxes"
2. Add labels:     Milk, Bread, Eggs, Butter, Cheese, Paneer ...
3. Import images:  drag-and-drop your images folder
4. For each image:
     a. Click the label (e.g. "Milk")
     b. Draw a rectangle around every Milk bottle
     c. Repeat for every product in the image
     d. Click Submit
5. Export → YOLO format
```

### Alternative tools

| Tool           | Notes                          |
|----------------|-------------------------------|
| Roboflow       | Web-based, free tier, exports YOLO |
| CVAT           | Open source, self-hosted       |
| makesense.ai   | In-browser, no install needed  |
| LabelImg       | Desktop app, simpler interface |

### Labeling tips for supermarkets

```
✓ Label the entire product including packaging
✓ Label partially visible products (teach the model occlusion)
✓ When two products touch, draw separate tight boxes
✗ Don't label blurry products — they confuse the model
✗ Don't skip products just because they're small
```

---

## 7. YOLO Dataset Format

After exporting from Label Studio you get this structure:

```
dataset/
├── images/
│   ├── train/          ← 80% of images
│   │   ├── IMG_001.jpg
│   │   └── ...
│   └── val/            ← 20% of images (validation)
│       ├── IMG_201.jpg
│       └── ...
├── labels/
│   ├── train/
│   │   ├── IMG_001.txt   ← one .txt per image
│   │   └── ...
│   └── val/
│       ├── IMG_201.txt
│       └── ...
└── data.yaml             ← configuration file
```

### Label file format (.txt)

Each line = one object in the image.
```
<class_id>  <x_center>  <y_center>  <width>  <height>
```

Example `IMG_001.txt`:
```
0  0.156  0.323  0.156  0.521
1  0.612  0.410  0.120  0.380
0  0.820  0.300  0.140  0.510
```
Line 1: class 0 (Milk) at center (0.156, 0.323), size 0.156×0.521
Line 2: class 1 (Bread) at center (0.612, 0.410), size 0.120×0.380
Line 3: another class 0 (Milk) bottle

### data.yaml — the configuration file

```yaml
# data.yaml
path: /home/user/supermarket_dataset  # absolute path to dataset root

train: images/train   # relative to path
val:   images/val     # relative to path

nc: 3               # number of classes (nc = number of classes)

names:              # class names — index must match label files
  0: Milk
  1: Bread
  2: Paneer
```

---

## 8. Training YOLOv8

### Install dependencies

```bash
pip install ultralytics
# Installs YOLOv8 + PyTorch + all dependencies
```

### Model size options

```
yolov8n.pt   nano    3.2 MB   fastest, least accurate  (mobile/edge)
yolov8s.pt   small   11 MB    good for CPU training
yolov8m.pt   medium  26 MB    balance of speed/accuracy
yolov8l.pt   large   44 MB    high accuracy, needs GPU
yolov8x.pt   xlarge  68 MB    best accuracy, needs strong GPU
```

For a beginner project on a laptop: **yolov8s** (small).

### Training script — fully commented

```python
# train.py
from ultralytics import YOLO

# --------------------------------------------------
# STEP 1: Load a pre-trained model
# --------------------------------------------------
# "Transfer learning" = start from a model already trained
# on 80 general classes (COCO dataset: cars, people, animals...)
# and fine-tune it on our 15 supermarket products.
#
# Why? Training from random weights on 15 classes with 3,000 images
# would take weeks and give poor results. Starting from COCO weights
# that already understand "shapes, edges, textures" takes minutes.

model = YOLO("yolov8s.pt")
# First run: automatically downloads yolov8s.pt (~11 MB) from internet.
# Subsequent runs: loads from local cache.

# --------------------------------------------------
# STEP 2: Train
# --------------------------------------------------
results = model.train(
    data="dataset/data.yaml",  # path to our dataset config

    epochs=50,
    # One epoch = the model sees ALL training images once.
    # After 50 epochs it has seen every image 50 times.
    # Rule of thumb:
    #   100 images/class → 100 epochs
    #   500 images/class → 50 epochs
    #   More data → fewer epochs needed

    imgsz=640,
    # Resize all images to 640×640 pixels before feeding the model.
    # YOLOv8 expects square images. Larger = more accurate but slower.
    # 416 is faster; 1280 is more accurate (needs more VRAM).

    batch=16,
    # How many images to process simultaneously before updating weights.
    # GPU: 16–32 works well.
    # CPU: use batch=4 to avoid running out of memory.

    device="cpu",
    # "cpu"  → use CPU (slow but works everywhere)
    # "mps"  → Apple Silicon GPU (MacBook M1/M2/M3)
    # "cuda" → NVIDIA GPU (fastest)
    # "0"    → first NVIDIA GPU by index

    project="runs/train",  # where to save results
    name="supermarket_v1", # subfolder name

    patience=10,
    # Early stopping: if validation metric doesn't improve for
    # 10 consecutive epochs, stop training automatically.
    # Prevents wasting time once the model has converged.

    save=True,
    # Save the best model weights as best.pt
    # and the last epoch as last.pt

    plots=True,
    # Generate training graphs:
    #   - loss curves (should decrease over epochs)
    #   - precision-recall curves
    #   - confusion matrix
)

print("Training complete!")
print(f"Best model saved at: {results.save_dir}/weights/best.pt")
```

Run it:
```bash
python train.py
```

### What to watch during training

```
Epoch   GPU_mem   box_loss   cls_loss   dfl_loss   Precision   Recall
  1/50    1.2G      2.841      3.721      1.432       0.312      0.281
  5/50    1.2G      1.923      2.104      1.201       0.521      0.489
 20/50    1.2G      1.102      1.034      0.912       0.731      0.712
 50/50    1.2G      0.834      0.721      0.801       0.891      0.867
```

**box_loss** → how accurate the bounding box positions are (lower = better)
**cls_loss** → how accurate the class predictions are (lower = better)
**Precision** → of all "Milk" detections, what % were actually Milk?
**Recall**    → of all real Milk bottles, what % did we detect?

Both Precision and Recall should increase toward 1.0.

---

## 9. Inference — Running the model on new images

```python
# detect.py
from ultralytics import YOLO

# --------------------------------------------------
# Load our trained model
# --------------------------------------------------
model = YOLO("runs/train/supermarket_v1/weights/best.pt")
# best.pt = saved at the epoch with highest validation mAP

# --------------------------------------------------
# Run detection on a single image
# --------------------------------------------------
results = model.predict(
    source="test_shelf.jpg",  # can be: image path, folder, URL,
    #                            video file, webcam (source=0)
    conf=0.5,    # confidence threshold — discard below 0.5
    iou=0.45,    # IoU threshold for NMS (Non-Maximum Suppression)
    #              IoU = Intersection over Union
    #              Two boxes with IoU > 0.45 → keep only the best one
    save=True,   # save annotated image to runs/predict/
    show=False,  # show image in a window (True on desktop)
)

# --------------------------------------------------
# Parse results
# --------------------------------------------------
for result in results:
    # result.boxes contains all detected bounding boxes
    boxes = result.boxes

    print(f"Detected {len(boxes)} objects:")
    print("-" * 40)

    for box in boxes:
        # box.xyxy  → tensor([[x_min, y_min, x_max, y_max]])
        # box.xywh  → tensor([[x_center, y_center, width, height]])
        # box.conf  → confidence score (tensor)
        # box.cls   → class index (tensor)

        class_id    = int(box.cls[0])
        class_name  = result.names[class_id]  # e.g. "Milk"
        confidence  = float(box.conf[0])       # e.g. 0.9412
        x1, y1, x2, y2 = box.xyxy[0].tolist() # pixel coords

        print(
            f"  {class_name:<15} "
            f"conf={confidence:.2f}  "
            f"box=({x1:.0f},{y1:.0f}) → ({x2:.0f},{y2:.0f})"
        )
```

### Batch detection (multiple images)

```python
# detect a whole folder
results = model.predict(source="test_images/", conf=0.5)

# detect from a URL
results = model.predict(source="https://example.com/shelf.jpg", conf=0.5)

# detect from webcam (stream)
results = model.predict(source=0, stream=True, conf=0.5)
for r in results:
    # r is one frame
    print(r.boxes)
```

### Count products (for stock management)

```python
from collections import Counter

results = model.predict("shelf.jpg", conf=0.5)
result   = results[0]

# Count how many of each product were detected
names  = [result.names[int(b.cls[0])] for b in result.boxes]
counts = Counter(names)

for product, qty in counts.most_common():
    print(f"  {product}: {qty} units")

# Output:
#   Milk: 3 units
#   Bread: 2 units
#   Paneer: 1 units
```

---

## 10. Integrating with FastAPI (real YOLOv8)

Replace `simulate_detection` in main.py with actual model inference:

```python
# main_real.py  (replace the simulated version)
from ultralytics import YOLO
from PIL import Image
import io, time
from collections import Counter

# Load once at startup — expensive, do NOT reload per request
MODEL = YOLO("runs/train/supermarket_v1/weights/best.pt")

async def detect_products_real(image_bytes: bytes) -> list[dict]:
    """Run actual YOLOv8 inference on uploaded image bytes."""
    pil_image = Image.open(io.BytesIO(image_bytes)).convert("RGB")

    results = MODEL.predict(
        source=pil_image,
        conf=0.5,
        iou=0.45,
        verbose=False,  # suppress console output per request
    )

    result = results[0]
    counts: Counter = Counter()

    # Count detections per class
    for box in result.boxes:
        class_id   = int(box.cls[0])
        class_name = result.names[class_id]
        counts[class_name] += 1

    # Build response list, one entry per unique product
    detected = []
    seen_classes: dict = {}

    for box in result.boxes:
        class_id   = int(box.cls[0])
        class_name = result.names[class_id]
        confidence = float(box.conf[0])

        if class_name not in seen_classes:
            seen_classes[class_name] = confidence
            detected.append({
                "name":       class_name,
                "quantity":   counts[class_name],
                "confidence": round(confidence, 2),
            })
        else:
            # Keep the highest confidence for this class
            seen_classes[class_name] = max(seen_classes[class_name], confidence)

    return detected
```

---

## Summary

```
YOLO Pipeline:

Photograph shelves
      │
      ▼
Label images (draw bboxes, assign class names)
      │
      ▼
Export in YOLO format (images/ + labels/ + data.yaml)
      │
      ▼
Train YOLOv8 (model.train(...))
      │
      ▼
Evaluate metrics (Precision, Recall, mAP)
      │
      ▼
Run inference (model.predict(...))
      │
      ▼
Deploy in FastAPI → POST /detect → JSON response
```

---

## Quick Reference Commands

```bash
# Install
pip install ultralytics label-studio

# Label
label-studio start

# Train
python train.py

# Validate (measure accuracy on val set)
yolo val model=runs/train/supermarket_v1/weights/best.pt data=dataset/data.yaml

# Detect on image
yolo detect predict model=best.pt source=shelf.jpg conf=0.5

# Export model for deployment
yolo export model=best.pt format=onnx   # ONNX (cross-platform)
yolo export model=best.pt format=tflite # TensorFlow Lite (mobile)
```
