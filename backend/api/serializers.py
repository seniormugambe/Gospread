import json
import re
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.validators import URLValidator
from django.db import transaction
from django.utils import timezone
from django.utils.text import slugify
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer, TokenRefreshSerializer
from . import onboarding
from .models import (
    AudioSpace, Church, ChurchEvent, CommunityComment, CommunityPost, Donation, FeedbackSubmission, GivingFund,
    LiveStream, LiveStreamChatMessage, PayoutAccount, PrayerComment, PrayerRequest, PaymentGatewayCheckout,
    NotificationPreference,
    SavedSermon, Scripture, Sermon, SermonShort, User, WatchProgress, WorshipSlide,
    VerificationApplication, VerificationStatusHistory, WorshipSong,
)


MAX_IMAGE_BYTES = 5 * 1024 * 1024
ALLOWED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".gif"}


def store_image_upload(serializer, uploaded_file, prefix):
    """Save an uploaded image and return its absolute URL."""
    extension = Path(uploaded_file.name).suffix.lower() or ".jpg"
    uploaded_file.seek(0)
    saved_name = default_storage.save(f"uploads/{prefix}/{uuid4().hex}{extension}", uploaded_file)
    url = default_storage.url(saved_name)
    request = serializer.context.get("request")
    return request.build_absolute_uri(url) if request is not None else url


def validate_image_upload(value):
    if Path(value.name).suffix.lower() not in ALLOWED_IMAGE_EXTENSIONS or not (value.content_type or "").startswith("image/"):
        raise serializers.ValidationError("Upload a JPG, PNG, WebP or GIF image.")
    if value.size > MAX_IMAGE_BYTES:
        raise serializers.ValidationError("Images must be 5 MB or smaller.")
    return value


class UserSerializer(serializers.ModelSerializer):
    church_name = serializers.SerializerMethodField()
    church_name_update = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=180)
    creator_type = serializers.SerializerMethodField()
    onboarding_completed = serializers.SerializerMethodField()
    onboarding_track = serializers.SerializerMethodField()
    email_verified = serializers.SerializerMethodField()
    avatar = serializers.FileField(write_only=True, required=False, allow_empty_file=False)

    class Meta:
        model = User
        fields = (
            "id", "email", "username", "first_name", "last_name", "avatar_url", "avatar",
            "bio", "role", "creator_type", "praise_xp", "streak_days", "last_checkin_date",
            "total_study_minutes", "church_name", "church_name_update", "onboarding_completed", "onboarding_track",
            "email_verified",
        )
        read_only_fields = ("id", "email", "praise_xp", "streak_days", "last_checkin_date", "total_study_minutes")

    def validate_avatar(self, value):
        return validate_image_upload(value)

    def update(self, instance, validated_data):
        avatar = validated_data.pop("avatar", None)
        church_name_update = validated_data.pop("church_name_update", None)
        if avatar:
            validated_data["avatar_url"] = store_image_upload(self, avatar, "avatars")
        updated = super().update(instance, validated_data)

        display_name = instance.get_full_name().strip()
        if not display_name or "@" in display_name:
            display_name = "Gospread Member"
        for church in instance.owned_churches.all():
            if church_name_update is not None:
                new_name = church_name_update.strip()
                if new_name:
                    if church.name != new_name:
                        base_slug = slugify(new_name) or "church"
                        next_slug = base_slug
                        suffix = 1
                        while Church.objects.filter(slug=next_slug).exclude(pk=church.pk).exists():
                            suffix += 1
                            next_slug = f"{base_slug}-{suffix}"
                        church.slug = next_slug
                    church.name = new_name
                    church.save(update_fields=("name", "slug"))
            Sermon.objects.filter(church=church).update(speaker=display_name)
            SermonShort.objects.filter(church=church).update(speaker=display_name)
            LiveStream.objects.filter(created_by=instance, church=church).update(speaker_name=display_name)
            LiveStream.objects.filter(created_by=instance).exclude(church=church).update(speaker_name=display_name)
            Donation.objects.filter(donor=instance, church=church).update(donor_name=display_name)
        AudioSpace.objects.filter(host=instance).update(
            ministry_name=(
                instance.owned_churches.order_by("created_at").values_list("name", flat=True).first()
                or display_name
            )
        )
        Donation.objects.filter(donor=instance).update(donor_name=display_name)
        return updated

    def get_church_name(self, user):
        church = user.owned_churches.order_by("created_at").first() or user.followed_churches.order_by("name").first()
        return church.name if church else None

    def get_onboarding_completed(self, user):
        return hasattr(user, "onboarding")

    def get_onboarding_track(self, user):
        return user.onboarding.track if hasattr(user, "onboarding") else None

    def get_email_verified(self, user):
        return user.email_verified_at is not None

    def get_creator_type(self, user):
        return {User.Role.PASTOR: "church", User.Role.ARTISTE: "artiste", User.Role.CREATOR: "creator"}.get(user.role)


class NotificationPreferenceSerializer(serializers.ModelSerializer):
    class Meta:
        model = NotificationPreference
        fields = (
            "live_broadcast_alerts",
            "daily_rhema_alerts",
            "morning_reminder_time",
            "prayer_update_alerts",
            "social_activity_alerts",
            "giving_receipt_emails",
            "weekly_spiritual_digest",
        )


