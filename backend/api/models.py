import uuid
from datetime import time

from django.contrib.auth.models import AbstractUser
from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models
from django.utils import timezone


class User(AbstractUser):
    class Role(models.TextChoices):
        BELIEVER = "believer", "Global Believer"
        CREATOR = "creator", "Gospel Creator"
        PASTOR = "pastor", "Pastor / Church Leader"
        ARTISTE = "artiste", "Gospel Artiste / Psalmist"

    email = models.EmailField(unique=True)
    email_verified_at = models.DateTimeField(null=True, blank=True)
    email_verification_sent_at = models.DateTimeField(null=True, blank=True)
    avatar_url = models.URLField(blank=True)
    bio = models.TextField(blank=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.BELIEVER)
    praise_xp = models.PositiveIntegerField(default=100)
    streak_days = models.PositiveIntegerField(default=0)
    last_checkin_date = models.DateField(null=True, blank=True)
    total_study_minutes = models.PositiveIntegerField(default=0)
    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["username"]


class OnboardingProfile(models.Model):
    class Track(models.TextChoices):
        MINISTRY = "ministry", "Ministry"
        ARTISTE = "artiste", "Artiste"
        CREATOR = "creator", "Creator"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="onboarding")
    track = models.CharField(max_length=16, choices=Track.choices)
    answers = models.JSONField(default=dict)
    completed_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user_id}:{self.track}"


class VerificationApplication(models.Model):
    class Track(models.TextChoices):
        MINISTRY = "ministry", "Ministry"
        ARTISTE = "artiste", "Artiste"
        CREATOR = "creator", "Creator"

    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        UNDER_REVIEW = "under_review", "Under review"
        VERIFIED = "verified", "Verified"
        ACTION_REQUIRED = "action_required", "Action required"
        REJECTED = "rejected", "Rejected"
        SUSPENDED = "suspended", "Suspended"

    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="verification_application",
    )
    track = models.CharField(max_length=16, choices=Track.choices)
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.PENDING)
    official_profile_url = models.URLField(blank=True)
    evidence_urls = models.JSONField(default=list, blank=True)
    evidence_notes = models.TextField(blank=True, max_length=2000)
    authorization_confirmed = models.BooleanField(default=False)
    privacy_notice_acknowledged_at = models.DateTimeField(null=True, blank=True)
    decision_reason = models.TextField(blank=True, max_length=2000)
    reviewer_notes = models.TextField(blank=True, max_length=4000)
    appeal_reason = models.TextField(blank=True, max_length=2000)
    appeal_evidence_urls = models.JSONField(default=list, blank=True)
    appealed_at = models.DateTimeField(null=True, blank=True)
    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_verification_applications",
    )
    submitted_at = models.DateTimeField(default=timezone.now)
    updated_at = models.DateTimeField(auto_now=True)
    reviewed_at = models.DateTimeField(null=True, blank=True)
    evidence_expires_at = models.DateTimeField(null=True, blank=True)
    evidence_purged_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ("-submitted_at",)

    def clean(self):
        if self.status in (
            self.Status.ACTION_REQUIRED,
            self.Status.REJECTED,
            self.Status.SUSPENDED,
        ) and not self.decision_reason.strip():
            raise ValidationError({"decision_reason": "Give the applicant a clear reason for this decision."})
        if self.status == self.Status.VERIFIED:
            if self.user_id and self.user.email_verified_at is None:
                raise ValidationError({"status": "The applicant must have a verified email address."})
            if not self.authorization_confirmed:
                raise ValidationError({"status": "The applicant's authority must be confirmed."})
            profile = getattr(self.user, "onboarding", None) if self.user_id else None
            if profile is None or profile.track != self.track:
                raise ValidationError({"status": "The application category must match the applicant's current profile."})

    def __str__(self):
        return f"{self.user.email} — {self.get_track_display()} ({self.get_status_display()})"


