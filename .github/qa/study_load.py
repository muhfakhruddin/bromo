"""Exercise the loopback preview only. Run after the local API on port 17865."""
import json
import math
import statistics
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from pathlib import Path

USERS = 20
SAMPLE = (Path(__file__).resolve().parents[2] / "assets/data/climate-sample.csv").read_text().splitlines()


def example(user):
    rows = ["study_week,cases,humidity_pct,rainfall_mm"]
    for i in range(256):
        n = (i + user) % 7
        rows.append(f"{i + user * 300 + 1},{n if n < 4 else 0},{72 + (i + user) % 18},{(i * 13 + user) % 110}")
    return "\n".join(rows)


def request(port, path, payload, expected=200):
    conn = HTTPConnection("127.0.0.1", port, timeout=60)
    try:
        conn.request("POST", path, payload, {"Content-Type": "text/csv"})
        response = conn.getresponse()
        data = json.loads(response.read())
        if response.status != expected:
            raise RuntimeError(f"{path}: {response.status} {data.get('detail')}")
        return data
    finally:
        conn.close()


def case(method, i):
    if method == "climate":
        lines = [SAMPLE[0]]
        for row in SAMPLE[1:]:
            values, count = row.rsplit(",", 1)
            lines.append(values + "," + str(int(count) + i))
        return 17865, "/api/v2/climate?lags=15,12,14,16&horizon=8", "\n".join(lines)
    return 17865, f"/api/v1/intermittent?method={method}", example(i)


def gradio_request(_port, _path, payload):
    path = "/gradio_api/call/climate"
    conn = HTTPConnection("127.0.0.1", 17865, timeout=90)
    body = json.dumps({"data": [payload, ["temperature", "rainfall", "humidity", "sunshine"], 1]})
    try:
        conn.request("POST", path, body, {"Content-Type": "application/json"})
        event_id = json.loads(conn.getresponse().read())["event_id"]
        conn.request("GET", path + "/" + event_id)
        stream = conn.getresponse()
        assert stream.status == 200
        for line in stream:
            if line.startswith(b"event: complete"):
                data = json.loads(stream.readline().decode().removeprefix("data: "))
                assert len(data[2]["data"]) == len(SAMPLE) - 2
                return data
        raise RuntimeError("Gradio did not complete")
    finally:
        conn.close()


def burst(method):
    jobs = [case("climate" if method == "gradio" else method, i) for i in range(USERS)]
    send = gradio_request if method == "gradio" else request
    reference = [send(*job) for job in jobs]
    assert len({json.dumps(r, sort_keys=True) for r in reference}) == USERS
    barrier = threading.Barrier(USERS, timeout=30)

    def client(i):
        barrier.wait()
        start = time.perf_counter()
        result = send(*jobs[i])
        elapsed = 1000 * (time.perf_counter() - start)
        assert result == reference[i], f"{method} user {i}: mismatched result"
        if method in ("BIIM", "RLSIM"):
            assert result["target"] == i * 300 + 257 and result["method"] == method
        return elapsed

    with ThreadPoolExecutor(max_workers=USERS) as pool:
        times = sorted(pool.map(client, range(USERS)))
    return dict(users=USERS, matched=len(times), p50_ms=round(statistics.median(times), 1),
                p95_ms=round(times[math.ceil(.95 * USERS) - 1], 1), max_ms=round(times[-1], 1))


if __name__ == "__main__":
    port, path, text = case("BIIM", 0)
    request(port, path, text.replace("cases", "other"), 422)
    request(port, path, text.replace("\n2,", "\n1,"), 422)
    request(port, path, text.replace(",72,", ",101,"), 422)
    request(port, path, "x" * 12001, 413)
    request(port, path.replace("BIIM", "invalid"), text, 422)
    print(json.dumps({method: burst(method) for method in ("BIIM", "RLSIM", "climate", "gradio")}, indent=2))