class PublicProfileMediaSerializer(serializers.ModelSerializer):
    church_name = serializers.CharField(source="church.name", read_only=True)
    channel_avatar = serializers.SerializerMethodField()

    class Meta:
        model = Sermon
        fields = (
            "id", "title", "speaker", "church_name", "channel_avatar", "description", "category",
            "kind", "media_url", "thumbnail_url", "duration_seconds", "view_count", "published_at",
        )
        read_only_fields = fields

    def get_channel_avatar(self, sermon):
        return sermon.church.owner.avatar_url or sermon.church.logo_url


class PublicUserProfileSerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    verified = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ("username", "name", "avatar_url", "bio", "role", "verified", "media")
        read_only_fields = fields

    def get_name(self, user):
        return user.get_full_name() or user.username

    def get_verified(self, user):
        application = getattr(user, "verification_application", None)
        profile = getattr(user, "onboarding", None)
        return bool(
            application
            and profile
            and application.track == profile.track
            and application.status == VerificationApplication.Status.VERIFIED
        )

    def get_media(self, user):
        sermons = Sermon.objects.filter(
            church__owner=user,
            is_published=True,
            visibility="public",
            kind__in=(Sermon.Kind.VIDEO, Sermon.Kind.AUDIO),
        ).exclude(media_url="").select_related("church").order_by("-published_at", "-created_at")[:20]
        return PublicProfileMediaSerializer(sermons, many=True, context=self.context).data


class VerificationStatusHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = VerificationStatusHistory
        fields = ("status", "reason", "created_at")
        read_only_fields = fields


class VerificationApplicationSerializer(serializers.ModelSerializer):
    official_profile_url = serializers.URLField(
        required=False,
        allow_blank=True,
        validators=[URLValidator(schemes=("http", "https"))],
    )
    evidence_urls = serializers.ListField(
        child=serializers.URLField(validators=[URLValidator(schemes=("http", "https"))]),
        required=False,
        allow_empty=True,
        max_length=5,
    )
    evidence_notes = serializers.CharField(required=False, allow_blank=True, max_length=2000)
    authorization_confirmed = serializers.BooleanField(write_only=True)
    privacy_notice_acknowledged = serializers.BooleanField(write_only=True)
    status_history = VerificationStatusHistorySerializer(many=True, read_only=True)

    class Meta:
        model = VerificationApplication
        fields = (
            "track", "status", "official_profile_url", "evidence_urls", "evidence_notes",
            "authorization_confirmed", "privacy_notice_acknowledged", "decision_reason",
            "appeal_reason", "appeal_evidence_urls", "appealed_at", "submitted_at",
            "updated_at", "reviewed_at", "status_history",
        )
        read_only_fields = (
            "status", "decision_reason", "appeal_reason", "appeal_evidence_urls", "appealed_at",
            "submitted_at", "updated_at", "reviewed_at", "status_history",
        )

    def validate(self, attrs):
        request = self.context["request"]
        user = request.user
        track = attrs.get("track", getattr(self.instance, "track", None))
        profile = getattr(user, "onboarding", None)
        errors = {}
        if user.email_verified_at is None:
            errors["email"] = "Verify your email address before applying."
        if profile is None or profile.track != track:
            errors["track"] = "Complete onboarding for this account category before applying."
        if not attrs.get("authorization_confirmed"):
            errors["authorization_confirmed"] = "Confirm that you control or are authorized to represent this profile."
        if not attrs.get("privacy_notice_acknowledged"):
            errors["privacy_notice_acknowledged"] = "Acknowledge the verification evidence privacy notice."

        official_url = attrs.get("official_profile_url", getattr(self.instance, "official_profile_url", ""))
        evidence_urls = attrs.get("evidence_urls", getattr(self.instance, "evidence_urls", []))
        evidence_notes = attrs.get("evidence_notes", getattr(self.instance, "evidence_notes", ""))
        if not official_url and not evidence_urls and not evidence_notes.strip():
            errors["evidence_notes"] = "Provide an official profile link, supporting link, or evidence note."
        if errors:
            raise serializers.ValidationError(errors)
        return attrs


class VerificationAppealSerializer(serializers.Serializer):
    reason = serializers.CharField(max_length=2000, trim_whitespace=True)
    evidence_urls = serializers.ListField(
        child=serializers.URLField(validators=[URLValidator(schemes=("http", "https"))]),
        required=False,
        allow_empty=True,
        max_length=5,
    )

    def validate_reason(self, value):
        if not value:
            raise serializers.ValidationError("Explain why you are appealing this decision.")
        return value

class OnboardingSerializer(serializers.Serializer):
    track = serializers.ChoiceField(choices=list(onboarding.QUESTIONS))
    answers = serializers.JSONField()

    def validate(self, attrs):
        cleaned, errors = onboarding.validate_answers(attrs["track"], attrs["answers"])
        if errors:
            raise serializers.ValidationError({"answers": errors})
        attrs["answers"] = cleaned
        return attrs


def _validate_timezone_name(value):
    try:
        ZoneInfo(value)
    except (ValueError, ZoneInfoNotFoundError) as error:
        raise serializers.ValidationError("Choose a valid IANA timezone.") from error
    return value


class GospreadTokenSerializer(TokenObtainPairSerializer):
    def validate(self, attrs):
        attrs[self.username_field] = attrs[self.username_field].strip().lower()
        data = super().validate(attrs)
        data["user"] = UserSerializer(self.user).data
        return data