class VerificationStatusHistory(models.Model):
    application = models.ForeignKey(
        VerificationApplication,
        on_delete=models.CASCADE,
        related_name="status_history",
    )
    status = models.CharField(max_length=20, choices=VerificationApplication.Status.choices)
    reason = models.TextField(blank=True, max_length=2000)
    changed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verification_status_changes",
    )
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ("created_at", "pk")

    def __str__(self):
        return f"{self.application_id}: {self.get_status_display()}"


class Scripture(models.Model):
    reference = models.CharField(max_length=80, unique=True)
    text = models.TextField()
    translation = models.CharField(max_length=20, default="KJV")
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ["reference"]

    def __str__(self):
        return f"{self.reference} ({self.translation})"


class Church(models.Model):
    name = models.CharField(max_length=180)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    location = models.CharField(max_length=180, blank=True)
    logo_url = models.URLField(blank=True)
    cover_image_url = models.URLField(blank=True)
    denomination = models.CharField(max_length=120, blank=True)
    ministry_focus = models.CharField(max_length=120, blank=True)
    phone = models.CharField(max_length=40, blank=True)
    email = models.EmailField(blank=True)
    website = models.URLField(blank=True)
    is_featured = models.BooleanField(default=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="owned_churches")
    followers = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="followed_churches")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name


class FollowPreference(models.Model):
    class BellMode(models.TextChoices):
        ALL = "all", "All live services"
        PERSONALIZED = "personalized", "Highlights"
        NONE = "none", "Muted"

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="follow_preferences")
    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="follow_preferences")
    bell_mode = models.CharField(max_length=12, choices=BellMode.choices, default=BellMode.ALL)
    last_daily_digest_at = models.DateTimeField(null=True, blank=True)
    last_weekly_digest_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("user", "church")


class NotificationPreference(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="notification_preferences",
    )
    live_broadcast_alerts = models.BooleanField(default=True)
    daily_rhema_alerts = models.BooleanField(default=True)
    morning_reminder_time = models.TimeField(default=time(hour=6, minute=30))
    prayer_update_alerts = models.BooleanField(default=True)
    social_activity_alerts = models.BooleanField(default=True)
    giving_receipt_emails = models.BooleanField(default=True)
    weekly_spiritual_digest = models.BooleanField(default=True)
    last_daily_rhema_at = models.DateTimeField(null=True, blank=True)
    last_weekly_digest_at = models.DateTimeField(null=True, blank=True)
    updated_at = models.DateTimeField(auto_now=True)


class Notification(models.Model):
    class Kind(models.TextChoices):
        LIVE_STARTED = "live_started", "Live broadcast started"
        NEW_CONTENT = "new_content", "New content"
        EVENT = "event", "Church event"
        ACCOUNT = "account", "Account"
        DAILY_DIGEST = "daily_digest", "Daily highlights"
        WEEKLY_DIGEST = "weekly_digest", "Weekly highlights"
        SOCIAL_LIKE = "social_like", "Social reaction"
        COMMENT = "comment", "Comment"
        PRAYER = "prayer", "Prayer"
        FOLLOW = "follow", "Follow"
        BOOKMARK = "bookmark", "Bookmark"

    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="notifications")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="activity_notifications",
    )
    church = models.ForeignKey(Church, on_delete=models.SET_NULL, null=True, blank=True, related_name="notifications")
    kind = models.CharField(max_length=20, choices=Kind.choices)
    title = models.CharField(max_length=180)
    body = models.TextField(blank=True)
    link = models.CharField(max_length=500, blank=True)
    dedup_key = models.CharField(max_length=160, null=True, blank=True)
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        constraints = [
            models.UniqueConstraint(
                fields=("recipient", "dedup_key"),
                name="unique_recipient_notification_dedup",
                condition=~models.Q(dedup_key__isnull=True),
            )
        ]

