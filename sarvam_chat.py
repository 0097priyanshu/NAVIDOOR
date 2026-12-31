import os
from pathlib import Path

from sarvamai import SarvamAI

key = os.getenv("SARVAM_API_KEY")
env = Path(__file__).resolve().parent / "backend" / ".env"
if not key and env.is_file():
    for line in env.read_text(encoding="utf-8-sig").splitlines():
        name, _, value = line.partition("=")
        if name.strip() == "SARVAM_API_KEY":
            key = value.partition("#")[0].strip().strip("\"'")
if not key:
    raise SystemExit("Set SARVAM_API_KEY in backend/.env first.")

client = SarvamAI(api_subscription_key=key.rstrip(",;."))
try:
    reply = client.chat.completions(
        model="sarvam-105b-conversations",
        messages=[{"role": "user", "content": "Say hello to NaviDoor in one sentence."}],
    )
except Exception as error:
    raise SystemExit(f"Sarvam chat failed ({getattr(error, 'status_code', type(error).__name__)}). Check backend/.env and account access.")
print(reply.choices[0].message.content)