class GospreadTokenRefreshSerializer(TokenRefreshSerializer):
    def validate(self, attrs):
        try:
            return super().validate(attrs)
        except User.DoesNotExist as error:
            raise AuthenticationFailed("No active account found for the given token.") from error


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True)
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        validate_password(value, self.context["request"].user)
        return value


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        return value.strip().lower()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8)

    def validate(self, attrs):
        try:
            user_id = urlsafe_base64_decode(attrs["uid"]).decode()
            user = User._default_manager.get(pk=user_id)
        except (UnicodeDecodeError, TypeError, ValueError, User.DoesNotExist) as error:
            raise serializers.ValidationError(
                {"token": "This password reset link is invalid or has expired."}
            ) from error

        if not default_token_generator.check_token(user, attrs["token"]):
            raise serializers.ValidationError(
                {"token": "This password reset link is invalid or has expired."}
            )

        try:
            validate_password(attrs["new_password"], user)
        except DjangoValidationError as error:
            raise serializers.ValidationError({"new_password": error.messages}) from error

        attrs["user"] = user
        return attrs


class ScriptureSerializer(serializers.ModelSerializer):
    class Meta:
        model = Scripture
        fields = ("id", "reference", "text", "translation")


class SignupSerializer(serializers.ModelSerializer):
    name = serializers.CharField(write_only=True)
    church_name = serializers.CharField(write_only=True, required=False, allow_blank=True)
    password = serializers.CharField(write_only=True, min_length=8)
    role = serializers.ChoiceField(choices=User.Role.choices, default=User.Role.BELIEVER, required=False)
    church_id = serializers.PrimaryKeyRelatedField(source="joined_church", queryset=Church.objects.all(), write_only=True, required=False, allow_null=True)

    class Meta:
        model = User
        fields = ("id", "email", "password", "name", "church_name", "church_id", "role")
        read_only_fields = ("id",)

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError(
                "An account with this email already exists. Please sign in instead."
            )
        return email

    def validate(self, attrs):
        attrs["email"] = attrs["email"].strip().lower()
        return attrs

    def validate_password(self, value):
        from django.contrib.auth.password_validation import validate_password
        validate_password(value)
        return value

    @transaction.atomic
    def create(self, validated_data):
        name = validated_data.pop("name").strip()
        church_name = validated_data.pop("church_name", "").strip()
        joined_church = validated_data.pop("joined_church", None)
        password = validated_data.pop("password")
        role = validated_data.pop("role", User.Role.BELIEVER)
        if church_name and role == User.Role.BELIEVER:
            role = User.Role.PASTOR
        parts = name.split(maxsplit=1)
        email = validated_data["email"].lower()
        username_base = slugify(email.split("@", 1)[0]) or "member"
        username = username_base
        suffix = 1
        while User.objects.filter(username=username).exists():
            suffix += 1
            username = f"{username_base}-{suffix}"
        user = User(
            username=username,
            first_name=parts[0],
            last_name=parts[1] if len(parts) > 1 else "",
            role=role,
            **validated_data,
        )
        user.set_password(password)
        user.save()
        if role == User.Role.PASTOR and church_name:
            base_slug = slugify(church_name) or "church"
            slug = base_slug
            suffix = 1
            while Church.objects.filter(slug=slug).exists():
                suffix += 1
                slug = f"{base_slug}-{suffix}"
            Church.objects.create(name=church_name, slug=slug, owner=user)
        if joined_church:
            joined_church.followers.add(user)
        return user


class ChurchSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True)
    verified = serializers.SerializerMethodField()
    follower_count = serializers.IntegerField(source="followers.count", read_only=True)
    owner_name = serializers.CharField(source="owner.get_full_name", read_only=True)
    sermon_count = serializers.IntegerField(source="sermons.count", read_only=True)
    head_pastor = serializers.SerializerMethodField()
    top_stars = serializers.SerializerMethodField()
    media = serializers.SerializerMethodField()
    schedule = serializers.SerializerMethodField()

    class Meta:
        model = Church
        fields = (
            "id", "name", "slug", "description", "location", "logo_url", "cover_image_url",
            "denomination", "ministry_focus", "phone", "email", "website", "is_featured", "verified",
            "owner", "owner_name", "follower_count", "sermon_count", "head_pastor",
            "top_stars", "media", "schedule", "created_at",
        )
        read_only_fields = ("id", "owner", "created_at")

    def create(self, validated_data):
        slug_value = validated_data.get("slug")
        if not slug_value:
            base_slug = slugify(validated_data.get("name", "church")) or "church"
            slug_value = base_slug
            suffix = 1
            while Church.objects.filter(slug=slug_value).exists():
                suffix += 1
                slug_value = f"{base_slug}-{suffix}"
            validated_data["slug"] = slug_value
        return super().create(validated_data)

    def get_head_pastor(self, church):
        owner = church.owner
        return {
            "id": owner.id,
            "name": owner.get_full_name() or owner.username,
            "title": "Head Pastor",
            "avatar_url": owner.avatar_url,
        }

    def get_verified(self, church):
        application = getattr(church.owner, "verification_application", None)
        profile = getattr(church.owner, "onboarding", None)
        return bool(
            application
            and profile
            and profile.track == VerificationApplication.Track.MINISTRY
            and application.track == VerificationApplication.Track.MINISTRY
            and application.status == VerificationApplication.Status.VERIFIED
        )

    def get_top_stars(self, church):
        stars = [self.get_head_pastor(church)]
        seen = {stars[0]["name"].lower()}
        sermons = church.sermons.filter(is_published=True).order_by("-is_featured", "-view_count", "-published_at", "-created_at")[:8]
        shorts = church.shorts.filter(is_published=True).order_by("-like_count", "-view_count", "-created_at")[:8]

        for person_name in [item.speaker for item in sermons] + [item.speaker for item in shorts]:
            name = person_name.strip()
            key = name.lower()
            if not name or key in seen:
                continue
            stars.append({"id": None, "name": name, "title": "Featured voice", "avatar_url": ""})
            seen.add(key)
            if len(stars) == 6:
                break
        return stars

    def get_media(self, church):
        sermons = church.sermons.filter(is_published=True).order_by("-is_featured", "-published_at", "-created_at")[:4]
        shorts = church.shorts.filter(is_published=True).order_by("-created_at")[:4]
        streams = church.streams.exclude(recording_url="").order_by("-ended_at", "-scheduled_for")[:2]
        media = []

        for sermon in sermons:
            media.append({
                "id": sermon.id,
                "type": sermon.kind,
                "title": sermon.title,
                "speaker": sermon.speaker,
                "description": sermon.description,
                "thumbnail_url": sermon.thumbnail_url,
                "media_url": sermon.media_url,
                "published_at": sermon.published_at,
                "view_count": sermon.view_count,
            })
        for short in shorts:
            media.append({
                "id": short.id,
                "type": "short",
                "title": short.title,
                "speaker": short.speaker,
                "description": short.caption,
                "thumbnail_url": short.thumbnail_url,
                "media_url": short.video_url,
                "published_at": short.created_at,
                "view_count": short.view_count,
            })
        for stream in streams:
            media.append({
                "id": stream.id,
                "type": "replay",
                "title": stream.title,
                "speaker": "",
                "description": stream.description,
                "thumbnail_url": stream.thumbnail_url,
                "media_url": stream.recording_url,
                "published_at": stream.ended_at or stream.scheduled_for,
                "view_count": stream.viewer_count,
            })
        return sorted(media, key=lambda item: item["published_at"] or church.created_at, reverse=True)[:8]

    def get_schedule(self, church):
        events = church.events.select_related("stream").filter(starts_at__gte=timezone.now()).order_by("starts_at")[:8]
        return [{
            "id": event.id,
            "title": event.title,
            "description": event.description,
            "event_type": event.event_type,
            "starts_at": event.starts_at,
            "ends_at": event.ends_at,
            "location": event.location,
            "is_featured": event.is_featured,
            "stream_status": event.stream.status if event.stream else "",
        } for event in events]


class SermonSerializer(serializers.ModelSerializer):
    church_name = serializers.CharField(source="church.name", read_only=True)
    channel_avatar = serializers.SerializerMethodField()
    is_saved = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()
    media_file = serializers.FileField(write_only=True, required=False, allow_empty_file=False)
    thumbnail_file = serializers.FileField(write_only=True, required=False, allow_empty_file=False)

    class Meta:
        model = Sermon
        fields = (
            "id", "church", "church_name", "channel_avatar", "speaker", "title", "description", "category",
            "kind", "media_url", "thumbnail_url", "tags", "scripture_reference", "key_takeaways",
            "visibility", "audience", "duration_seconds", "view_count",
            "is_featured", "published_at", "scheduled_for", "is_published", "created_at", "is_saved", "is_owner",
            "media_file", "thumbnail_file",
        )
        extra_kwargs = {
            "church": {"required": False},
        }
        read_only_fields = ("id", "created_at", "church_name", "is_saved", "is_owner", "view_count")

    def validate(self, attrs):
        attrs = super().validate(attrs)
        scheduled_for = attrs.get("scheduled_for", getattr(self.instance, "scheduled_for", None))
        is_published = attrs.get("is_published", getattr(self.instance, "is_published", False))
        if scheduled_for and scheduled_for <= timezone.now():
            raise serializers.ValidationError({"scheduled_for": "Choose a future publication time."})
        if scheduled_for and is_published:
            raise serializers.ValidationError({"is_published": "A scheduled sermon cannot be published yet."})
        return attrs

    def _store_upload(self, uploaded_file, prefix):
        if not uploaded_file:
            return None
        extension = Path(uploaded_file.name).suffix or ""
        uploaded_file.seek(0)
        saved_name = default_storage.save(f"uploads/{prefix}/{uuid4().hex}{extension}", uploaded_file)
        url = default_storage.url(saved_name)
        request = self.context.get("request")
        if request is not None:
            return request.build_absolute_uri(url)
        return url

    def create(self, validated_data):
        media_file = validated_data.pop("media_file", None)
        thumbnail_file = validated_data.pop("thumbnail_file", None)
        if media_file:
            validated_data["media_url"] = self._store_upload(media_file, "sermons")
        if thumbnail_file:
            validated_data["thumbnail_url"] = self._store_upload(thumbnail_file, "thumbnails")
        return super().create(validated_data)

    def update(self, instance, validated_data):
        media_file = validated_data.pop("media_file", None)
        thumbnail_file = validated_data.pop("thumbnail_file", None)
        if media_file:
            validated_data["media_url"] = self._store_upload(media_file, "sermons")
        if thumbnail_file:
            validated_data["thumbnail_url"] = self._store_upload(thumbnail_file, "thumbnails")
        return super().update(instance, validated_data)

    def get_is_saved(self, obj):
        user = self.context["request"].user
        return user.is_authenticated and obj.saved_by.filter(user=user).exists()

    def get_is_owner(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.church.owner_id == request.user.id)

    def get_channel_avatar(self, obj):
        return obj.church.owner.avatar_url or obj.church.logo_url


