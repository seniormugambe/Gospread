from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [
        ("api", "0025_livestream_schedule_details"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name="FollowPreference",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("bell_mode", models.CharField(choices=[("all", "All live services"), ("personalized", "Highlights"), ("none", "Muted")], default="all", max_length=12)),
                ("updated_at", models.DateTimeField(auto_now=True)),
                ("church", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="follow_preferences", to="api.church")),
                ("user", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="follow_preferences", to=settings.AUTH_USER_MODEL)),
            ],
            options={"unique_together": {("user", "church")}},
        ),
        migrations.CreateModel(
            name="Notification",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("kind", models.CharField(choices=[("live_started", "Live broadcast started"), ("new_content", "New content"), ("event", "Church event"), ("account", "Account")], max_length=20)),
                ("title", models.CharField(max_length=180)),
                ("body", models.TextField(blank=True)),
                ("link", models.CharField(blank=True, max_length=500)),
                ("dedup_key", models.CharField(blank=True, max_length=160, null=True)),
                ("is_read", models.BooleanField(default=False)),
                ("read_at", models.DateTimeField(blank=True, null=True)),
                ("created_at", models.DateTimeField(auto_now_add=True)),
                ("church", models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name="notifications", to="api.church")),
                ("recipient", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="notifications", to=settings.AUTH_USER_MODEL)),
            ],
            options={
                "ordering": ("-created_at",),
                "constraints": [models.UniqueConstraint(condition=models.Q(("dedup_key__isnull", False)), fields=("recipient", "dedup_key"), name="unique_recipient_notification_dedup")],
            },
        ),
    ]
