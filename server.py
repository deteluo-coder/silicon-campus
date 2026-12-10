# -*- coding: utf-8 -*-
"""
硅基微城 · 珞珈沙盒 (SiliconCampus) 零依赖本地服务
功能：
1. 提供 static/ 目录下的前端静态资源服务（零构建、开箱即用）
2. 提供 OpenAI 兼容多模型 API 代理 (/api/llm/chat, /api/llm/test)，彻底解决浏览器 CORS 限制
3. 安全读取本地 .env 中的默认配置（切勿将真实 API Key 提交或泄露）
4. 支持保存仿真快照与导出 Markdown 推演报告到本地 exports/ 目录
"""

import json
import os
import socket
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
EXPORT_DIR = BASE_DIR / "exports"


def load_env_file(env_path: Path) -> dict:
    """轻量解析 .env 文件，不依赖第三方库。"""
    env_vars = {}
    if not env_path.exists():
        return env_vars
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip().strip('"').strip("'")
            if key:
                env_vars[key] = val
    except Exception:
        pass
    return env_vars


LOCAL_ENV = load_env_file(BASE_DIR / ".env")


def get_env_setting(key: str, default: str = "") -> str:
    return os.environ.get(key) or LOCAL_ENV.get(key) or default


def normalize_chat_url(base_url: str) -> str:
    """将各种常见 Base URL 规范化为标准 /chat/completions 端点。"""
    url = (base_url or "").strip().rstrip("/")
    if not url:
        return ""
    if url.endswith("/chat/completions"):
        return url
    if url.endswith("/v1"):
        return f"{url}/chat/completions"
    # 如果路径里已经带版本号（如 /api/v3 或 /compatible-mode/v1），直接拼接
    parsed = urlparse(url)
    path_lower = parsed.path.lower()
    if "/v1" in path_lower or "/v2" in path_lower or "/v3" in path_lower or "/v4" in path_lower:
        return f"{url}/chat/completions"
    return f"{url}/v1/chat/completions"


def forward_openai_chat(
    base_url: str,
    api_key: str,
    model: str,
    messages: list,
    temperature: float = 0.7,
    max_tokens: int = 800,
    timeout: int = 45,
) -> dict:
    """通过标准库 urllib 转发 OpenAI 兼容聊天补全请求。"""
    endpoint = normalize_chat_url(base_url)
    if not endpoint:
        raise ValueError("未配置有效的 API Base URL")
    if not api_key:
        raise ValueError("未配置有效的 API Key")
    if not model:
        raise ValueError("未配置有效的模型名称")

    payload = {
        "model": model,
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
        "stream": False,
    }
    body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "SiliconCampus/1.0",
        },
    )

    started = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw_text = resp.read().decode("utf-8", errors="replace")
            latency_ms = int((time.perf_counter() - started) * 1000)
            data = json.loads(raw_text)
            choice = (data.get("choices") or [{}])[0]
            message = choice.get("message") or {}
            content = message.get("content") or ""
            reasoning = message.get("reasoning_content") or ""
            usage = data.get("usage") or {}
            return {
                "ok": True,
                "content": content,
                "reasoning": reasoning,
                "model": data.get("model") or model,
                "latency_ms": latency_ms,
                "usage": {
                    "prompt_tokens": int(usage.get("prompt_tokens") or 0),
                    "completion_tokens": int(usage.get("completion_tokens") or 0),
                    "total_tokens": int(
                        usage.get("total_tokens")
                        or (int(usage.get("prompt_tokens") or 0) + int(usage.get("completion_tokens") or 0))
                    ),
                },
            }
    except urllib.error.HTTPError as exc:
        err_body = ""
        try:
            err_body = exc.read().decode("utf-8", errors="replace")[:500]
        except Exception:
            pass
        raise RuntimeError(f"上游模型服务返回 HTTP {exc.code}: {err_body or exc.reason}")
    except urllib.error.URLError as exc:
        raise RuntimeError(f"无法连接到模型服务 ({endpoint}): {exc.reason}")
    except socket.timeout:
        raise RuntimeError(f"模型请求超时（>{timeout}s），请稍后重试或切换响应更快的模型")


