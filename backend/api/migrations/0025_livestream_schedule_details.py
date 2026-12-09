from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0024_verificationapplication_appeal_evidence_urls_and_more"),
    ]

    operations = [
        migrations.AddField(
            model_name="livestream",
            name="schedule_type",
            field=models.CharField(
                choices=[
                    ("live_broadcast", "Live broadcast"),
                    ("prerecorded_premiere", "Prerecorded premiere"),
                    ("prayer_summit", "Prayer summit"),
                ],
                default="live_broadcast",
                max_length=24,
            ),
        ),
        migrations.AddField(
            model_name="livestream",
            name="speaker_name",
            field=models.CharField(blank=True, max_length=150),
        ),
        migrations.AddField(
            model_name="livestream",
            name="scripture_reference",
            field=models.CharField(blank=True, max_length=120),
        ),
        migrations.AddField(
            model_name="livestream",
            name="schedule_timezone",
            field=models.CharField(default="Africa/Kampala", max_length=64),
        ),
    ]
