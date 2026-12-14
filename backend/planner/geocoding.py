"""Place search with Photon (OpenStreetMap data)."""

from django.conf import settings
from django.core.cache import cache

from .http import request_json

NORTH_AMERICA = "-170,14,-50,72"


def search_places(query: str) -> list[dict]:
    key = "geo:" + query.lower().encode().hex()[:200]
    if (hit := cache.get(key)) is not None:
        return hit
    data = request_json(
        "place search",
        "GET",
        f"{settings.PHOTON_URL}/api/",
        params={"q": query, "limit": 6, "lang": "en", "bbox": NORTH_AMERICA},
    )
    places = []
    for item in data["features"]:
        lon, lat = item["geometry"]["coordinates"]
        label = _label(item["properties"])
        if label and label not in [p["label"] for p in places]:
            places.append({"label": label, "lat": lat, "lon": lon})
    cache.set(key, places, 24 * 3600)
    return places


def _label(props: dict) -> str:
    street = " ".join(filter(None, [props.get("housenumber"), props.get("street")]))
    parts = [props.get("name") or street, props.get("city"), props.get("state"), props.get("countrycode")]
    return ", ".join(dict.fromkeys(filter(None, parts)))
