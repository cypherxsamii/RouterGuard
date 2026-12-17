from datetime import datetime, timezone
from fastapi import FastAPI
from pydantic import BaseModel
app = FastAPI(title="RouterGuard Local Agent", version="0.1.0", docs_url=None, redoc_url=None)
class HealthResponse(BaseModel):
    status: str
    agent_version: str
    timestamp: str
    capabilities: list[str]
@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    """Process health only; this does not imply router connectivity."""
    return HealthResponse(status="ready", agent_version="0.1.0", timestamp=datetime.now(timezone.utc).isoformat(), capabilities=[])
@app.get("/api/v1/status")
def status() -> dict:
    return {"agent":"RouterGuard Local Agent","state":"starter","router_connected":False,"message":"No router integration has been configured."}
