import hashlib
from django.utils.decorators import method_decorator
from django_ratelimit.decorators import ratelimit
from rest_framework import status, generics
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from django.http import HttpResponse, Http404
from django.shortcuts import get_object_or_404
from apps.accounts.models import User, UserAvatar
from apps.accounts.serializers import (
    CustomTokenObtainPairSerializer,
    UserProfileSerializer,
    UserSummarySerializer
)

@method_decorator(ratelimit(key='ip', rate='5/m', method='POST', block=True), name='post')
class CustomLoginView(TokenObtainPairView):
    serializer_class = CustomTokenObtainPairSerializer

class CurrentUserProfileView(generics.RetrieveUpdateAPIView):
    serializer_class = UserProfileSerializer
    permission_classes = [IsAuthenticated]

    def get_object(self):
        return self.request.user

class UserListView(generics.ListAPIView):
    queryset = User.objects.filter(is_active=True).prefetch_related('memberships__org_unit', 'memberships__position').order_by('last_name', 'first_name')
    serializer_class = UserSummarySerializer
    permission_classes = [IsAuthenticated]

class UserAvatarView(APIView):
    """
    Serves the binary BLOB user avatar with ETag and Cache-Control headers.
    Completely avoids Base64 encoding.
    """
    permission_classes = [AllowAny]

    def get(self, request, pk):
        try:
            avatar = UserAvatar.objects.only('image_data', 'mime_type', 'etag', 'updated_at').get(user_id=pk)
        except UserAvatar.DoesNotExist:
            raise Http404("Avatar not found for this user.")

        raw_bytes = bytes(avatar.image_data)
        etag = avatar.etag or f'"{hashlib.md5(raw_bytes).hexdigest()}"'

        # Check client cache ETag
        if request.headers.get('If-None-Match') == etag:
            return HttpResponse(status=status.HTTP_304_NOT_MODIFIED)

        response = HttpResponse(raw_bytes, content_type=avatar.mime_type)
        response['ETag'] = etag
        response['Cache-Control'] = 'private, max-age=3600'
        return response
