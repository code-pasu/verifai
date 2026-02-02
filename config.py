import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()

class ConfigError(Exception):
    pass

@dataclass
class APIConfig:
    mistral_api_key: str
    google_api_key: str
    newsdata_api_key: str

@dataclass
class FlaskConfig:
    host: str
    port: int
    debug: bool

@dataclass  
class ModelConfig:
    mistral_model: str = "mistral-large-latest"
    embedding_model: str = "all-MiniLM-L6-v2"
    max_tokens: int = 512
    temperature: float = 0.3

@dataclass
class ChromaConfig:
    persist_directory: str = "./chroma_db_store"
    collection_name: str = "verifai_facts"

def get_env(key, required=True, default=None):
    val = os.getenv(key, default)
    if required and (not val or val.startswith("your_")):
        raise ConfigError(f"Missing env var: {key}")
    return val or ""

def load_api_config():
    return APIConfig(
        mistral_api_key=get_env("MISTRAL_API_KEY"),
        google_api_key=get_env("GOOGLE_API_KEY"),
        newsdata_api_key=get_env("NEWSDATA_API_KEY"),
    )

def load_flask_config():
    return FlaskConfig(
        host=get_env("FLASK_HOST", False, "127.0.0.1"),
        port=int(get_env("FLASK_PORT", False, "5000")),
        debug=get_env("FLASK_DEBUG", False, "False").lower() == "true",
    )

def load_model_config():
    return ModelConfig()

def load_chroma_config():
    return ChromaConfig()
