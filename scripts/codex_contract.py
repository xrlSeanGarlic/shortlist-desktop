"""Real CLI + local Responses API fixture. No production credentials or model requests."""
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'desktop'))
import engine
import configure
import discovery

reply = {"ratings": [{"index": 0, "profile": 0, "score": 72, "reason": "Shows Python",
                      "quote": "Python", "gap": "SQL", "authorization": "Unknown"}]}
received = []


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        received.append(data)
        message = {"type": "message", "role": "assistant", "id": "msg_1",
                   "status": "completed", "content": [{"type": "output_text", "text": json.dumps(reply),
                                                       "annotations": []}]}
        response = {"id": "resp_1", "object": "response", "model": "gpt-5.4", "status": "completed",
                    "output": [message], "created_at": 1770000000}
        events = [
            {"type": "response.created", "response": {**response, "output": [], "status": "in_progress"}},
            {"type": "response.output_item.added", "output_index": 0, "item": {**message, "content": []}},
            {"type": "response.output_text.delta", "output_index": 0, "content_index": 0, "delta": json.dumps(reply)},
            {"type": "response.output_item.done", "output_index": 0, "item": message},
            {"type": "response.completed", "response": response},
        ]
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        for event in events:
            self.wfile.write(("data: " + json.dumps(event) + "\n\n").encode())


run = subprocess.run
with tempfile.TemporaryDirectory() as home, ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
    os.environ["CODEX_HOME"] = home
    for key in ("CODEX_API_KEY", "OPENAI_API_KEY"):
        os.environ.pop(key, None)
    os.environ['LOCALAPPDATA'] = home
    configure.install()
    assert Path(engine.codex_path()) == configure.folder() / configure.BINARY
    print("Private install verified from pinned npm package", flush=True)
    state = engine.connection()
    print("Codex CLI with empty home:", state, flush=True)
    assert state["state"] == "login"
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def fixture(args, **kwargs):
        overrides = ["-c", "model_provider=fixture", "-c", "model_providers.fixture.name=fixture",
                     "-c", "model_providers.fixture.wire_api=responses", "-c",
                     f"model_providers.fixture.base_url=http://127.0.0.1:{server.server_port}/v1",
                     "-m", "gpt-5.4"]
        kwargs.update(timeout=50, stderr=None)
        return run([*args[:-1], *overrides, "-"], **kwargs)

    with patch.object(engine.subprocess, 'run', fixture):
        result = engine.review("SYNTHETIC_INPUT_420 Python", True)
        assert json.loads(result) == reply
        assert any("SYNTHETIC_INPUT_420" in json.dumps(d) and "ratings" in json.dumps(d.get("text")) for d in received)
        reply = {"leads": [{"title": "Analyst", "company": "Sample",
                            "url": "https://www.linkedin.com/jobs/view/1234567"}]}
        assert discovery.scout("Analyst", "CA", "LinkedIn")[0]["company"] == "Sample"
        print("Web tools:", [t.get('type') for t in received[-1].get('tools', [])])
        assert any(t.get('type', '').startswith('web_search') for t in received[-1]['tools'])
        assert not any(t.get('type', '').startswith('web_search') for t in received[0]['tools'])
    server.shutdown()
print("Real Codex CLI: login status, read-only exec, schema, stdin and result passed with local fixture.")
