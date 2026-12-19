from contextlib import asynccontextmanager
from threading import Lock

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.staticfiles import StaticFiles

from .classifier import LABELS, MAX_BYTES, ROOT, decode, load_model


@asynccontextmanager
async def lifespan(app):
    app.state.model = load_model()
    yield
    del app.state.model


app = FastAPI(title="NeuroLens MRI classifier", lifespan=lifespan)
inference_lock = Lock()


@app.middleware("http")
async def check_size(request, call_next):
    if request.method == "POST":
        length = request.headers.get("content-length", "")
        if not length.isdecimal() or int(length) > MAX_BYTES + 64 * 1024:
            from fastapi.responses import JSONResponse
            return JSONResponse({"detail": "Send one image up to 10 MB with a content length."}, 413)
    return await call_next(request)


@app.get("/api/health")
def health():
    model = app.state.model
    return {"model": model.name, "demo": model.demo, "device": model.device, "classes": LABELS}


@app.post("/predict", include_in_schema=False)
@app.post("/api/predict")
def predict(file: UploadFile):
    data = file.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Choose a file up to 10 MB.")
    with inference_lock:
        try:
            image = decode(data)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        scores = dict(zip(LABELS, app.state.model.predict(image), strict=True))
    best = max(scores, key=scores.get)
    return {
        **health(),
        "prediction": best,
        "scores": scores,
        "confidence": None if app.state.model.demo else scores[best],
    }


dist = ROOT / "client" / "dist"
if dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")

