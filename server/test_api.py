"""Run with python -m unittest server.test_api after building the React app."""
import http.client
from io import BytesIO

from PIL import Image
import json
import socket
import threading
import unittest

import uvicorn

from .classifier import MAX_BYTES
from .main import app


class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        sock = socket.socket()
        sock.bind(("127.0.0.1", 0))
        cls.port = sock.getsockname()[1]
        cls.server = uvicorn.Server(uvicorn.Config(app, log_level="warning"))
        cls.thread = threading.Thread(target=cls.server.run, kwargs={"sockets": [sock]}, daemon=True)
        cls.thread.start()
        for _ in range(200):
            if cls.server.started:
                return
            cls.thread.join(.05)
        raise RuntimeError("FastAPI did not start")

    @classmethod
    def tearDownClass(cls):
        cls.server.should_exit = True
        cls.thread.join(5)

    def request(self, path, data=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        try:
            if data is None:
                conn.request("GET", path)
            else:
                body = (b'--test-boundary\r\nContent-Disposition: form-data; name="file"; '
                        b'filename="same-name.png"\r\nContent-Type: image/png\r\n\r\n'
                        + data + b'\r\n--test-boundary--\r\n')
                conn.request("POST", path, body, {"Content-Type": "multipart/form-data; boundary=test-boundary"})
            response = conn.getresponse()
            return response.status, response.read()
        finally:
            conn.close()

    def test_frontend(self):
        status, page = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn(b"NeuroLens", page)

    def test_samples(self):
        status, body = self.request("/api/health")
        self.assertEqual(status, 200)
        health = json.loads(body)
        for n, expected in enumerate(["glioma", "no_tumor", "meningioma", "pituitary"], 1):
            status, png = self.request(f"/samples/scan-0{n}.png")
            self.assertEqual(status, 200)
            status, body = self.request("/api/predict", png)
            self.assertEqual(status, 200, body)
            result = json.loads(body)
            self.assertEqual(set(result["scores"]), set(health["classes"]))
            self.assertEqual(result["prediction"], max(result["scores"], key=result["scores"].get))
            if health["demo"]:
                self.assertEqual(result["prediction"], expected)
                self.assertIsNone(result["confidence"])
            print(n, result["model"], result["prediction"])

    def test_jpeg(self):
        _, png = self.request("/samples/scan-01.png")
        jpeg = BytesIO()
        with Image.open(BytesIO(png)) as image:
            image.convert("RGB").save(jpeg, format="JPEG")
        status, body = self.request("/predict", jpeg.getvalue())
        self.assertEqual(status, 200, body)
        self.assertIn("prediction", json.loads(body))

    def test_bad_upload(self):
        for data in [b"", b"wrong", b"\x89PNG\r\n\x1a\n"]:
            self.assertEqual(self.request("/api/predict", data)[0], 422)

    def test_large_upload(self):
        self.assertEqual(self.request("/api/predict", b"x" * (MAX_BYTES + 1))[0], 413)

