from django.urls import path
from .views import OrgUnitDetailView, OrgUnitListCreateView, PositionDetailView, PositionListCreateView

urlpatterns = [
    path('org-units/', OrgUnitListCreateView.as_view(), name='org-unit-list'),
    path('org-units/<int:pk>/', OrgUnitDetailView.as_view(), name='org-unit-detail'),
    path('positions/', PositionListCreateView.as_view(), name='position-list'),
    path('positions/<int:pk>/', PositionDetailView.as_view(), name='position-detail'),
]
