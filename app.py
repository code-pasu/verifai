import logging
from flask import Flask, request, jsonify
from flask_cors import CORS
import verifai
from config import load_flask_config, ConfigError

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
log = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

try:
    flask_cfg = load_flask_config()
except ConfigError as e:
    log.error(f"Config error: {e}")
    raise


@app.route("/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/verify", methods=["POST"])
def verify():
    try:
        data = request.get_json()
        if not data:
            return jsonify({"error": "No data"}), 400
        
        text = data.get("text", "").strip()
        if not text:
            return jsonify({"error": "No text provided"}), 400
        
        if len(text) > 10000:
            return jsonify({"error": "Text too long (max 10000 chars)"}), 400
        
        log.info(f"Verifying: {text[:100]}...")
        
        result = verifai.check_misinformation(text)
        
        return jsonify({
            "success": True,
            "result": result["verdict_summary"],
            "claims": result["identified_claims"]
        })
    
    except Exception as e:
        log.error(f"Error: {e}")
        return jsonify({"success": False, "error": str(e)}), 500


@app.errorhandler(404)
def not_found(e):
    return jsonify({"error": "Not found"}), 404


if __name__ == "__main__":
    log.info(f"Starting server on {flask_cfg.host}:{flask_cfg.port}")
    app.run(host=flask_cfg.host, port=flask_cfg.port, debug=flask_cfg.debug)
