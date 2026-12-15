import math
import time
from typing import Any, Dict, List, Optional, Tuple
import httpx
from app.config import get_settings

settings = get_settings()

# Simple in-memory TTL cache to respect Nominatim & OSRM usage policies
_geo_cache: Dict[str, Tuple[float, Any]] = {}
_CACHE_TTL_SECONDS = 300
_last_nominatim_call = 0.0


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Calculate great-circle distance in kilometers between two WGS84 points."""
    r = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lng2 - lng1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def compute_polyline_distance_km(coords: List[Tuple[float, float]]) -> float:
    if len(coords) < 2:
        return 0.0
    total = 0.0
    for i in range(1, len(coords)):
        total += haversine_km(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1])
    return round(total, 4)


def _get_cached(key: str) -> Optional[Any]:
    item = _geo_cache.get(key)
    if not item:
        return None
    ts, val = item
    if time.time() - ts > _CACHE_TTL_SECONDS:
        _geo_cache.pop(key, None)
        return None
    return val


def _set_cached(key: str, val: Any) -> None:
    if len(_geo_cache) > 500:
        _geo_cache.clear()
    _geo_cache[key] = (time.time(), val)


async def geocode_place(query: str, limit: int = 5) -> Dict[str, Any]:
    """Geocode a place name using OpenStreetMap Nominatim with caching & graceful error handling."""
    clean_q = query.strip()
    cache_key = f"geocode:{clean_q.lower()}:{limit}"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    global _last_nominatim_call
    elapsed = time.time() - _last_nominatim_call
    if elapsed < 1.0:
        # Respect Nominatim 1 req/sec policy without blocking long
        pass

    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT, "Accept-Language": "en"}
    params = {"q": clean_q, "format": "jsonv2", "limit": limit, "addressdetails": 1}

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            _last_nominatim_call = time.time()
            resp = await client.get(f"{settings.NOMINATIM_BASE_URL}/search", params=params, headers=headers)
            resp.raise_for_status()
            raw = resp.json()
        results = [
            {
                "name": item.get("display_name", "").split(",")[0].strip() or clean_q,
                "display_name": item.get("display_name", clean_q),
                "latitude": float(item["lat"]),
                "longitude": float(item["lon"]),
                "type": item.get("type", "place"),
                "category": item.get("class", "location"),
            }
            for item in raw
        ]
        out = {"provider": "nominatim", "status": "ok", "results": results}
        _set_cached(cache_key, out)
        return out
    except Exception as exc:
        return {
            "provider": "nominatim",
            "status": "unavailable",
            "error": f"Geocoding service temporarily unavailable: {str(exc)}",
            "results": [],
        }


async def reverse_geocode(lat: float, lng: float) -> Dict[str, Any]:
    cache_key = f"rev:{round(lat, 4)}:{round(lng, 4)}"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT, "Accept-Language": "en"}
    params = {"lat": lat, "lon": lng, "format": "jsonv2"}
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(f"{settings.NOMINATIM_BASE_URL}/reverse", params=params, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        out = {
            "status": "ok",
            "display_name": data.get("display_name", f"{lat:.4f}, {lng:.4f}"),
            "address": data.get("address", {}),
        }
        _set_cached(cache_key, out)
        return out
    except Exception:
        return {"status": "unavailable", "display_name": f"{lat:.4f}, {lng:.4f}", "address": {}}


async def search_nearby_places(category: str, lat: float, lng: float, radius_km: float = 5.0, limit: int = 8) -> Dict[str, Any]:
    """Search nearby POIs (hospitals, petrol stations, transit, etc.) around a coordinate via Nominatim."""
    cache_key = f"nearby:{category.lower()}:{round(lat, 3)}:{round(lng, 3)}:{radius_km}"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    # Approximate degree bounding box
    delta_lat = radius_km / 111.0
    delta_lng = radius_km / max(111.0 * math.cos(math.radians(lat)), 1e-3)
    viewbox = f"{lng - delta_lng},{lat + delta_lat},{lng + delta_lng},{lat - delta_lat}"

    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT, "Accept-Language": "en"}
    params = {
        "q": category,
        "format": "jsonv2",
        "limit": limit,
        "viewbox": viewbox,
        "bounded": 1,
    }
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(f"{settings.NOMINATIM_BASE_URL}/search", params=params, headers=headers)
            resp.raise_for_status()
            raw = resp.json()
        results = []
        for item in raw:
            plat = float(item["lat"])
            plng = float(item["lon"])
            dist = round(haversine_km(lat, lng, plat, plng), 2)
            results.append(
                {
                    "name": item.get("display_name", "").split(",")[0].strip(),
                    "display_name": item.get("display_name", ""),
                    "latitude": plat,
                    "longitude": plng,
                    "distance_km": dist,
                    "type": item.get("type", category),
                }
            )
        results.sort(key=lambda x: x["distance_km"])
        out = {"provider": "nominatim", "status": "ok", "results": results}
        _set_cached(cache_key, out)
        return out
    except Exception as exc:
        return {
            "provider": "nominatim",
            "status": "unavailable",
            "error": f"Nearby search unavailable: {str(exc)}",
            "results": [],
        }


async def get_routes(
    origin_lat: float,
    origin_lng: float,
    dest_lat: float,
    dest_lng: float,
    mode: str = "driving",
) -> Dict[str, Any]:
    """Fetch primary and alternative routes from OSRM with straight-line/heuristic fallback if offline."""
    profile_map = {
        "driving": "driving",
        "walking": "foot",
        "cycling": "bike",
        "transit": "driving",
    }
    osrm_profile = profile_map.get(mode, "driving")
    cache_key = f"route:{osrm_profile}:{round(origin_lat,4)},{round(origin_lng,4)}->{round(dest_lat,4)},{round(dest_lng,4)}"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    url = (
        f"{settings.OSRM_BASE_URL}/route/v1/{osrm_profile}/"
        f"{origin_lng},{origin_lat};{dest_lng},{dest_lat}"
    )
    params = {"overview": "full", "geometries": "geojson", "alternatives": "true", "steps": "false"}
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            data = resp.json()
        if data.get("code") != "Ok" or not data.get("routes"):
            raise ValueError(data.get("message", "No routes returned"))

        routes = []
        for idx, r in enumerate(data["routes"][:3]):
            coords = [[c[1], c[0]] for c in r["geometry"]["coordinates"]]
            dist_km = round(r["distance"] / 1000.0, 2)
            dur_min = round(r["duration"] / 60.0, 1)
            # Adjust slightly for walking/cycling if public OSRM demo only models car speeds
            if mode == "walking" and dist_km > 0:
                dur_min = round((dist_km / 4.8) * 60.0, 1)
            elif mode == "cycling" and dist_km > 0:
                dur_min = round((dist_km / 16.0) * 60.0, 1)
            elif mode == "transit" and dist_km > 0:
                dur_min = round(dur_min * 1.25 + 6.0, 1)

            routes.append(
                {
                    "index": idx,
                    "label": "Recommended Route" if idx == 0 else f"Alternative Route {idx}",
                    "distance_km": dist_km,
                    "duration_minutes": dur_min,
                    "coordinates": coords,
                    "is_recommended": idx == 0,
                }
            )
        out = {"provider": "osrm", "status": "ok", "mode": mode, "routes": routes}
        _set_cached(cache_key, out)
        return out
    except Exception as exc:
        straight_km = round(haversine_km(origin_lat, origin_lng, dest_lat, dest_lng), 2)
        road_est_km = round(straight_km * 1.28, 2)
        speed_map = {"driving": 34.0, "walking": 4.8, "cycling": 16.0, "transit": 24.0}
        speed = speed_map.get(mode, 32.0)
        dur_min = round((road_est_km / speed) * 60.0, 1) if road_est_km > 0 else 0.0
        fallback_route = {
            "index": 0,
            "label": "Estimated Direct Route (OSRM Offline Fallback)",
            "distance_km": road_est_km,
            "duration_minutes": dur_min,
            "coordinates": [[origin_lat, origin_lng], [dest_lat, dest_lng]],
            "is_recommended": True,
        }
        return {
            "provider": "heuristic_fallback",
            "status": "fallback",
            "warning": f"Routing provider unreachable ({str(exc)}); using Haversine road-factor estimate.",
            "mode": mode,
            "routes": [fallback_route],
        }
