from rest_framework.response import Response
from rest_framework.views import APIView

from .geocoding import search_places
from .http import UpstreamError
from .serializers import PlanSerializer
from .service import plan_trip


class UpstreamErrorMixin:
    def handle_exception(self, exc):
        if isinstance(exc, UpstreamError):
            return Response({"detail": str(exc)}, status=502)
        return super().handle_exception(exc)


class HealthView(APIView):
    def get(self, request):
        return Response({"status": "ok"})


class GeocodeView(UpstreamErrorMixin, APIView):
    def get(self, request):
        query = request.query_params.get("q", "").strip()[:100]
        return Response(search_places(query) if len(query) >= 3 else [])


class PlanView(UpstreamErrorMixin, APIView):
    def post(self, request):
        serializer = PlanSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        origin, destination = ((data[k]["lat"], data[k]["lon"]) for k in ("origin", "destination"))
        return Response(plan_trip(origin, destination, data["departure"], data["load_lb"], data["interval_miles"]))
