"""轻量进程内限流工具（单实例部署场景）。

注意：多 worker / 多机部署时需改用 Redis 等共享存储，当前项目为单实例 Flask，
进程内实现即可满足验证码防刷与管理员登录防爆破需求。
"""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque


class RateLimiter:
    """滑动窗口限流器。键过期后自动清理，避免内存无限增长。"""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._last_cleanup = time.monotonic()

    def _cleanup(self, now: float) -> None:
        # 每 10 分钟做一次全量过期清理；单条键在命中时也会惰性清理。
        for key in list(self._hits.keys()):
            dq = self._hits[key]
            while dq and now - dq[0] > 86400:
                dq.popleft()
            if not dq:
                del self._hits[key]
        self._last_cleanup = now

    def hit(self, key: str, max_requests: int, window_seconds: float) -> tuple[bool, float]:
        """记录一次访问。

        返回 (allowed, retry_after_seconds)：allowed=False 时 retry_after 为需等待的秒数。
        """
        now = time.monotonic()
        with self._lock:
            if now - self._last_cleanup > 600:
                self._cleanup(now)
            dq = self._hits[key]
            while dq and now - dq[0] > window_seconds:
                dq.popleft()
            if len(dq) >= max_requests:
                retry_after = max(0.0, window_seconds - (now - dq[0]))
                return False, retry_after
            dq.append(now)
            return True, 0.0

    def count(self, key: str, window_seconds: float) -> int:
        """查询当前窗口内的计数（不记录新访问）。"""
        now = time.monotonic()
        with self._lock:
            dq = self._hits.get(key)
            if not dq:
                return 0
            while dq and now - dq[0] > window_seconds:
                dq.popleft()
            return len(dq)

    def reset(self, key: str) -> None:
        """清除指定键的计数（例如登录成功后清除失败计数）。"""
        with self._lock:
            self._hits.pop(key, None)


# 进程级单例
_default_limiter = RateLimiter()


def check_rate_limit(key: str, max_requests: int, window_seconds: float) -> tuple[bool, float]:
    return _default_limiter.hit(key, max_requests, window_seconds)


def peek_count(key: str, window_seconds: float) -> int:
    """查询计数但不记录访问（用于失败锁定类场景：仅在失败发生时 hit）。"""
    return _default_limiter.count(key, window_seconds)


def reset_limit(key: str) -> None:
    _default_limiter.reset(key)


def client_ip() -> str:
    """取客户端 IP（优先 X-Forwarded-For 首跳，兼容反向代理部署）。"""
    from flask import request

    forwarded = (request.headers.get("X-Forwarded-For") or "").split(",")[0].strip()
    return forwarded or (request.remote_addr or "unknown")


def rate_limit_response(retry_after: float):
    return (
        {"error": "rate_limited", "message": "请求过于频繁，请稍后再试"},
        429,
        {"Retry-After": str(int(retry_after) + 1)},
    )
