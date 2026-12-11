import os
import re
from collections import deque
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

from bridge import forward

TITLE = "CreditWise | Loan Approval Intelligence"
DIST = Path(__file__).resolve().parent / "dist"
REQUEST_ID = re.compile(r"[a-f0-9]{32}")


def backend_url() -> str:
    configured = os.environ.get("API_BASE_URL", "")
    if not configured:
        try:
            configured = st.secrets.get("API_BASE_URL", "")
        except FileNotFoundError:
            pass
    if not configured and os.environ.get("CREDITWISE_LOCAL_DEV") == "1":
        return "http://127.0.0.1:8000"
    return configured.strip() if isinstance(configured, str) else ""


st.set_page_config(page_title=TITLE, page_icon=str(DIST / "favicon.svg"), layout="wide")
if not (DIST / "index.html").is_file():
    st.error("The CreditWise frontend bundle is missing. Build the React component before running Streamlit.")
    st.stop()

# The iframe fills the viewport. The React document owns page scrolling.
st.html("""
<style>
  :root, [data-testid="stAppViewContainer"] { background: #f5f7f8; }
  [data-testid="stHeader"], [data-testid="stToolbar"],
  [data-testid="stDecoration"], #MainMenu { display: none !important; }
  [data-testid="stMain"] { overflow: hidden; }
  [data-testid="stMainBlockContainer"] {
    max-width: none;
    padding: 0;
  }
  [data-testid="stMainBlockContainer"] [data-testid="stVerticalBlock"] { gap: 0; }
  iframe[title$=".creditwise"] {
    display: block;
    width: 100%;
    height: 100vh !important;
    height: 100dvh !important;
    border: 0;
  }
</style>
""")

component = components.declare_component("creditwise", path=str(DIST))
state = st.session_state
if "creditwise_seen" not in state:
    state.creditwise_seen = deque(maxlen=128)
    state.creditwise_response = None

message = component(key="creditwise", response=state.creditwise_response, default=None)
if isinstance(message, dict):
    request_id = message.get("id")
    action = message.get("action")
    if isinstance(request_id, str) and REQUEST_ID.fullmatch(request_id) and isinstance(action, str):
        if action == "ack":
            if state.creditwise_response and state.creditwise_response["id"] == request_id:
                state.creditwise_response = None
                st.rerun()
        elif request_id not in state.creditwise_seen:
            state.creditwise_seen.append(request_id)
            state.creditwise_response = forward(backend_url(), request_id, action, message.get("payload"))
            st.rerun()