class SermonUploadInitSerializer(serializers.Serializer):
    upload_id = serializers.UUIDField()
    file_name = serializers.CharField(max_length=255)
    file_size = serializers.IntegerField(min_value=1, max_value=10 * 1024 * 1024 * 1024)
    metadata = serializers.DictField()


class SermonShortSerializer(serializers.ModelSerializer):
    church_name = serializers.CharField(source="church.name", read_only=True)
    channel_avatar = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()
    video_file = serializers.FileField(write_only=True, required=False, allow_empty_file=False)
    thumbnail_file = serializers.FileField(write_only=True, required=False, allow_empty_file=False)

    def get_is_owner(self, obj):
        request = self.context.get("request")
        return bool(request and request.user.is_authenticated and obj.church.owner_id == request.user.id)

    def get_channel_avatar(self, obj):
        return obj.church.owner.avatar_url or obj.church.logo_url

    class Meta:
        model = SermonShort
        fields = (
            "id", "church", "church_name", "channel_avatar", "sermon", "title", "speaker", "caption",
            "video_url", "thumbnail_url", "duration_seconds", "crop_x", "crop_y", "like_count", "comment_count",
            "view_count", "is_published", "created_at", "is_owner", "video_file", "thumbnail_file",
        )
        read_only_fields = ("id", "created_at", "church_name", "is_owner", "like_count", "comment_count", "view_count")
        extra_kwargs = {
            "church": {"required": False},
            "speaker": {"required": False},
            "thumbnail_url": {"required": False},
        }

    def validate(self, attrs):
        if self.instance is None and not (attrs.get("video_file") or attrs.get("video_url")):
            raise serializers.ValidationError({"video_file": "A video file is required."})
        return attrs

    def _store_upload(self, uploaded_file, prefix):
        if not uploaded_file:
            return None
        extension = Path(uploaded_file.name).suffix or ""
        saved_name = default_storage.save(f"uploads/{prefix}/{uuid4().hex}{extension}", uploaded_file)
        url = default_storage.url(saved_name)
        request = self.context.get("request")
        if request is not None:
            return request.build_absolute_uri(url)
        return url

    def create(self, validated_data):
        video_file = validated_data.pop("video_file", None)
        thumbnail_file = validated_data.pop("thumbnail_file", None)
        if video_file:
            validated_data["video_url"] = self._store_upload(video_file, "shorts")
        if thumbnail_file:
            validated_data["thumbnail_url"] = self._store_upload(thumbnail_file, "thumbnails")
        return super().create(validated_data)

    def update(self, instance, validated_data):
        video_file = validated_data.pop("video_file", None)
        thumbnail_file = validated_data.pop("thumbnail_file", None)
        if video_file:
            validated_data["video_url"] = self._store_upload(video_file, "shorts")
        if thumbnail_file:
            validated_data["thumbnail_url"] = self._store_upload(thumbnail_file, "thumbnails")
        return super().update(instance, validated_data)

    def validate_duration_seconds(self, value):
        if value > 60:
            raise serializers.ValidationError("Gospel Nuggets must be 60 seconds or less.")
        return value


class LiveStreamSerializer(serializers.ModelSerializer):
    church_name = serializers.CharField(source="church.name", read_only=True)
    channel_avatar = serializers.SerializerMethodField()
    host_name = serializers.SerializerMethodField()
    is_owner = serializers.SerializerMethodField()

    class Meta:
        model = LiveStream
        fields = (
            "id", "church", "church_name", "channel_avatar", "created_by", "host_name", "is_owner", "title", "description",
            "stream_type", "playback_url", "thumbnail_url", "recording_url", "auto_save_to_library",
            "quality_label", "is_featured", "status", "scheduled_for", "schedule_type",
            "speaker_name", "scripture_reference", "schedule_timezone", "started_at", "ended_at",
            "viewer_count", "created_at",
        )
        read_only_fields = ("id", "created_by", "host_name", "viewer_count", "created_at")
        extra_kwargs = {"church": {"required": False, "allow_null": True}}

    def get_host_name(self, obj):
        if obj.created_by:
            return obj.created_by.get_full_name() or obj.created_by.username
        return obj.church.owner.get_full_name() or obj.church.owner.username if obj.church else "Gospread Creator"

    def get_is_owner(self, obj):
        request = self.context.get("request")
        owner_id = obj.created_by_id or (obj.church.owner_id if obj.church else None)
        return bool(request and request.user.is_authenticated and owner_id == request.user.id)

    def get_channel_avatar(self, obj):
        if obj.created_by and obj.created_by.avatar_url:
            return obj.created_by.avatar_url
        if obj.church:
            return obj.church.owner.avatar_url or obj.church.logo_url
        return ""

    def validate_schedule_timezone(self, value):
        return _validate_timezone_name(value)