class Sermon(models.Model):
    class Kind(models.TextChoices):
        VIDEO = "video", "Video"
        AUDIO = "audio", "Audio"
        ARTICLE = "article", "Article"

    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="sermons")
    speaker = models.CharField(max_length=150)
    title = models.CharField(max_length=220)
    description = models.TextField(blank=True)
    category = models.CharField(max_length=80, blank=True)
    kind = models.CharField(max_length=10, choices=Kind.choices, default=Kind.VIDEO)
    media_url = models.URLField(blank=True)
    thumbnail_url = models.URLField(blank=True)
    tags = models.JSONField(default=list, blank=True)
    scripture_reference = models.CharField(max_length=120, blank=True)
    key_takeaways = models.JSONField(default=list, blank=True)
    visibility = models.CharField(
        max_length=10,
        choices=(("public", "Public"), ("unlisted", "Unlisted"), ("private", "Private")),
        default="public",
    )
    audience = models.CharField(
        max_length=20,
        choices=(("all_ages", "All ages"), ("made_for_kids", "Made for kids")),
        default="all_ages",
    )
    duration_seconds = models.PositiveIntegerField(default=0)
    view_count = models.PositiveIntegerField(default=0)
    is_featured = models.BooleanField(default=False)
    published_at = models.DateTimeField(null=True, blank=True)
    scheduled_for = models.DateTimeField(null=True, blank=True, db_index=True)
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-published_at", "-created_at"]

    def __str__(self):
        return self.title


class SermonUploadSession(models.Model):
    upload_id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="sermon_uploads")
    file_name = models.CharField(max_length=255)
    file_size = models.PositiveBigIntegerField()
    received_size = models.PositiveBigIntegerField(default=0)
    metadata = models.JSONField()
    sermon = models.OneToOneField(
        Sermon, on_delete=models.SET_NULL, null=True, blank=True, related_name="upload_session"
    )
    created_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        ordering = ("-created_at",)


class SermonShort(models.Model):
    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="shorts")
    sermon = models.ForeignKey(Sermon, on_delete=models.SET_NULL, related_name="shorts", null=True, blank=True)
    title = models.CharField(max_length=140)
    speaker = models.CharField(max_length=120)
    caption = models.CharField(max_length=280, blank=True)
    video_url = models.URLField(blank=True)
    thumbnail_url = models.URLField()
    duration_seconds = models.PositiveSmallIntegerField(default=60)
    # Focal point (0-1) used to crop non-9:16 videos to a 9:16 frame on playback.
    crop_x = models.FloatField(default=0.5, validators=[MinValueValidator(0.0), MaxValueValidator(1.0)])
    crop_y = models.FloatField(default=0.5, validators=[MinValueValidator(0.0), MaxValueValidator(1.0)])
    like_count = models.PositiveIntegerField(default=0)
    comment_count = models.PositiveIntegerField(default=0)
    view_count = models.PositiveIntegerField(default=0)
    is_published = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title


