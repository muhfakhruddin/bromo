"""Check backpressure without saturating the public Space."""
import asyncio
import os
import sys
import threading
from pathlib import Path

from fastapi import HTTPException

if os.getenv("SPACE_ID"):
    raise RuntimeError("Run on a local CPU only.")

os.environ["GRADIO_ANALYTICS_ENABLED"] = "False"
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "space" / "regression"))
from app import admission, calculate, compute


async def check():
    release = threading.Event()
    jobs = [asyncio.create_task(calculate(release.wait, 10)) for _ in range(24)]
    try:
        await asyncio.sleep(0.15)
        assert admission.borrowed_tokens == 24
        assert compute.borrowed_tokens == 2
        try:
            await calculate(lambda: 1)
        except HTTPException as error:
            assert error.status_code == 429 and error.headers["Retry-After"] == "5"
        else:
            raise AssertionError("Job 25 should have been rejected")
    finally:
        release.set()
        assert all(await asyncio.gather(*jobs))
    assert await calculate(lambda: 1) == 1
    assert admission.borrowed_tokens == compute.borrowed_tokens == 0
    print("PASS 2 active, 22 waiting, 429 overflow, recovered")


if __name__ == "__main__":
    asyncio.run(check())
