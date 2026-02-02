import re
import logging
import requests
import chromadb
import numpy as np
from chromadb.config import Settings
from mistralai import Mistral
from sentence_transformers import SentenceTransformer
from config import load_api_config, load_model_config, load_chroma_config, ConfigError

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
log = logging.getLogger(__name__)

# load configs
try:
    api_cfg = load_api_config()
    model_cfg = load_model_config()
    chroma_cfg = load_chroma_config()
except ConfigError as e:
    log.error(f"Config error: {e}")
    raise

# init models
embedder = SentenceTransformer(model_cfg.embedding_model)
chroma = chromadb.PersistentClient(path=chroma_cfg.persist_directory, settings=Settings())
collection = chroma.get_or_create_collection(name=chroma_cfg.collection_name)


def extract_claims(text):
    if not text or not text.strip():
        return []
    parts = re.split(r'(?<=[.!?])\s+', text.strip())
    return [p.strip() for p in parts if p.strip()]


def embed(texts):
    return embedder.encode(texts, show_progress_bar=False)


def query_google_factcheck(claim):
    url = "https://factchecktools.googleapis.com/v1alpha1/claims:search"
    params = {"query": claim, "key": api_cfg.google_api_key, "languageCode": "en", "pageSize": 5}
    
    try:
        resp = requests.get(url, params=params, timeout=10)
        resp.raise_for_status()
        results = []
        for fc in resp.json().get("claims", []):
            txt = fc.get("text", "")
            if not txt:
                for r in fc.get("claimReview", []):
                    if r.get("textualRating"):
                        txt = r["textualRating"]
                        break
            if txt:
                results.append(f"[FactCheck] {txt}")
        return results
    except requests.RequestException as e:
        log.warning(f"Google FactCheck error: {e}")
        return []


def query_wikidata(claim):
    query = f'''
    SELECT ?item ?itemLabel ?description WHERE {{
      ?item ?label "{claim}"@en.
      SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
    }} LIMIT 5
    '''
    url = "https://query.wikidata.org/sparql"
    
    try:
        resp = requests.get(url, params={"query": query}, headers={"Accept": "application/sparql-results+json"}, timeout=10)
        resp.raise_for_status()
        results = []
        for item in resp.json()["results"]["bindings"]:
            label = item.get("itemLabel", {}).get("value", "")
            desc = item.get("description", {}).get("value", "")
            if label:
                results.append(f"[Wikidata] {label}: {desc}" if desc else f"[Wikidata] {label}")
        return results
    except requests.RequestException as e:
        log.warning(f"Wikidata error: {e}")
        return []


def query_newsdata(claim):
    url = "https://newsdata.io/api/1/news"
    params = {"apikey": api_cfg.newsdata_api_key, "q": claim, "language": "en", "page": 1, "country": "us"}
    
    try:
        resp = requests.get(url, params=params, timeout=10)
        resp.raise_for_status()
        results = []
        for art in resp.json().get("results", []):
            title = art.get("title", "")
            desc = art.get("description", "")
            if title and desc:
                results.append(f"[News] {title} - {desc}")
        return results
    except requests.RequestException as e:
        log.warning(f"NewsData error: {e}")
        return []


def index_docs(docs):
    if not docs:
        return
    
    vecs = embed(docs)
    ids = [f"doc_{i}" for i in range(len(docs))]
    
    try:
        existing = set(collection.get(ids=ids)["ids"])
        new_stuff = [(ids[i], docs[i], vecs[i].tolist()) for i in range(len(docs)) if ids[i] not in existing]
        
        if new_stuff:
            new_ids, new_docs, new_vecs = zip(*new_stuff)
            collection.add(ids=list(new_ids), documents=list(new_docs), embeddings=list(new_vecs))
            log.info(f"Indexed {len(new_ids)} docs")
    except Exception as e:
        log.warning(f"Index error, doing full add: {e}")
        try:
            collection.delete(ids=ids)
        except:
            pass
        collection.add(ids=ids, documents=docs, embeddings=vecs.tolist())


def get_similar(query, k=5):
    vec = embed([query])[0]
    res = collection.query(query_embeddings=[vec.tolist()], n_results=k)
    docs = res.get("documents") or [[]]
    return docs[0] if docs else []


def ask_mistral(prompt):
    try:
        with Mistral(api_key=api_cfg.mistral_api_key) as client:
            resp = client.chat.complete(
                model=model_cfg.mistral_model,
                messages=[{"role": "user", "content": prompt}],
                stream=False,
                max_tokens=model_cfg.max_tokens,
                temperature=model_cfg.temperature,
            )
            if resp and resp.choices:
                content = resp.choices[0].message.content
                if isinstance(content, str):
                    return content.strip()
                return str(content)
        return "Could not generate response."
    except Exception as e:
        log.error(f"Mistral error: {e}")
        return f"Error: {e}"


def check_misinformation(text):
    if not text or not text.strip():
        return {"verdict_summary": "No text provided.", "identified_claims": []}
    
    log.info(f"Processing: {text[:100]}...")
    
    claims = extract_claims(text)
    if not claims:
        return {"verdict_summary": "Couldn't extract any claims.", "identified_claims": []}
    
    log.info(f"Found {len(claims)} claims")
    
    # gather evidence
    evidence = []
    for c in claims:
        evidence.extend(query_google_factcheck(c))
        evidence.extend(query_wikidata(c))
        evidence.extend(query_newsdata(c))
    
    log.info(f"Got {len(evidence)} pieces of evidence")
    
    # store in vector db
    index_docs(evidence)
    
    # retrieve relevant context
    context = []
    for c in claims:
        context.extend(get_similar(c, k=3))
    
    context_str = "\n\n".join(context) if context else "No evidence found."
    
    prompt = f"""You are a fact-checker. Analyze these claims using the evidence below.

Claims:
{text}

Evidence:
{context_str}

For each claim give:
1. Verdict: TRUE, FALSE, MISLEADING, PARTIALLY TRUE, or INSUFFICIENT DATA
2. Confidence: High/Medium/Low
3. Brief explanation
4. Sources used

Be clear and concise.
"""
    
    result = ask_mistral(prompt)
    return {"verdict_summary": result, "identified_claims": claims}


# alias for backwards compat
misinformation_check = check_misinformation


if __name__ == "__main__":
    test = "The COVID-19 vaccine contains microchips. The Eiffel Tower is the tallest building in the world."
    
    print("=" * 50)
    print("VerifAI Test")
    print("=" * 50)
    
    res = check_misinformation(test)
    
    print("\nClaims found:")
    for i, c in enumerate(res["identified_claims"], 1):
        print(f"  {i}. {c}")
    
    print("\nAnalysis:")
    print(res["verdict_summary"])
