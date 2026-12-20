from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("api", "0027_remove_notification_unique_recipient_notification_dedup_and_more"),
    ]

    operations = [
        migrations.AlterField(
            model_name="livestream",
            name="schedule_type",
            field=models.CharField(
                choices=[
                    ("video", "Video"),
                    ("video_stream", "Video stream"),
                    ("audio_space", "Audio space"),
                    ("live_broadcast", "Live broadcast"),
                    ("prerecorded_premiere", "Prerecorded premiere"),
                    ("prayer_summit", "Prayer summit"),
                ],
                default="live_broadcast",
                max_length=24,
            ),
        ),
    ]
