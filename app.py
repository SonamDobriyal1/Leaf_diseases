import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request
import requests


load_dotenv()

API_URL = os.getenv(
    "LEAF_API_URL", "https://leaf-disease-api-v3fr.onrender.com/predict"
)

app = Flask(__name__)


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/predict", methods=["POST"])
def predict():
    image = request.files.get("image") or request.files.get("file")
    if not image:
        return jsonify({"error": "Missing image file."}), 400
    if image.filename == "":
        return jsonify({"error": "No file selected."}), 400

    files = {"file": (image.filename, image.stream, image.mimetype)}
    try:
        response = requests.post(API_URL, files=files, timeout=30)
    except requests.RequestException:
        return jsonify({"error": "Prediction service unavailable."}), 502

    if response.status_code != 200:
        return (
            jsonify(
                {
                    "error": "Prediction failed.",
                    "details": response.text.strip()[:500],
                    "status_code": response.status_code,
                }
            ),
            502,
        )

    try:
        return jsonify(response.json())
    except ValueError:
        return jsonify({"class": response.text.strip()})


if __name__ == "__main__":
    app.run(debug=True)