class LiveStreamScheduleSerializer(serializers.ModelSerializer):
    thumbnail_file = serializers.FileField(
        write_only=True,
        required=False,
        allow_empty_file=False,
        validators=[validate_image_upload],
    )

    class Meta:
        model = LiveStream
        fields = (
            "title",
            "description",
            "scheduled_for",
            "schedule_type",
            "speaker_name",
            "scripture_reference",
            "schedule_timezone",
            "thumbnail_file",
            "thumbnail_url",
        )
        read_only_fields = ("thumbnail_url",)

    def validate_schedule_timezone(self, value):
        return _validate_timezone_name(value)

    def create(self, validated_data):
        thumbnail_file = validated_data.pop("thumbnail_file", None)
        if thumbnail_file:
            validated_data["thumbnail_url"] = store_image_upload(self, thumbnail_file, "schedule-images")
        return super().create(validated_data)

    def update(self, instance, validated_data):
        thumbnail_file = validated_data.pop("thumbnail_file", None)
        if thumbnail_file:
            validated_data["thumbnail_url"] = store_image_upload(self, thumbnail_file, "schedule-images")
        return super().update(instance, validated_data)


class LiveStreamChatMessageSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    author_avatar = serializers.SerializerMethodField()
    stream_id = serializers.IntegerField(source="stream.id", read_only=True)

    class Meta:
        model = LiveStreamChatMessage
        fields = ("id", "stream_id", "author_name", "author_avatar", "message", "is_host", "is_moderator", "is_pinned", "created_at")
        read_only_fields = ("id", "stream_id", "author_name", "author_avatar", "is_host", "is_moderator", "is_pinned", "created_at")

    def get_author_name(self, obj):
        return obj.author.get_full_name() or obj.author.username

    def get_author_avatar(self, obj):
        return obj.author.avatar_url or "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"


class ChurchEventSerializer(serializers.ModelSerializer):
    church_name = serializers.CharField(source="church.name", read_only=True)

    class Meta:
        model = ChurchEvent
        fields = "__all__"
        read_only_fields = ("id", "created_at")


class PrayerCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()

    class Meta:
        model = PrayerComment
        fields = ("id", "prayer", "author_name", "body", "created_at")
        read_only_fields = ("id", "prayer", "author_name", "created_at")

    def get_author_name(self, obj):
        return obj.author.get_full_name() or obj.author.username


class PrayerRequestSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    prayed_count = serializers.IntegerField(source="prayed_by.count", read_only=True)
    comment_count = serializers.IntegerField(source="comments.count", read_only=True)
    comments = PrayerCommentSerializer(many=True, read_only=True)
    has_prayed = serializers.SerializerMethodField()

    class Meta:
        model = PrayerRequest
        fields = (
            "id", "author_name", "church", "body", "tag", "is_anonymous", "is_public",
            "prayed_count", "comment_count", "comments", "has_prayed", "created_at",
        )
        read_only_fields = ("id", "author_name", "prayed_count", "comment_count", "comments", "has_prayed", "created_at")

    def get_author_name(self, obj):
        return "Anonymous" if obj.is_anonymous else (obj.author.get_full_name() or obj.author.username)

    def get_has_prayed(self, obj):
        user = self.context["request"].user
        return user.is_authenticated and obj.prayed_by.filter(id=user.id).exists()


class CommunityCommentSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    author_handle = serializers.CharField(source="author.username", read_only=True)
    author_avatar = serializers.CharField(source="author.avatar_url", read_only=True)
    author_role = serializers.CharField(source="author.get_role_display", read_only=True)
    amens_count = serializers.IntegerField(source="amen_by.count", read_only=True)
    has_amened = serializers.SerializerMethodField()

    class Meta:
        model = CommunityComment
        fields = ("id", "author_name", "author_handle", "author_avatar", "author_role", "content", "created_at", "amens_count", "has_amened")
        read_only_fields = ("id", "author_name", "author_handle", "author_avatar", "author_role", "created_at", "amens_count", "has_amened")

    def get_author_name(self, obj):
        return obj.author.get_full_name() or obj.author.username

    def get_has_amened(self, obj):
        user = self.context["request"].user
        return user.is_authenticated and obj.amen_by.filter(id=user.id).exists()


class FeedbackSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = FeedbackSubmission
        fields = ("id", "category", "message", "contact_email", "page_path", "created_at")
        read_only_fields = ("id", "created_at")


