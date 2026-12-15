from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import SavedPlace, User
from app.schemas import RouteRequest, SavedPlaceCreate, SavedPlaceOut
from app.security import get_current_user
from app.services.geo import geocode_place, get_routes, reverse_geocode, search_nearby_places

router = APIRouter(prefix="/api/places", tags=["Places & Routing"])


@router.get("/saved", response_model=List[SavedPlaceOut])
def list_saved_places(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.query(SavedPlace).filter(SavedPlace.user_id == user.id).order_by(SavedPlace.created_at.desc()).all()


@router.post("/saved", response_model=SavedPlaceOut, status_code=status.HTTP_201_CREATED)
def create_saved_place(payload: SavedPlaceCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    place = SavedPlace(
        user_id=user.id,
        name=payload.name.strip(),
        category=payload.category,
        address=payload.address,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )
    db.add(place)
    db.commit()
    db.refresh(place)
    return place


@router.delete("/saved/{place_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_saved_place(place_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    place = db.query(SavedPlace).filter(SavedPlace.id == place_id, SavedPlace.user_id == user.id).first()
    if not place:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Saved place not found.")
    db.delete(place)
    db.commit()
    return None


@router.get("/geocode")
async def geocode(q: str = Query(..., min_length=2), limit: int = Query(5, ge=1, le=10), _user: User = Depends(get_current_user)):
    return await geocode_place(q, limit=limit)


@router.get("/reverse-geocode")
async def rev_geocode(lat: float = Query(..., ge=-90, le=90), lng: float = Query(..., ge=-180, le=180), _user: User = Depends(get_current_user)):
    return await reverse_geocode(lat, lng)


@router.get("/nearby")
async def nearby(
    category: str = Query(..., min_length=2),
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    radius_km: float = Query(5.0, ge=0.5, le=50.0),
    _user: User = Depends(get_current_user),
):
    return await search_nearby_places(category, lat, lng, radius_km=radius_km)


@router.post("/routes")
async def compute_routes(payload: RouteRequest, _user: User = Depends(get_current_user)):
    return await get_routes(
        payload.origin_lat,
        payload.origin_lng,
        payload.dest_lat,
        payload.dest_lng,
        mode=payload.mode,
    )
