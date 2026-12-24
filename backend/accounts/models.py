from django.contrib.auth.models import AbstractUser
from django.db import models


class UserRole(models.Model):
    name = models.CharField(max_length=20, unique=True)  # user, admin
    display_name = models.CharField(max_length=50)
    description = models.TextField(blank=True)
    can_manage_datasets = models.BooleanField(default=False)
    can_train_models = models.BooleanField(default=False)
    can_manage_users = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "user_roles"
        ordering = ["name"]

    def __str__(self):
        return self.display_name


class User(AbstractUser):
    ROLE_CHOICES = [("user", "User"), ("admin", "Admin")]
    email = models.EmailField(unique=True, blank=True, null=True)
    role_ref = models.ForeignKey(
        UserRole,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="users",
    )
    role = models.CharField(max_length=15, choices=ROLE_CHOICES, default="user")
    full_name = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    preferred_language = models.CharField(max_length=10, default="en")
    bio = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "users"
        ordering = ["-created_at"]

    @property
    def is_admin_role(self) -> bool:
        return bool(
            self.is_superuser
            or self.is_staff
            or self.role == "admin"
            or (self.role_ref and self.role_ref.can_manage_datasets)
        )

    def __str__(self):
        return f"{self.username} ({self.role})"