class LiveStream(models.Model):
    class StreamType(models.TextChoices):
        VIDEO = "video", "Video"
        AUDIO = "audio", "Audio"

    class ScheduleType(models.TextChoices):
        VIDEO = "video", "Video"
        VIDEO_STREAM = "video_stream", "Video stream"
        AUDIO_SPACE = "audio_space", "Audio space"
        LIVE_BROADCAST = "live_broadcast", "Live broadcast"
        PRERECORDED_PREMIERE = "prerecorded_premiere", "Prerecorded premiere"
        PRAYER_SUMMIT = "prayer_summit", "Prayer summit"

    class Status(models.TextChoices):
        SCHEDULED = "scheduled", "Scheduled"
        LIVE = "live", "Live"
        ENDED = "ended", "Ended"

    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="streams", null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="created_live_streams",
        null=True,
        blank=True,
    )
    title = models.CharField(max_length=220)
    description = models.TextField(blank=True)
    stream_type = models.CharField(max_length=10, choices=StreamType.choices, default=StreamType.VIDEO)
    playback_url = models.URLField(blank=True)
    ivs_channel_arn = models.CharField(max_length=255, blank=True)
    ivs_stream_key_arn = models.CharField(max_length=255, blank=True)
    thumbnail_url = models.URLField(blank=True)
    recording_url = models.URLField(blank=True)
    auto_save_to_library = models.BooleanField(default=True)
    quality_label = models.CharField(max_length=40, blank=True)
    is_featured = models.BooleanField(default=False)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.SCHEDULED)
    scheduled_for = models.DateTimeField()
    schedule_type = models.CharField(
        max_length=24,
        choices=ScheduleType.choices,
        default=ScheduleType.LIVE_BROADCAST,
    )
    speaker_name = models.CharField(max_length=150, blank=True)
    scripture_reference = models.CharField(max_length=120, blank=True)
    schedule_timezone = models.CharField(max_length=64, default="Africa/Kampala")
    started_at = models.DateTimeField(null=True, blank=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    viewer_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-status", "scheduled_for"]

    def __str__(self):
        return self.title


class LiveStreamChatMessage(models.Model):
    stream = models.ForeignKey(LiveStream, on_delete=models.CASCADE, related_name="chat_messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="live_chat_messages")
    message = models.TextField(max_length=500)
    is_host = models.BooleanField(default=False)
    is_moderator = models.BooleanField(default=False)
    is_pinned = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return f"{self.author}: {self.message[:60]}"


class LiveStreamViewer(models.Model):
    stream = models.ForeignKey(LiveStream, on_delete=models.CASCADE, related_name="live_viewers")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="live_stream_sessions")
    session_id = models.CharField(max_length=120, db_index=True)
    joined_at = models.DateTimeField(auto_now_add=True)
    last_seen_at = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        unique_together = ("stream", "session_id")
        ordering = ["-last_seen_at"]

    def __str__(self):
        return f"{self.stream.title} - {self.session_id}"


class ChurchEvent(models.Model):
    class EventType(models.TextChoices):
        SERVICE = "service", "Service"
        BIBLE_STUDY = "bible_study", "Bible study"
        PRAYER = "prayer", "Prayer"
        WORSHIP = "worship", "Worship"
        OUTREACH = "outreach", "Outreach"
        OTHER = "other", "Other"

    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="events")
    title = models.CharField(max_length=180)
    description = models.TextField(blank=True)
    event_type = models.CharField(max_length=20, choices=EventType.choices, default=EventType.SERVICE)
    starts_at = models.DateTimeField()
    ends_at = models.DateTimeField(null=True, blank=True)
    location = models.CharField(max_length=180, blank=True)
    stream = models.ForeignKey(LiveStream, on_delete=models.SET_NULL, related_name="events", null=True, blank=True)
    is_featured = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["starts_at"]

    def __str__(self):
        return self.title


class PrayerRequest(models.Model):
    class Tag(models.TextChoices):
        HEALING = "healing", "Healing"
        GUIDANCE = "guidance", "Guidance"
        FAMILY = "family", "Family"
        FINANCES = "finances", "Finances"
        PRAISE = "praise", "Praise"
        OTHER = "other", "Other"

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="prayer_requests")
    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="prayer_requests", null=True, blank=True)
    body = models.TextField(max_length=2000)
    tag = models.CharField(max_length=20, choices=Tag.choices, default=Tag.OTHER)
    is_anonymous = models.BooleanField(default=False)
    is_public = models.BooleanField(default=True)
    prayed_by = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="prayed_requests")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.body[:80]


class PrayerComment(models.Model):
    prayer = models.ForeignKey(PrayerRequest, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="prayer_comments")
    body = models.TextField(max_length=1000)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]

    def __str__(self):
        return self.body[:80]


class CommunityPost(models.Model):
    class Category(models.TextChoices):
        TESTIMONY = "testimony", "Testimony"
        PRAYER = "prayer", "Prayer"
        REFLECTION = "reflection", "Reflection"
        DISCUSSION = "discussion", "Discussion"

    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="community_posts")
    church = models.ForeignKey(Church, on_delete=models.SET_NULL, related_name="community_posts", null=True, blank=True)
    category = models.CharField(max_length=12, choices=Category.choices)
    title = models.CharField(max_length=220, blank=True)
    content = models.TextField(max_length=5000)
    scripture_reference = models.CharField(max_length=120, blank=True)
    scripture_text = models.TextField(blank=True)
    image_url = models.URLField(blank=True)
    audio_url = models.URLField(blank=True)
    audio_snippet_title = models.CharField(max_length=180, blank=True)
    audio_snippet_duration = models.CharField(max_length=20, blank=True)
    tags = models.JSONField(default=list, blank=True)
    is_anonymous = models.BooleanField(default=False)
    amen_by = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="amened_community_posts")
    prayed_by = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="prayed_community_posts")
    glory_by = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="gloried_community_posts")
    bookmarked_by = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="bookmarked_community_posts")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return self.title or self.content[:80]


