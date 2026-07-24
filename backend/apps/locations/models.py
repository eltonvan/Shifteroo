from django.db import models
from apps.companies.models import Company

class Location(models.Model):
    company = models.ForeignKey(Company, on_delete=models.CASCADE)
    name = models.CharField(max_length=255)
    address = models.TextField()
    geofence_radius = models.FloatField(help_text="Radius in meters")
    coordinates = models.CharField(max_length=255, help_text="Latitude,Longitude")

    def __str__(self):
        return self.name
