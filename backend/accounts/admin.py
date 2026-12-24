from django.contrib import admin
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import User, UserRole


@admin.register(UserRole)
class UserRoleAdmin(admin.ModelAdmin):
    list_display = ("name", "display_name", "can_manage_datasets", "can_train_models", "can_manage_users")


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    list_display = ("username", "email", "full_name", "role", "is_staff", "is_active", "created_at")
    fieldsets = BaseUserAdmin.fieldsets + (
        ("SignConnect Profile", {"fields": ("role", "role_ref", "full_name", "phone", "preferred_language", "bio")}),
    )
