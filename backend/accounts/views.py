from django.contrib.auth import get_user_model
from django.db import IntegrityError
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework_simplejwt.views import TokenObtainPairView

from .permissions import IsAdminRole
from .serializers import (
    RegisterSerializer,
    SignConnectTokenObtainPairSerializer,
    UserSerializer,
)

User = get_user_model()


class SignConnectLoginView(TokenObtainPairView):
    serializer_class = SignConnectTokenObtainPairSerializer


@api_view(["POST"])
@permission_classes([AllowAny])
def register_view(request):
    serializer = RegisterSerializer(data=request.data)
    if not serializer.is_valid():
        return Response({"errors": serializer.errors, "error": _first_error(serializer.errors)}, status=status.HTTP_400_BAD_REQUEST)
    try:
        user = serializer.save()
    except IntegrityError:
        return Response(
            {"error": "An account with this username or email already exists."},
            status=status.HTTP_400_BAD_REQUEST,
        )
    return Response(
        {"ok": True, "message": "Account created successfully.", "user": UserSerializer(user).data},
        status=status.HTTP_201_CREATED,
    )


@api_view(["GET", "PATCH"])
@permission_classes([IsAuthenticated])
def profile_view(request):
    if request.method == "GET":
        return Response(UserSerializer(request.user).data)
    serializer = UserSerializer(request.user, data=request.data, partial=True)
    if not serializer.is_valid():
        return Response({"errors": serializer.errors, "error": _first_error(serializer.errors)}, status=status.HTTP_400_BAD_REQUEST)
    try:
        serializer.save()
    except IntegrityError:
        return Response({"error": "An account with this email already exists."}, status=status.HTTP_400_BAD_REQUEST)
    return Response({"ok": True, "user": serializer.data})


@api_view(["POST"])
@permission_classes([IsAuthenticated])
def change_password_view(request):
    current_password = request.data.get("current_password", "")
    new_password = request.data.get("new_password", "")
    if not request.user.check_password(current_password):
        return Response({"error": "Current password is incorrect."}, status=status.HTTP_400_BAD_REQUEST)
    if len(new_password) < 6:
        return Response({"error": "New password must be at least 6 characters long."}, status=status.HTTP_400_BAD_REQUEST)
    request.user.set_password(new_password)
    request.user.save(update_fields=["password"])
    return Response({"ok": True, "message": "Password updated successfully."})


@api_view(["GET"])
@permission_classes([IsAdminRole])
def admin_users_list_view(request):
    users = User.objects.all().select_related("role_ref").order_by("-created_at")
    return Response(UserSerializer(users, many=True).data)


def _first_error(errors):
    for key, val in errors.items():
        if isinstance(val, list) and val:
            return f"{key}: {val[0]}"
        return str(val)
    return "Invalid input."
