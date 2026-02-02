# VerifAI

AI-powered fact checker. Select text on any webpage and get instant verification using multiple sources.

## Demo


| Extension Popup | Verification Result |
|-----------------|---------------------|
| ![Popup](screenshots/popup.png) | ![Result](screenshots/result.png) |

### More pics
![lightmode](screenshots/lightmode.png)
![darkmode](screenshots/darkmode.png)
![settings](screenshots/settings.png)
![info](screenshots/info.png)


## How It Works

```
Chrome Extension → Flask API → VerifAI Core
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
              External APIs    ChromaDB       Mistral AI
              (Fact Check,    (stores &      (analyzes
               Wiki, News)    retrieves)      claims)
```

1. You select text in your browser
2. Extension sends it to the Flask backend
3. Backend extracts individual claims from the text
4. Queries Google Fact Check, Wikidata, and NewsData for evidence
5. Stores evidence in ChromaDB vector database for retrieval
6. Mistral AI analyzes claims against the evidence
7. Returns verdict (TRUE/FALSE/MISLEADING) with explanation

## Setup

### Requirements
- Python 3.9+
- Chrome browser
- API keys (see below)

### Install

```bash
git clone https://github.com/yourusername/verifai.git
cd verifai

# create venv
python -m venv venv

# activate (Windows)
.\venv\Scripts\Activate.ps1

# activate (Linux/Mac)
source venv/bin/activate

# install deps
pip install -r requirements.txt
```

### API Keys

You need 3 API keys. Copy the example file and add your keys:

```bash
cp .env.example .env
```

Then edit `.env`:

```env
MISTRAL_API_KEY=your_key_here
GOOGLE_API_KEY=your_key_here
NEWSDATA_API_KEY=your_key_here
```

**Where to get them:**

| API | URL | Notes |
|-----|-----|-------|
| Mistral AI | https://console.mistral.ai | Create account → API Keys → Generate |
| Google Fact Check | https://console.cloud.google.com | Create project → Enable "Fact Check Tools API" → Credentials → API Key |
| NewsData.io | https://newsdata.io | Sign up → Dashboard → Copy key |

### Run Server

```bash
python app.py
```

Runs on `http://localhost:5000`

### Install Extension

1. Go to `chrome://extensions/`
2. Enable "Developer mode" (top right toggle)
3. Click "Load unpacked"
4. Select the `verifai-chrome-extension` folder
5. Done - icon appears in toolbar

## Usage

1. Select text on any webpage
2. Click VerifAI icon
3. Click "Verify Claim"
4. Read the analysis

## Files

```
verifai/
├── app.py              # Flask server
├── verifai.py          # Core logic
├── config.py           # Config handling
├── requirements.txt    # Dependencies
├── .env                # Your API keys (gitignored)
├── .env.example        # Template
├── chroma_db_store/    # Vector DB (auto-created)
└── verifai-chrome-extension/
    ├── manifest.json
    ├── popup.html
    ├── popup.js
    ├── styles.css
    ├── content_script.js
    └── background.js
```

## Config

### .env Options

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `MISTRAL_API_KEY` | Yes | - | For AI analysis |
| `GOOGLE_API_KEY` | Yes | - | For fact check lookup |
| `NEWSDATA_API_KEY` | Yes | - | For news search |
| `FLASK_HOST` | No | 127.0.0.1 | Server host |
| `FLASK_PORT` | No | 5000 | Server port |
| `FLASK_DEBUG` | No | False | Debug mode |

### Model Settings

In `config.py`:

```python
@dataclass
class ModelConfig:
    mistral_model: str = "mistral-large-latest"   # or mistral-medium-latest
    embedding_model: str = "all-MiniLM-L6-v2"     # sentence transformer
    max_tokens: int = 512
    temperature: float = 0.3
```

### Extension Settings

Click gear icon in popup:
- **API Endpoint**: default `http://localhost:5000`
- **Auto-detect**: auto-grab selected text on popup open

## API

### GET /health
Check if server is up.
```json
{"status": "ok"}
```

### POST /verify
Verify text.

Request:
```json
{"text": "The Earth is flat."}
```

Response:
```json
{
  "success": true,
  "result": "Verdict: FALSE\nConfidence: High\n...",
  "claims": ["The Earth is flat."]
}
```

## Troubleshooting

**"No module named flask_cors"**  
Activate venv first: `.\venv\Scripts\Activate.ps1`

**"Missing env var: MISTRAL_API_KEY"**  
Check `.env` exists and keys don't start with `your_`

**Extension can't connect**  
- Server running? (`python app.py`)
- Check endpoint in extension settings

**ChromaDB errors**  
Delete `chroma_db_store/` folder, restart server

## Adding New Sources

In `verifai.py`:

```python
def query_myapi(claim):
    # query your API
    return ["[MySource] result text"]
```

Then in `check_misinformation()`:
```python
evidence.extend(query_myapi(c))
```

## Stack

- Python + Flask
- Mistral AI
- Sentence Transformers
- ChromaDB
- Google Fact Check API
- Wikidata SPARQL
- NewsData.io
- Chrome Manifest V3

## License

MIT