class CommunityPostSerializer(serializers.ModelSerializer):
    author_name = serializers.SerializerMethodField()
    author_handle = serializers.SerializerMethodField()
    author_avatar = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()
    author_church = serializers.SerializerMethodField()
    amens_count = serializers.IntegerField(source="amen_by.count", read_only=True)
    prayers_count = serializers.IntegerField(source="prayed_by.count", read_only=True)
    glory_count = serializers.IntegerField(source="glory_by.count", read_only=True)
    comments = CommunityCommentSerializer(many=True, read_only=True)
    shares_count = serializers.IntegerField(read_only=True, default=0)
    has_amened = serializers.SerializerMethodField()
    has_prayed = serializers.SerializerMethodField()
    has_glory = serializers.SerializerMethodField()
    has_bookmarked = serializers.SerializerMethodField()
    image = serializers.FileField(write_only=True, required=False, allow_empty_file=False)

    class Meta:
        model = CommunityPost
        fields = ("id", "author_name", "author_handle", "author_avatar", "author_role", "author_church", "category", "title", "content", "scripture_reference", "scripture_text", "image_url", "image", "audio_url", "audio_snippet_title", "audio_snippet_duration", "created_at", "amens_count", "prayers_count", "glory_count", "shares_count", "comments", "is_anonymous", "has_amened", "has_prayed", "has_glory", "has_bookmarked", "tags")
        read_only_fields = ("id", "author_name", "author_handle", "author_avatar", "author_role", "author_church", "created_at", "amens_count", "prayers_count", "glory_count", "shares_count", "comments", "has_amened", "has_prayed", "has_glory", "has_bookmarked")

    def validate_image(self, value):
        return validate_image_upload(value)

    def validate_tags(self, value):
        # Multipart submissions deliver the JSON list as a string.
        if isinstance(value, str):
            try:
                value = json.loads(value)
            except ValueError:
                raise serializers.ValidationError("Tags must be a JSON list.")
        if not isinstance(value, list):
            raise serializers.ValidationError("Tags must be a list.")
        return [str(tag)[:50] for tag in value][:20]

    def create(self, validated_data):
        image = validated_data.pop("image", None)
        if image:
            validated_data["image_url"] = store_image_upload(self, image, "community")
        return super().create(validated_data)

    def get_author_name(self, obj):
        return "Kingdom Intercessor" if obj.is_anonymous else (obj.author.get_full_name() or obj.author.username)

    def get_author_handle(self, obj):
        return "" if obj.is_anonymous else obj.author.username

    def get_author_avatar(self, obj):
        return "" if obj.is_anonymous else obj.author.avatar_url

    def get_author_role(self, obj):
        return "Anonymous" if obj.is_anonymous else obj.author.get_role_display()

    def get_author_church(self, obj):
        return obj.church.name if not obj.is_anonymous and obj.church else "Global Fellowship"

    def _has(self, relation, obj):
        user = self.context["request"].user
        return user.is_authenticated and getattr(obj, relation).filter(id=user.id).exists()

    def get_has_amened(self, obj): return self._has("amen_by", obj)
    def get_has_prayed(self, obj): return self._has("prayed_by", obj)
    def get_has_glory(self, obj): return self._has("glory_by", obj)
    def get_has_bookmarked(self, obj): return self._has("bookmarked_by", obj)


class SavedSermonSerializer(serializers.ModelSerializer):
    sermon_detail = SermonSerializer(source="sermon", read_only=True)

    class Meta:
        model = SavedSermon
        fields = ("id", "sermon", "sermon_detail", "created_at")
        read_only_fields = ("id", "created_at")


class WatchProgressSerializer(serializers.ModelSerializer):
    sermon_detail = SermonSerializer(source="sermon", read_only=True)

    class Meta:
        model = WatchProgress
        fields = ("id", "sermon", "sermon_detail", "position_seconds", "completed", "updated_at")
        read_only_fields = ("id", "updated_at")


class PlaybackHeartbeatSerializer(serializers.Serializer):
    event_id = serializers.UUIDField()
    session_id = serializers.UUIDField()
    position_seconds = serializers.IntegerField(min_value=0, max_value=86400)

    def validate_position_seconds(self, value):
        duration = self.context["sermon"].duration_seconds
        if duration and value > duration:
            raise serializers.ValidationError("Position cannot exceed the media duration.")
        return value


class GivingFundSerializer(serializers.ModelSerializer):
    church_name = serializers.CharField(source="church.name", read_only=True)
    raised_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    donor_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = GivingFund
        fields = (
            "id", "church", "church_name", "name", "description", "goal_amount",
            "raised_amount", "donor_count", "is_active", "sort_order", "created_at",
        )
        read_only_fields = ("id", "created_at")


class DonationSerializer(serializers.ModelSerializer):
    fund_name = serializers.CharField(source="fund.name", read_only=True)
    church_name = serializers.CharField(source="church.name", read_only=True)
    checkout_reference = serializers.UUIDField(source="checkout.gateway_reference", read_only=True)
    checkout_url = serializers.URLField(source="checkout.checkout_url", read_only=True)

    class Meta:
        model = Donation
        fields = (
            "id", "church", "church_name", "fund", "fund_name", "donor", "donor_name",
            "donor_email", "amount", "currency", "frequency", "status", "payment_reference",
            "checkout_reference", "checkout_url", "is_anonymous", "created_at",
        )
        read_only_fields = ("id", "donor", "status", "payment_reference", "created_at")

    def validate(self, attrs):
        fund = attrs.get("fund")
        church = attrs.get("church")
        if fund and church and fund.church_id != church.id:
            raise serializers.ValidationError("The selected fund must belong to the selected church.")
        return attrs


