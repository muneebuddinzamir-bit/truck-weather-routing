"""One place for outgoing calls, so every service fails in the same clear way."""

import httpx

HEADERS = {"User-Agent": "truck-weather-routing/1.0"}


class UpstreamError(Exception):
    """A routing, geocoding or weather service did not give a usable answer."""

    def __init__(self, message: str, status: int | None = None):
        super().__init__(message)
        self.status = status


def request_json(service: str, method: str, url: str, **kwargs):
    try:
        # retries=1 covers a dropped connection; it does not repeat a request that got an answer.
        with httpx.Client(transport=httpx.HTTPTransport(retries=1), headers=HEADERS, timeout=30) as client:
            response = client.request(method, url, **kwargs)
        response.raise_for_status()
        return response.json()
    except httpx.HTTPStatusError as error:
        status = error.response.status_code
        hint = "is busy, please try again in a minute" if status == 429 else f"returned an error ({status})"
        raise UpstreamError(f"The {service} service {hint}.", status) from error
    except (httpx.HTTPError, ValueError) as error:
        raise UpstreamError(f"The {service} service could not be reached.") from error
