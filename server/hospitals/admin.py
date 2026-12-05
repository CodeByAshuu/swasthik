from django.contrib import admin
from .models import Department, Hospital, HospitalAdmin, HospitalApplication

admin.site.register(Hospital)
admin.site.register(HospitalApplication)
admin.site.register(Department)
admin.site.register(HospitalAdmin)
