import time
from collections import defaultdict
from contextlib import asynccontextmanager
from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import get_settings
from app.database import Base, engine
from app.routers import agents, analytics, auth, journeys, notifications, places, sharing, ws
from app.routers.open_agentic import api_oaw_router, public_oaw_router

settings = get_settings()

# Simple sliding-window in-memory rate limiter
_rate_buckets = defaultdict(list)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="GeoTrack AI – Agentic Spatial Intelligence Network",
    version="1.0.0",
    description="Multi-agent spatial intelligence, live GPS journey tracking, analytics, privacy-first sharing, and Open Agentic Web platform.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    if request.url.path.startswith("/api/"):
        ip = request.client.host if request.client else "unknown"
        now = time.time()
        window = [t for t in _rate_buckets[ip] if now - t < 60.0]
        if len(window) >= settings.RATE_LIMIT_PER_MINUTE:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={"detail": "Rate limit exceeded. Please retry shortly."},
            )
        window.append(now)
        _rate_buckets[ip] = window
    return await call_next(request)


@app.get("/health")
def health_check():
    return {"status": "healthy", "service": "geotrack-ai-backend", "environment": settings.ENVIRONMENT}


app.include_router(auth.router)
app.include_router(journeys.router)
app.include_router(places.router)
app.include_router(analytics.router)
app.include_router(sharing.router)
app.include_router(agents.router)
app.include_router(notifications.router)
app.include_router(api_oaw_router)
app.include_router(public_oaw_router)
app.include_router(ws.router)
