import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.trustedhost import TrustedHostMiddleware
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from app.api.router import api_router
from app.core.config import settings
from app.core.idempotency import NovaFinIdempotencyMiddleware
from app.core.storage import media_root
from app.services.hostinger_directory_sync import hostinger_directory_sync_loop
from app.services.mail_client import close_all_imap_connections, imap_pool_maintenance_loop
from app.services.mail_health_monitor import mail_health_monitor_loop
from app.services.mail_scheduled_send import scheduled_send_loop
from app.services.mail_snooze import snooze_scheduler_loop

# Nothing else in this app configures logging, so the "novarise.*" loggers
# used by the background poll loops (scheduled send, snooze, IMAP pool
# maintenance, Hostinger directory sync) have no handler and Python's
# default "last resort" fallback only surfaces WARNING and above - their
# INFO-level activity logs would otherwise be invisible in production.
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        if (
            request.method not in {"GET", "HEAD", "OPTIONS"}
            and (
                request.url.path.startswith(
                    (
                        f"{settings.API_V1_PREFIX}/cms",
                        f"{settings.API_V1_PREFIX}/auth",
                        f"{settings.API_V1_PREFIX}/mail",
                        f"{settings.API_V1_PREFIX}/novafin",
                    )
                )
                # Staff complaint routes are cookie-authenticated, so they get the same origin check; the
                # public ones (workers submitting) have no cookie and are open to any origin by design.
                or (
                    request.url.path.startswith(f"{settings.API_V1_PREFIX}/complaints")
                    and not request.url.path.startswith(f"{settings.API_V1_PREFIX}/complaints/public")
                )
            )
        ):
            origin = request.headers.get("origin")
            if origin and origin not in settings.CORS_ORIGINS:
                from starlette.responses import JSONResponse

                return JSONResponse({"detail": "Origin is not allowed"}, status_code=403)
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        response.headers.setdefault("X-Permitted-Cross-Domain-Policies", "none")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), geolocation=(), microphone=()",
        )
        path = request.url.path
        if path.startswith(
            (
                f"{settings.API_V1_PREFIX}/cms",
                f"{settings.API_V1_PREFIX}/auth",
                f"{settings.API_V1_PREFIX}/mail",
                f"{settings.API_V1_PREFIX}/novafin",
            )
        ):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Pragma"] = "no-cache"
        elif path.startswith("/media/"):
            response.headers.setdefault(
                "Cache-Control", "public, max-age=31536000, immutable"
            )
        if settings.is_production:
            response.headers.setdefault(
                "Strict-Transport-Security",
                "max-age=63072000; includeSubDomains; preload",
            )
        return response


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    media_root()
    scheduler_task = asyncio.create_task(snooze_scheduler_loop())
    scheduled_send_task = asyncio.create_task(scheduled_send_loop())
    pool_maintenance_task = asyncio.create_task(imap_pool_maintenance_loop())
    directory_sync_task = asyncio.create_task(hostinger_directory_sync_loop())
    health_monitor_task = asyncio.create_task(mail_health_monitor_loop())
    try:
        yield
    finally:
        scheduler_task.cancel()
        scheduled_send_task.cancel()
        pool_maintenance_task.cancel()
        directory_sync_task.cancel()
        health_monitor_task.cancel()
        with suppress(asyncio.CancelledError):
            await scheduler_task
        with suppress(asyncio.CancelledError):
            await scheduled_send_task
        with suppress(asyncio.CancelledError):
            await pool_maintenance_task
        with suppress(asyncio.CancelledError):
            await directory_sync_task
        with suppress(asyncio.CancelledError):
            await health_monitor_task
        close_all_imap_connections()


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
    openapi_url="/openapi.json" if not settings.is_production else None,
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.TRUSTED_HOSTS)
app.add_middleware(NovaFinIdempotencyMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.include_router(api_router, prefix=settings.API_V1_PREFIX)
app.mount("/media", StaticFiles(directory=str(media_root())), name="media")


@app.get("/", include_in_schema=False)
def root() -> dict[str, str]:
    return {"service": settings.APP_NAME, "health": f"{settings.API_V1_PREFIX}/health"}
