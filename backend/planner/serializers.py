from datetime import timedelta

from django.utils import timezone
from rest_framework import serializers

from .geo import distance_miles

MAX_DAYS_AHEAD = 10  # the forecast ends after 16 days and must cover the trip and the slider
MAX_DIRECT_MILES = 3000
MAX_LOAD_LB = 100_000


class PointSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)


class PlanSerializer(serializers.Serializer):
    origin = PointSerializer()
    destination = PointSerializer()
    departure = serializers.DateTimeField()
    load_lb = serializers.FloatField(min_value=0, max_value=MAX_LOAD_LB)
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50], default=25)

    def validate_departure(self, value):
        now = timezone.now()
        if value < now - timedelta(hours=1):
            raise serializers.ValidationError("Departure is in the past.")
        if value > now + timedelta(days=MAX_DAYS_AHEAD):
            raise serializers.ValidationError(f"Departure must be within {MAX_DAYS_AHEAD} days.")
        return value

    def validate(self, data):
        miles = distance_miles(*((data[k]["lat"], data[k]["lon"]) for k in ("origin", "destination")))
        if miles < 1:
            raise serializers.ValidationError("Origin and destination are the same place.")
        if miles > MAX_DIRECT_MILES:
            raise serializers.ValidationError("This trip is too long.")
        return data
