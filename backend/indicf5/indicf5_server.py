"""Compatibility endpoints until a speech model is available."""
import os

from flask import Flask, jsonify

app = Flask(__name__)


@app.get('/health')
def health_check():
    return jsonify(status='unavailable', ready=False, supportedLanguages=[]), 503


@app.post('/synthesize')
def synthesize_speech():
    return jsonify(code='TTS_UNAVAILABLE', error='Use device speech synthesis.'), 503


if __name__ == '__main__':
    app.run(host='127.0.0.1', port=int(os.getenv('INDICF5_PORT', '5002')), debug=False)