class SiliconCampusHandler(SimpleHTTPRequestHandler):
    """静态资源 + 本地 API 路由处理器。"""

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(STATIC_DIR), **kwargs)

    def log_message(self, format, *args):
        # 仅输出 API 请求和错误，保持控制台整洁
        if self.path.startswith("/api/"):
            sys.stdout.write(f"[API] {self.address_string()} - {format % args}\n")
            sys.stdout.flush()

    def _send_json(self, payload: dict, status: int = 200):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        if length > 2 * 1024 * 1024:
            raise ValueError("请求体过大")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            has_env_key = bool(get_env_setting("WHU_API_KEY"))
            self._send_json(
                {
                    "ok": True,
                    "service": "SiliconCampus",
                    "version": "1.0.0",
                    "has_env_key": has_env_key,
                    "default_base_url": get_env_setting("WHU_BASE_URL", ""),
                    "default_models": {
                        "rational": get_env_setting("MODEL_RATIONAL", "DeepSeek-R1"),
                        "social": get_env_setting("MODEL_SOCIAL", "Qwen2.5-72B-Instruct"),
                        "emotional": get_env_setting("MODEL_EMOTIONAL", "GLM-4-Plus"),
                        "analyst": get_env_setting("MODEL_ANALYST", "DeepSeek-V3"),
                    },
                }
            )
            return

        if parsed.path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json({"ok": False, "error": f"无效的 JSON 请求: {exc}"}, status=400)
            return

        if parsed.path == "/api/llm/chat":
            base_url = body.get("baseUrl") or get_env_setting("WHU_BASE_URL")
            api_key = body.get("apiKey") or get_env_setting("WHU_API_KEY")
            model = body.get("model") or get_env_setting("MODEL_ANALYST", "DeepSeek-V3")
            messages = body.get("messages") or []
            temperature = float(body.get("temperature", 0.7))
            max_tokens = int(body.get("maxTokens", 650))
            try:
                result = forward_openai_chat(
                    base_url=base_url,
                    api_key=api_key,
                    model=model,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
                self._send_json(result)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=502)
            return

        if parsed.path == "/api/llm/test":
            base_url = body.get("baseUrl") or get_env_setting("WHU_BASE_URL")
            api_key = body.get("apiKey") or get_env_setting("WHU_API_KEY")
            model = body.get("model") or get_env_setting("MODEL_ANALYST", "DeepSeek-V3")
            try:
                result = forward_openai_chat(
                    base_url=base_url,
                    api_key=api_key,
                    model=model,
                    messages=[
                        {"role": "system", "content": "你是一个简洁的连通性测试助手。"},
                        {"role": "user", "content": "请仅回复：珞珈沙盒连通成功"},
                    ],
                    temperature=0.1,
                    max_tokens=32,
                    timeout=25,
                )
                self._send_json(result)
            except Exception as exc:
                self._send_json({"ok": False, "error": str(exc)}, status=502)
            return

        if parsed.path == "/api/export/report":
            markdown = body.get("markdown") or ""
            title = body.get("title") or "推演报告"
            if not markdown:
                self._send_json({"ok": False, "error": "报告内容为空"}, status=400)
                return
            EXPORT_DIR.mkdir(parents=True, exist_ok=True)
            safe_title = "".join(ch for ch in title if ch.isalnum() or ch in ("-", "_", " "))[:24].strip() or "report"
            stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
            filename = f"SiliconCampus_{stamp}_{safe_title}.md"
            out_path = EXPORT_DIR / filename
            out_path.write_text(markdown, encoding="utf-8")
            self._send_json({"ok": True, "filename": filename, "path": str(out_path)})
            return

        self._send_json({"ok": False, "error": "未知接口路径"}, status=HTTPStatus.NOT_FOUND)


def main():
    port = int(os.environ.get("PORT") or LOCAL_ENV.get("PORT") or 8765)
    host = os.environ.get("HOST") or "127.0.0.1"
    server = ThreadingHTTPServer((host, port), SiliconCampusHandler)
    print("=" * 62)
    print("  硅基微城 · 珞珈沙盒 (SiliconCampus) 已启动")
    print(f"  访问地址: http://{host}:{port}")
    print("  模式支持: 武大大模型平台多模型实时 API + 离线高保真推演双引擎")
    print("  按 Ctrl+C 停止服务")
    print("=" * 62)
    sys.stdout.flush()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
