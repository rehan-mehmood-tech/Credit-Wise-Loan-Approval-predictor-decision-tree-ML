import json
from urllib.parse import urlsplit

import httpx

ROUTES = {
    "health": ("GET", "/health"),
    "model_info": ("GET", "/model-info"),
    "dataset_summary": ("GET", "/dataset-summary"),
    "analytics": ("GET", "/analytics"),
    "importance": ("GET", "/feature-importance"),
    "matrix": ("GET", "/confusion-matrix"),
    "tree": ("GET", "/decision-tree"),
    "predict": ("POST", "/predict"),
    "scenarios": ("POST", "/scenarios"),
    "compare": ("POST", "/compare"),
}


def valid_base_url(value: str) -> bool:
    try:
        url = urlsplit(value)
        local = url.hostname in {"127.0.0.1", "localhost", "::1"}
        return (
            (url.scheme == "https" or (url.scheme == "http" and local))
            and bool(url.hostname) and not url.username and not url.password
            and not url.query and not url.fragment
        )
    except ValueError:
        return False


def failure(request_id: str, code: str, message: str, fields: list | None = None) -> dict:
    return {"id": request_id, "ok": False, "error": {
        "code": code, "message": message, "fields": fields or [],
    }}


def forward(base_url: str, request_id: str, action: str, payload: object) -> dict:
    if not valid_base_url(base_url):
        return failure(request_id, "BACKEND_UNAVAILABLE", "Configure the CreditWise backend URL.")
    if action not in ROUTES or not isinstance(payload, dict):
        return failure(request_id, "INVALID_INPUT", "Unsupported CreditWise request.")

    try:
        if len(json.dumps(payload, ensure_ascii=False, allow_nan=False).encode("utf-8")) > 16_384:
            return failure(request_id, "INVALID_INPUT", "The request is too large.")
        method, path = ROUTES[action]
        args = {"json": payload} if method == "POST" else {"params": payload}
        with httpx.Client(timeout=httpx.Timeout(55, connect=12), trust_env=False) as client:
            with client.stream(method, base_url.rstrip("/") + path, **args) as response:
                status = response.status_code
                if status >= 500:
                    return failure(
                        request_id, "BACKEND_UNAVAILABLE", "The backend is unavailable or starting. Try again."
                    )
                content = bytearray()
                for chunk in response.iter_bytes():
                    if len(content) + len(chunk) > 512_000:
                        raise ValueError("Oversized backend response")
                    content.extend(chunk)
                data = json.loads(content)
    except httpx.TimeoutException:
        return failure(request_id, "TIMEOUT", "The request timed out. The backend may be waking up. Try again.")
    except httpx.RequestError:
        return failure(request_id, "BACKEND_UNAVAILABLE", "The CreditWise backend could not be reached. Try again.")
    except (TypeError, ValueError, RecursionError):
        return failure(request_id, "REQUEST_FAILED", "The request or backend response was invalid.")

    if status == 422 and isinstance(data, dict) and isinstance(data.get("fields"), list):
        fields = [
            {"field": item["field"], "message": item["message"]}
            for item in data["fields"]
            if isinstance(item, dict) and isinstance(item.get("field"), str)
            and isinstance(item.get("message"), str)
        ]
        return failure(request_id, "INVALID_INPUT", "Check the highlighted request fields.", fields)
    if not 200 <= status < 300:
        return failure(request_id, "REQUEST_FAILED", "The backend declined the request. Try again.")
    return {"id": request_id, "ok": True, "data": data}