class PayoutAccountSerializer(serializers.ModelSerializer):
    # Full account numbers are write-only; clients only ever see the last 4 digits.
    account_number = serializers.CharField(write_only=True, required=False, allow_blank=True, max_length=64)
    account_number_masked = serializers.SerializerMethodField()

    class Meta:
        model = PayoutAccount
        fields = (
            "id", "label", "account_type", "currency", "account_holder", "provider",
            "account_number", "account_number_masked", "routing_or_swift", "phone_number",
            "is_primary", "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def get_account_number_masked(self, obj):
        return f"••••{obj.account_number[-4:]}" if obj.account_number else ""

    def validate_currency(self, value):
        return value.strip().upper()

    def validate_phone_number(self, value):
        value = value.strip()
        if value and not re.fullmatch(r"\+?[0-9 ()-]{7,20}", value):
            raise serializers.ValidationError("Enter a valid phone number.")
        return value

    def validate_account_number(self, value):
        value = re.sub(r"[\s-]", "", value)
        if value and not re.fullmatch(r"[A-Za-z0-9]{4,34}", value):
            raise serializers.ValidationError("Enter a valid account number.")
        return value

    def validate(self, attrs):
        account_type = attrs.get("account_type", getattr(self.instance, "account_type", None))
        number = attrs.get("account_number", getattr(self.instance, "account_number", ""))
        phone = attrs.get("phone_number", getattr(self.instance, "phone_number", ""))
        if account_type == PayoutAccount.AccountType.BANK and not number:
            raise serializers.ValidationError({"account_number": "Bank accounts need an account number."})
        if account_type == PayoutAccount.AccountType.MOBILE_MONEY and not phone:
            raise serializers.ValidationError({"phone_number": "Mobile money accounts need a phone number."})
        return attrs


class PaymentGatewayCheckoutSerializer(serializers.ModelSerializer):
    donation = DonationSerializer(read_only=True)

    class Meta:
        model = PaymentGatewayCheckout
        fields = (
            "id", "donation", "provider", "gateway_reference", "checkout_url",
            "status", "metadata", "created_at", "updated_at",
        )
        read_only_fields = fields


class DonationCheckoutSerializer(serializers.Serializer):
    church = serializers.PrimaryKeyRelatedField(queryset=Church.objects.all(), required=False)
    fund = serializers.PrimaryKeyRelatedField(queryset=GivingFund.objects.filter(is_active=True), required=False)
    fund_name = serializers.CharField(max_length=120, required=False, allow_blank=True)
    donor_name = serializers.CharField(max_length=160, required=False, allow_blank=True)
    donor_email = serializers.EmailField(required=False, allow_blank=True)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=1)
    currency = serializers.CharField(max_length=3, default="USD")
    frequency = serializers.ChoiceField(choices=Donation.Frequency.choices, default=Donation.Frequency.ONE_TIME)
    provider = serializers.ChoiceField(choices=PaymentGatewayCheckout.Provider.choices, default=PaymentGatewayCheckout.Provider.SANDBOX)
    is_anonymous = serializers.BooleanField(default=False)
    return_url = serializers.URLField(required=False, allow_blank=True)

    def validate_currency(self, value):
        return value.upper()

    def validate(self, attrs):
        fund = attrs.get("fund")
        church = attrs.get("church")
        if fund and church and fund.church_id != church.id:
            raise serializers.ValidationError("The selected fund must belong to the selected church.")
        if fund and not church:
            attrs["church"] = fund.church
        if not attrs.get("fund") and not attrs.get("fund_name", "").strip():
            raise serializers.ValidationError({"fund_name": "Choose or enter a giving fund."})
        return attrs


class StreakCheckinSerializer(serializers.Serializer):
    """Read-only response shape for the daily streak check-in endpoint."""
    success = serializers.BooleanField(read_only=True)
    streak_days = serializers.IntegerField(read_only=True)
    praise_xp_earned = serializers.IntegerField(read_only=True)
    total_praise_xp = serializers.IntegerField(read_only=True)
    already_checked_in = serializers.BooleanField(read_only=True)
    message = serializers.CharField(read_only=True)


class WorshipSlideSerializer(serializers.ModelSerializer):
    class Meta:
        model = WorshipSlide
        fields = ("id", "order", "text")
        read_only_fields = ("id",)


class WorshipSongSerializer(serializers.ModelSerializer):
    church_name = serializers.CharField(source="church.name", read_only=True)
    slides = WorshipSlideSerializer(many=True)

    class Meta:
        model = WorshipSong
        fields = (
            "id", "church", "church_name", "title", "author", "key", "copyright_info",
            "is_active", "slides", "created_at", "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def create(self, validated_data):
        slides_data = validated_data.pop("slides", [])
        song = WorshipSong.objects.create(**validated_data)
        for index, slide_data in enumerate(slides_data, start=1):
            WorshipSlide.objects.create(song=song, order=slide_data.get("order") or index, text=slide_data["text"])
        return song

    def update(self, instance, validated_data):
        slides_data = validated_data.pop("slides", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if slides_data is not None:
            instance.slides.all().delete()
            for index, slide_data in enumerate(slides_data, start=1):
                WorshipSlide.objects.create(song=instance, order=slide_data.get("order") or index, text=slide_data["text"])
        return instance


class AudioSpaceSerializer(serializers.ModelSerializer):
    host_name = serializers.SerializerMethodField()
    host_id = serializers.IntegerField(source='host.id', read_only=True)

    class Meta:
        model = AudioSpace
        fields = ("room_name", "title", "topic", "host_name", "host_id", "ministry_name", "started_at")

    def get_host_name(self, obj):
        return obj.host.get_full_name() or obj.host.username