class CommunityComment(models.Model):
    post = models.ForeignKey(CommunityPost, on_delete=models.CASCADE, related_name="comments")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="community_comments")
    content = models.TextField(max_length=1000)
    amen_by = models.ManyToManyField(settings.AUTH_USER_MODEL, blank=True, related_name="amened_community_comments")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]


class FeedbackSubmission(models.Model):
    class Category(models.TextChoices):
        BUG = "bug", "Bug report"
        SUGGESTION = "suggestion", "Suggestion"
        OTHER = "other", "Other"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        related_name="feedback_submissions",
        null=True,
        blank=True,
    )
    category = models.CharField(max_length=12, choices=Category.choices)
    message = models.TextField(max_length=3000)
    contact_email = models.EmailField(blank=True)
    page_path = models.CharField(max_length=300, blank=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at"]


class GivingFund(models.Model):
    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="giving_funds")
    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    goal_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    is_active = models.BooleanField(default=True)
    sort_order = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["sort_order", "name"]
        constraints = [models.UniqueConstraint(fields=["church", "name"], name="unique_giving_fund_name_per_church")]

    def __str__(self):
        return f"{self.church}: {self.name}"


class Donation(models.Model):
    class Frequency(models.TextChoices):
        ONE_TIME = "one_time", "One time"
        MONTHLY = "monthly", "Monthly"

    class Status(models.TextChoices):
        PLEDGED = "pledged", "Pledged"
        PENDING = "pending", "Pending"
        COMPLETED = "completed", "Completed"
        FAILED = "failed", "Failed"
        REFUNDED = "refunded", "Refunded"

    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="donations")
    fund = models.ForeignKey(GivingFund, on_delete=models.PROTECT, related_name="donations")
    donor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, related_name="donations", null=True, blank=True)
    donor_name = models.CharField(max_length=160, blank=True)
    donor_email = models.EmailField(blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="USD")
    frequency = models.CharField(max_length=12, choices=Frequency.choices, default=Frequency.ONE_TIME)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.PLEDGED)
    payment_reference = models.CharField(max_length=120, blank=True)
    is_anonymous = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.amount} {self.currency} to {self.fund}"


class PayoutAccount(models.Model):
    class AccountType(models.TextChoices):
        BANK = "bank", "Bank account"
        MOBILE_MONEY = "mobile_money", "Mobile money"

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="payout_accounts")
    label = models.CharField(max_length=80)
    account_type = models.CharField(max_length=16, choices=AccountType.choices)
    currency = models.CharField(max_length=3, default="UGX")
    account_holder = models.CharField(max_length=160)
    provider = models.CharField(max_length=120, help_text="Bank name or mobile money network")
    account_number = models.CharField(max_length=64, blank=True)
    routing_or_swift = models.CharField(max_length=32, blank=True)
    phone_number = models.CharField(max_length=24, blank=True)
    is_primary = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_primary", "created_at"]

    def __str__(self):
        return f"{self.label} ({self.owner_id})"


class PaymentGatewayCheckout(models.Model):
    class Provider(models.TextChoices):
        SANDBOX = "sandbox", "Sandbox"
        STRIPE = "stripe", "Stripe"
        PAYPAL = "paypal", "PayPal"
        MPESA = "mpesa", "M-Pesa"

    class Status(models.TextChoices):
        CREATED = "created", "Created"
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"
        EXPIRED = "expired", "Expired"
        CANCELLED = "cancelled", "Cancelled"
        FAILED = "failed", "Failed"

    donation = models.OneToOneField(Donation, on_delete=models.CASCADE, related_name="checkout")
    provider = models.CharField(max_length=20, choices=Provider.choices, default=Provider.SANDBOX)
    gateway_reference = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    checkout_url = models.URLField(blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.CREATED)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.provider} checkout {self.gateway_reference}"


