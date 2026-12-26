from django.urls import path
from . import views

urlpatterns = [
    path('auth/config/', views.public_config, name='public_config'),
    path('auth/register/', views.register, name='register'),
    path('auth/login/', views.login_view, name='login'),
    path('auth/google/', views.google_login, name='google_login'),
    path('auth/google/link/', views.google_link, name='google_link'),
    path('auth/logout/', views.logout_view, name='logout'),
    path('auth/user/', views.get_user, name='get_user'),
    path('auth/change-password/', views.change_password, name='change_password'),
    path('auth/password-reset/', views.request_password_reset, name='password_reset'),
    path('auth/password-reset/confirm/', views.confirm_password_reset, name='password_reset_confirm'),
    path('auth/force-change-password/', views.force_change_password, name='force_change_password'),
]