# AI Product Detection Service

This FastAPI service simulates product detection from an uploaded image.

## Install

```bash
cd ai-service
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

## Run

```bash
uvicorn main:app --reload --port 8000
```

## Endpoint

```text
POST http://localhost:8000/detect
```

Use form-data:

```text
key: image
type: File
value: any image file
```

Example response:

```json
{
  "products": [
    {
      "name": "Milk",
      "quantity": 2,
      "confidence": 0.95
    }
  ]
}
```