class WorshipSong(models.Model):
    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="worship_songs")
    title = models.CharField(max_length=180)
    author = models.CharField(max_length=160, blank=True)
    key = models.CharField(max_length=12, blank=True)
    copyright_info = models.CharField(max_length=240, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["title"]

    def __str__(self):
        return self.title


class WorshipSlide(models.Model):
    song = models.ForeignKey(WorshipSong, on_delete=models.CASCADE, related_name="slides")
    order = models.PositiveSmallIntegerField(default=1)
    text = models.TextField()

    class Meta:
        ordering = ["order", "id"]
        constraints = [models.UniqueConstraint(fields=["song", "order"], name="unique_worship_slide_order_per_song")]

    def __str__(self):
        return f"{self.song} slide {self.order}"


class AudioSpace(models.Model):
    host = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="audio_spaces")
    room_name = models.CharField(max_length=180, unique=True)
    title = models.CharField(max_length=220)
    topic = models.CharField(max_length=280, blank=True)
    ministry_name = models.CharField(max_length=180, blank=True)
    started_at = models.DateTimeField(auto_now_add=True)
    ended_at = models.DateTimeField(null=True, blank=True)
    is_live = models.BooleanField(default=True)

    class Meta:
        ordering = ["-started_at"]

    def __str__(self):
        return self.title


class AudioSpaceParticipant(models.Model):
    class Role(models.TextChoices):
        SPEAKER = "speaker", "Speaker"
        COHOST = "cohost", "Co-host"

    audio_space = models.ForeignKey(AudioSpace, on_delete=models.CASCADE, related_name="participants")
    identity = models.CharField(max_length=180)
    display_name = models.CharField(max_length=180, blank=True)
    role = models.CharField(max_length=16, choices=Role.choices)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("audio_space", "identity"), name="unique_audio_space_participant_identity"),
        ]


class SavedSermon(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="saved_sermons")
    sermon = models.ForeignKey(Sermon, on_delete=models.CASCADE, related_name="saved_by")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=["user", "sermon"], name="unique_saved_sermon")]


class WatchProgress(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="watch_progress")
    sermon = models.ForeignKey(Sermon, on_delete=models.CASCADE, related_name="watch_progress")
    position_seconds = models.PositiveIntegerField(default=0)
    completed = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        constraints = [models.UniqueConstraint(fields=["user", "sermon"], name="unique_watch_progress")]


class PlaybackSession(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="playback_sessions")
    sermon = models.ForeignKey(Sermon, on_delete=models.CASCADE, related_name="playback_sessions")
    session_id = models.UUIDField()
    last_position_seconds = models.PositiveIntegerField(default=0)
    qualified_watch_seconds = models.PositiveIntegerField(default=0)
    is_qualified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    last_heartbeat_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=("user", "sermon", "session_id"),
                name="unique_playback_session_per_user_sermon",
            ),
        ]


class PlaybackEvent(models.Model):
    session = models.ForeignKey(PlaybackSession, on_delete=models.CASCADE, related_name="events")
    event_id = models.UUIDField(unique=True)
    position_seconds = models.PositiveIntegerField()
    accepted_watch_seconds = models.PositiveSmallIntegerField(default=0)
    received_at = models.DateTimeField(auto_now_add=True, db_index=True)


class DiscoveryImpression(models.Model):
    sermon = models.ForeignKey(Sermon, on_delete=models.CASCADE, related_name="discovery_impressions")
    church = models.ForeignKey(Church, on_delete=models.CASCADE, related_name="discovery_impressions")
    viewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="discovery_impressions",
    )
    surface = models.CharField(max_length=16)
    config_version = models.CharField(max_length=32)
    follower_count = models.PositiveIntegerField(default=0)
    is_fairness_slot = models.BooleanField(default=False)
    is_fairness_filled = models.BooleanField(default=False)
    cold_start_prior_applied = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        indexes = [
            models.Index(fields=("created_at", "surface"), name="disc_impr_week_surface_idx"),
            models.Index(fields=("viewer", "church", "created_at"), name="disc_impr_repeat_idx"),
        ]
