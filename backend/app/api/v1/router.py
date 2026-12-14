from fastapi import APIRouter
from app.api.v1.health import router as health_router
from app.api.v1.auth import router as auth_router
from app.api.v1.tournaments import router as tournaments_router, admin_router as admin_tournaments_router
from app.api.v1.categories import router as categories_router
from app.api.v1.entries import router as entries_router
from app.api.v1.payments import router as payments_router
from app.api.v1.draws import router as draws_router
from app.api.v1.players import router as players_router
from app.api.v1.league import router as league_router

api_router = APIRouter()

api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(tournaments_router)
api_router.include_router(admin_tournaments_router)
api_router.include_router(categories_router)
api_router.include_router(entries_router)
api_router.include_router(payments_router)
api_router.include_router(draws_router)
api_router.include_router(players_router)
api_router.include_router(league_router)
