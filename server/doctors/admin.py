from django.contrib import admin
from .models import Doctor, DoctorApplication, DoctorSchedule

admin.site.register(DoctorApplication)
admin.site.register(Doctor)
admin.site.register(DoctorSchedule)
