# CARE-SENSE AI — Deployment Guide (Modal ML + Render API/Web + Vercel)

---

## Option 1: Hybrid Production Architecture (Modal for ML + Render for API & Web)

Render's free tier provides **512 MB RAM**, and commit `df9a148` moved PyTorch into an optional `[pytorch]` extra, so running `services/ml` on Render fails (either PyTorch is not installed or loading EfficientNet-B3 + 2D U-Net + weights exceeds 512 MB RAM). Running `services/ml` independently on **Modal** (`services/ml/modal_app.py`) keeps Render's existing API and Web services unchanged while giving ML **2 GB RAM, 1 CPU, scale-to-zero, and Proxy Authentication** within Modal's $30/month Starter free credits.

### Step 1 — Install Modal CLI & Authenticate
```bash
cd services/ml
python -m pip install -e ".[modal]"
modal setup
```

### Step 2 — Sync Trained Weights to Modal Volume (`caresense-ml-artifacts`)
Option A — From the `manifest.json` Google Drive folder directly inside Modal (verifies exact SHA-256 checksums):
```bash
modal run services/ml/modal_app.py --from-drive
```
Option B — If you already downloaded `tumor_classifier.pt` and `tumor_segmentation_unet.pt` into `services/ml/artifacts/`:
```bash
modal run services/ml/modal_app.py
```

### Step 3 — Deploy the ML Service to Modal
```bash
modal deploy services/ml/modal_app.py
```
Modal outputs the authenticated HTTPS endpoint URL for `BrainTumorInferenceService.web_app`, for example:
`https://<your-workspace>--care-sense-ml-braintumorinferenceservice-web-app.modal.run`

### Step 4 — Create a Modal Proxy Token (Authentication)
Because `@modal.asgi_app(requires_proxy_auth=True)` is enabled, unauthenticated requests are rejected with `401` at Modal's edge before any container starts:
```bash
modal workspace proxy-tokens create
```
Save the generated **Token ID** (`wk-...`) and **Token Secret** (`ws-...`).

### Step 5 — Configure Render (`care-sense-api`) Environment Variables
In the Render Dashboard for **`care-sense-api`**, set:

| Variable | Required | Value / Purpose |
| --- | --- | --- |
| `ML_SERVICE_URL` | **Yes** | Modal endpoint URL (`https://<workspace>--care-sense-ml-braintumorinferenceservice-web-app.modal.run`) |
| `ML_MODAL_KEY` | **Yes** | Modal Proxy Token ID (`wk-...`) sent as `Modal-Key` header |
| `ML_MODAL_SECRET` | **Yes** | Modal Proxy Token Secret (`ws-...`) sent as `Modal-Secret` header |
| `ML_REQUEST_TIMEOUT_SECONDS` | Optional (`90`) | Read timeout allowing Modal cold start + CPU inference |
| `ML_HEALTH_TIMEOUT_SECONDS` | Optional (`15`) | Readiness probe timeout on `/ready` |
| `ML_COLD_START_RETRIES` | Optional (`2`) | Retries on transient `502`/`503`/`504` or cold-start timeout |
| `GEMINI_API_KEY` | Optional | Enables Gemini multimodal clinical commentary alongside PyTorch outputs |
| `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` |
| `DATABASE_URL` | Prod recommended | Managed PostgreSQL URL (falls back to ephemeral SQLite if unset) |
| `ENVIRONMENT` | **Yes** | `production` |
| `SESSION_SECRET_PEPPER` | **Yes** | ≥32-char secret (`generateValue: true` in `render.yaml`) |
| `COOKIE_SECURE` | **Yes** | `true` |
| `AUTO_SEED_DEMO` | Optional | `true` to seed demo records and active `ModelVersion` metadata |

And on **`care-sense-web`**:
| Variable | Required | Value / Purpose |
| --- | --- | --- |
| `API_URL` | **Yes** | Your Render API URL (`https://<your-api-service>.onrender.com`) |

### Step 6 — Verify Endpoints
1. Unauthenticated request must be blocked (`401`):
   ```bash
   curl -i https://<your-modal-url>/ready
   ```
2. Authenticated readiness check (`200` when weights are loaded):
   ```bash
   curl -i -H "Modal-Key: $ML_MODAL_KEY" -H "Modal-Secret: $ML_MODAL_SECRET" https://<your-modal-url>/ready
   ```
3. API runtime health check through Render API:
   ```bash
   curl -H "X-CareSense-Role: doctor" https://<your-api-service>.onrender.com/api/v1/models/runtime-health
   ```

---

## Option 2: Render-Only Blueprint (`render.yaml`)

1. In Render Dashboard, click **New → Blueprint** and select `Care-Sense-AI` (`main`).
2. Render creates **`care-sense-api`** (`services/api`) and **`care-sense-web`** (`apps/web`).
3. Supply `ML_SERVICE_URL`, `ML_MODAL_KEY`, and `ML_MODAL_SECRET` from your Modal deployment in Render's Environment settings for `care-sense-api`.

---

## Option 3: Vercel Services (`vercel.json`)

CARE-SENSE AI also includes [vercel.json](../vercel.json) for Vercel Services (`web`, `api`, `ml`, `worker`).
- `services/ml` omits PyTorch on Vercel to stay within Vercel's 500 MB Python Lambda limit; point `ML_SERVICE_URL`, `ML_MODAL_KEY`, and `ML_MODAL_SECRET` on the Vercel `api` service to your Modal endpoint for full live inference.
- Set `ENVIRONMENT=production`, `SESSION_SECRET_PEPPER` (≥32 chars), `DATABASE_URL` (PostgreSQL), and `COOKIE_SECURE=true` in Vercel Environment Variables.
