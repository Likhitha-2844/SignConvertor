from django.contrib.auth import get_user_model
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

User = get_user_model()


class UserSerializer(serializers.ModelSerializer):
    is_admin = serializers.BooleanField(source="is_admin_role", read_only=True)
    role_display = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "full_name",
            "phone",
            "bio",
            "preferred_language",
            "role",
            "role_display",
            "is_admin",
            "is_active",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "username", "role", "is_admin", "is_active", "created_at", "updated_at"]

    def validate_email(self, value):
        if value is None or not str(value).strip():
            return None
        value = str(value).strip().lower()
        qs = User.objects.filter(email__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def get_role_display(self, obj):
        if obj.role_ref:
            return obj.role_ref.display_name
        return "Administrator" if obj.is_admin_role else "User"


class RegisterSerializer(serializers.ModelSerializer):
    password = serializers.CharField(write_only=True, min_length=6)
    confirm_password = serializers.CharField(write_only=True, required=False)

    class Meta:
        model = User
        fields = ["username", "email", "full_name", "password", "confirm_password", "preferred_language"]

    def validate_username(self, value):
        value = value.strip()
        if len(value) < 3:
            raise serializers.ValidationError("Username must be at least 3 characters long.")
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("This username is already taken.")
        return value

    def validate_email(self, value):
        if value is None or not str(value).strip():
            return None
        value = str(value).strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        confirm = attrs.pop("confirm_password", None)
        if confirm is not None and attrs["password"] != confirm:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        return attrs

    def create(self, validated_data):
        from .models import UserRole

        role_ref = UserRole.objects.filter(name="user").first()
        email = validated_data.get("email")
        email = email.strip().lower() if email and email.strip() else None
        user = User(
            username=validated_data["username"],
            email=email,
            full_name=validated_data.get("full_name", "").strip(),
            preferred_language=validated_data.get("preferred_language", "en"),
            role="user",
            role_ref=role_ref,
        )
        user.set_password(validated_data["password"])
        user.save()
        return user


class SignConnectTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["username"] = user.username
        token["role"] = "admin" if user.is_admin_role else user.role
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data
