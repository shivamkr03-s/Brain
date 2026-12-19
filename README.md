# NeuroLens

Local educational brain MRI classifier built with React, TypeScript and FastAPI. Only use de-identified images. Do not use this project for diagnosis or medical decisions.

## Run on this Windows computer

1. Double-click **start.cmd** in the Brain folder. Leave the console open.
2. When Uvicorn reports that it is running, open [the app](http://127.0.0.1:8000).
3. Choose one of the four scans, then press **Analyze scan**. To test manual upload, use a download icon and select the PNG through **Browse files**. You can also drag a single JPEG or PNG from `client/public/samples`.
4. **History** keeps the latest eight results in this tab. Clear history or refresh to discard them. Stop the server with Ctrl+C.

The build is already in `client/dist`. The launcher prefers a project virtual environment. For the demo on this computer it can use the installed Python runtime with local packages in `.deps`. On a fresh machine it can build the client and install dependencies with npm and Python. Use the manual steps below if the runtime changes.

## What runs by default

The notebook trains DreamerVision. Its subsequent benchmark reuses the variable `model` for several networks, ending with a freshly initialized EfficientNet-B0. The following save cell exports that last variable. The supplied checkpoint contains EfficientNet feature blocks, a 4 × 1280 classifier and zero batch counters. It cannot reproduce the notebook's trained predictions.

The backend recognizes that specific file by SHA-256 and uses an explicitly labeled nearest-neighbor demo. A missing default file also selects the demo. Other incompatible weights fail at startup. The original notebook and checkpoint are unchanged.

The demo uses the notebook's labeled BRISC montage. Sixteen extracted examples in `server/training` are references. The classifier removes dark borders and compares pooled intensity patterns, gradient magnitudes and brightness histograms using cosine similarity. Each class gets its best nonnegative reference similarity. These numbers are independent and are not calibrated probabilities. Every valid nonblank input receives a label, even if it is unrelated to MRI.

The four PNGs are distinct from the reference images and were selected to demonstrate each outcome. These are screenshots of plotted data, unsuitable for estimating performance.

| File | Montage row label | Column |
| --- | --- | --- |
| scan-01.png | Glioma | 2 |
| scan-02.png | No tumor | 1 |
| scan-03.png | Meningioma | 5 |
| scan-04.png | Pituitary | 3 |

## Enable the trained network

In the original notebook, run this cell **after training and before benchmarking**. If the benchmark already ran, recover the trained object from a saved training checkpoint or rerun training. Creating a new DreamerVision instance alone gives random weights.

```python
assert isinstance(model, DreamerVision), "Run immediately after training"
torch.save(model.state_dict(), "dreamervision_trained.pth")
```

Place that export in the Brain folder. In PowerShell, with a PyTorch-compatible Python installation (e.g. Python 3.12), run the following from the project root. If using a different computer, build the client first.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements.txt "torch>=2.6"
$env:BRAIN_WEIGHTS = "$PWD\dreamervision_trained.pth"
.\start.cmd
```

Set the environment variable again when starting from a new terminal. Confirm that the app shows **DreamerVision**. The adapter strictly loads the original architecture, uses CUDA when available and otherwise runs on CPU. It resizes RGB images to 224 × 224 using bilinear interpolation and applies the notebook's validation normalization. Output order is glioma, meningioma, no_tumor, pituitary. The trained path requires the corrected weights and has not been validated with them.

## Development and checks

Use Python 3.12 and Node.js 22.12+ or a current compatible version. The demo does not require PyTorch.

```powershell
npm.cmd --prefix client ci
npm.cmd --prefix client run lint
npm.cmd --prefix client run build
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r server/requirements.txt
.\.venv\Scripts\python.exe -m unittest server.test_api -v
.\.venv\Scripts\python.exe -m uvicorn server.main:app --reload
```

For frontend development, run `npm.cmd --prefix client run dev` in a second terminal. Vite proxies /api requests to FastAPI on port 8000. Rebuild the client and restart FastAPI after editing for single-server use.

[API docs](http://127.0.0.1:8000/docs) are available when running. GET /api/health reports the model, device, demo flag and classes. POST /api/predict accepts a multipart field named file. The notebook's /predict path also works. Use JPEG or PNG up to 10 MiB, 32 pixels minimum per side and 16 megapixels maximum. The API does not maintain an upload archive. Keep the app on localhost.

```powershell
curl.exe -F "file=@client/public/samples/scan-01.png" http://127.0.0.1:8000/api/predict
```

