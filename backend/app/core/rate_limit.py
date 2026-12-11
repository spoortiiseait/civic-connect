import time
from collections import defaultdict, deque
from threading import Lock
from typing import Callable

from fastapi import HTTPException, Request, status

_buckets: dict = defaultdict(deque)
_lock = Lock()


def rate_limit(max_requests: int = 30, window_seconds: int = 60, scope: str = "default") -> Callable:
    """Lightweight in-memory sliding-window rate limiter per client IP and scope."""

    def dependency(request: Request) -> None:
        client_ip = request.client.host if request.client else "unknown"
        key = f"{scope}:{client_ip}"
        now = time.monotonic()
        cutoff = now - window_seconds

        with _lock:
            q = _buckets[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail=f"Too many requests for {scope}. Please retry in {window_seconds} seconds.",
                )
            q.append(now)

    return dependency


def clear_rate_limits() -> None:
    with _lock:
        _buckets.clear()
