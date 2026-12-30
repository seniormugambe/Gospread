import base64
import binascii
import json
import logging
import math
from datetime import time as datetime_time
from pathlib import Path
import re
import smtplib
import time
from datetime import datetime, timedelta, timezone as dt_timezone
from urllib.parse import urlsplit

import boto3
import jwt
from botocore.exceptions import ClientError
from django.contrib.auth.forms import PasswordResetForm
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured, PermissionDenied as DjangoPermissionDenied, ValidationError as DjangoValidationError
from django.core.mail import EmailMultiAlternatives
from django.http import Http404, StreamingHttpResponse
from django.core.files import File
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, transaction
from django.db.models import Count, DecimalField, F, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.template import loader
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from django.utils import timezone
from django.utils.dateformat import format as date_format
from rest_framework import generics, permissions, serializers, status, viewsets
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.decorators import action
from rest_framework.exceptions import APIException, NotFound, ValidationError
from rest_framework.response import Response
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView
from livekit import api as livekit_api
from livekit.protocol import models as livekit_models
from .models import (
    AudioSpace, AudioSpaceParticipant, Church, ChurchEvent, CommunityComment, CommunityPost, DiscoveryImpression, Donation, FeedbackSubmission, GivingFund,
    FollowPreference, LiveStream, LiveStreamChatMessage, LiveStreamViewer, Notification, NotificationPreference, PaymentGatewayCheckout, PayoutAccount, PrayerComment,
    OnboardingProfile, PlaybackEvent, PlaybackSession, PrayerRequest, Scripture, SavedSermon, Sermon, SermonShort, SermonUploadSession,
    User, VerificationApplication, VerificationStatusHistory, WatchProgress, WorshipSong,
)
from . import discovery
from . import onboarding
from .permissions import IsPastorOwnerOrReadOnly
from .verification import email_verification_token_generator, send_email_verification
from .serializers import (
    AudioSpaceSerializer, ChurchEventSerializer, ChurchSerializer, CommunityCommentSerializer, CommunityPostSerializer, DonationCheckoutSerializer, DonationSerializer,
    FeedbackSubmissionSerializer, GivingFundSerializer, LiveStreamChatMessageSerializer, LiveStreamScheduleSerializer, LiveStreamSerializer, PaymentGatewayCheckoutSerializer, PayoutAccountSerializer,
    OnboardingSerializer, NotificationPreferenceSerializer, PrayerCommentSerializer, PrayerRequestSerializer, SavedSermonSerializer, ChangePasswordSerializer,
    GospreadTokenSerializer, PasswordResetConfirmSerializer, PasswordResetRequestSerializer,
    PlaybackHeartbeatSerializer, PublicUserProfileSerializer, ScriptureSerializer, SermonSerializer, SermonShortSerializer,
    SermonUploadInitSerializer,
    GospreadTokenRefreshSerializer, SignupSerializer, UserSerializer, VerificationApplicationSerializer,
    VerificationAppealSerializer,
    WatchProgressSerializer, WorshipSongSerializer,
)

logger = logging.getLogger(__name__)


class ReportingPasswordResetForm(PasswordResetForm):
    def send_mail(
        self,
        subject_template_name,
        email_template_name,
        context,
        from_email,
        to_email,
        html_email_template_name=None,
    ):
        subject = loader.render_to_string(subject_template_name, context)
        subject = "".join(subject.splitlines())
        body = loader.render_to_string(email_template_name, context)
        email_message = EmailMultiAlternatives(subject, body, from_email, [to_email])
        if html_email_template_name is not None:
            html_email = loader.render_to_string(html_email_template_name, context)
            email_message.attach_alternative(html_email, "text/html")
        email_message.send()

try:  # botocore is present when media is stored in S3-compatible storage such as Cloudflare R2.
    from botocore.exceptions import BotoCoreError, ClientError
    STORAGE_ERRORS = (OSError, BotoCoreError, ClientError)
except ImportError:  # local development without boto3
    STORAGE_ERRORS = (OSError,)


def _livekit_is_configured():
    livekit_url = getattr(settings, "LIVEKIT_URL", "").strip()
    api_key = getattr(settings, "LIVEKIT_API_KEY", "").strip()
    api_secret = getattr(settings, "LIVEKIT_API_SECRET", "").strip()
    placeholders = (
        not livekit_url,
        "your-livekit" in livekit_url.lower(),
        not api_key,
        api_key.lower().startswith("your_"),
        not api_secret,
        api_secret.lower().startswith("your_"),
    )
    if any(placeholders):
        return False
    return livekit_url.startswith(("ws://", "wss://", "http://", "https://"))


def _livekit_browser_url(livekit_url):
    if livekit_url.startswith("https://"):
        return "wss://" + livekit_url[len("https://"):].rstrip("/")
    if livekit_url.startswith("http://"):
        return "ws://" + livekit_url[len("http://"):].rstrip("/")
    return livekit_url.rstrip("/")


def _storage_error_reason(error):
    """Short, non-sensitive reason for a failed storage save: the S3 error code or the exception class."""
    for candidate in (error, error.__cause__):
        response = getattr(candidate, "response", None)
        if isinstance(response, dict):
            code = (response.get("Error") or {}).get("Code")
            if code:
                return str(code)
    match = re.search(r"An error occurred \((\w+)\)", str(error))
    if match:
        return match.group(1)
    return error.__class__.__name__


class StorageUnavailable(APIException):
    status_code = 502
    default_detail = "The file could not be saved to storage. Please try again in a moment."
    default_code = "storage_unavailable"


class FeedbackSubmissionView(generics.CreateAPIView):
    queryset = FeedbackSubmission.objects.all()
    serializer_class = FeedbackSubmissionSerializer
    permission_classes = [permissions.AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "feedback"

    def perform_create(self, serializer):
        user = self.request.user if self.request.user.is_authenticated else None
        serializer.save(user=user)


class NotificationListView(generics.ListAPIView):
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).select_related("church", "actor")

    def list(self, request, *args, **kwargs):
        _generate_daily_rhema(request.user)
        _generate_personalized_summaries(request.user)
        queryset = self.get_queryset()
        unread_count = queryset.filter(is_read=False).count()
        notifications = queryset[:100]
        return Response({
            "unread_count": unread_count,
            "notifications": [
                {
                    "id": item.id,
                    "kind": item.kind,
                    "title": item.title,
                    "body": item.body,
                    "link": item.link,
                    "is_read": item.is_read,
                    "created_at": item.created_at,
                    "church": item.church.name if item.church else None,
                    "actor": (
                        (item.actor.get_full_name() or item.actor.username)
                        if item.actor
                        else None
                    ),
                }
                for item in notifications
            ],
        })


class NotificationStreamView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        def event_stream():
            while True:
                _generate_daily_rhema(request.user)
                _generate_personalized_summaries(request.user)
                queryset = Notification.objects.filter(
                    recipient=request.user
                ).select_related("church", "actor")
                notifications = queryset[:100]
                payload = {
                    "unread_count": queryset.filter(is_read=False).count(),
                    "notifications": [
                        {
                            "id": item.id,
                            "kind": item.kind,
                            "title": item.title,
                            "body": item.body,
                            "link": item.link,
                            "is_read": item.is_read,
                            "created_at": item.created_at,
                            "church": item.church.name if item.church else None,
                            "actor": (
                                (item.actor.get_full_name() or item.actor.username)
                                if item.actor
                                else None
                            ),
                        }
                        for item in notifications
                    ],
                }
                yield f"data: {json.dumps(payload, default=str)}\n\n"
                time.sleep(5)

        response = StreamingHttpResponse(
            event_stream(),
            content_type="text/event-stream",
        )
        response["Cache-Control"] = "no-cache"
        response["X-Accel-Buffering"] = "no"
        return response


class NotificationPreferenceView(generics.RetrieveUpdateAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = NotificationPreferenceSerializer

    def get_object(self):
        preference, _ = NotificationPreference.objects.get_or_create(user=self.request.user)
        return preference


class NotificationReadView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, notification_id=None):
        queryset = Notification.objects.filter(recipient=request.user)
        if notification_id is not None:
            notification = get_object_or_404(queryset, pk=notification_id)
            if not notification.is_read:
                notification.is_read = True
                notification.read_at = timezone.now()
                notification.save(update_fields=("is_read", "read_at"))
        else:
            queryset.filter(is_read=False).update(is_read=True, read_at=timezone.now())
        return Response({"ok": True})


def _run_livekit_room_call(method_name, request):
    import asyncio

    async def call():
        livekit_url = getattr(settings, "LIVEKIT_URL", "")
        api_key = getattr(settings, "LIVEKIT_API_KEY", "")
        api_secret = getattr(settings, "LIVEKIT_API_SECRET", "")
        if not _livekit_is_configured():
            raise RuntimeError("LiveKit credentials are missing or contain placeholder values.")
        async with livekit_api.LiveKitAPI(livekit_url, api_key, api_secret) as lk:
            return await getattr(lk.room, method_name)(request)

    return asyncio.run(call())
SERMON_UPLOAD_CHUNK_SIZE = 8 * 1024 * 1024
SERMON_UPLOAD_MAX_AGE = timedelta(hours=24)  # Measured from the last upload activity, not from creation.
SERMON_UPLOAD_MAX_PENDING = 3
SERMON_UPLOAD_LIMIT_CODE = "upload_session_limit"  # Keep in sync with UPLOAD_SESSION_LIMIT_CODE in djangoApi.ts


def _sermon_upload_path(upload_id):
    return Path(settings.MEDIA_ROOT) / "resumable_uploads" / f"{upload_id}.part"


def _sermon_upload_last_activity(session):
    """Latest sign of life: session creation or the last chunk written to the partial file."""
    last_activity = session.created_at
    try:
        modified_at = datetime.fromtimestamp(
            _sermon_upload_path(session.upload_id).stat().st_mtime, tz=dt_timezone.utc
        )
    except OSError:
        return last_activity
    return max(last_activity, modified_at)


def _sermon_upload_expired(session):
    return _sermon_upload_last_activity(session) < timezone.now() - SERMON_UPLOAD_MAX_AGE


def _cleanup_expired_sermon_upload_sessions():
    # Only sessions created before the cutoff can be expired; of those, keep any still receiving chunks.
    candidates = SermonUploadSession.objects.filter(
        created_at__lt=timezone.now() - SERMON_UPLOAD_MAX_AGE
    ).only("upload_id", "created_at")
    expired_ids = [
        session.upload_id for session in candidates.iterator() if _sermon_upload_expired(session)
    ]
    for expired_id in expired_ids:
        _sermon_upload_path(expired_id).unlink(missing_ok=True)
    if expired_ids:
        SermonUploadSession.objects.filter(upload_id__in=expired_ids).delete()


def _resolve_church_for_user(user, church=None):
    if church is None:
        church = user.owned_churches.order_by("created_at").first()
    if church is None:
        from django.utils.text import slugify
        name = (user.get_full_name() or user.username or user.email.split("@")[0]).strip() or "My Channel"
        base_slug = slugify(name) or "channel"
        slug = base_slug
        suffix = 1
        while Church.objects.filter(slug=slug).exists():
            suffix += 1
            slug = f"{base_slug}-{suffix}"
        church = Church.objects.create(name=name, slug=slug, owner=user)
    if church.owner_id != user.id:
        from rest_framework.exceptions import PermissionDenied
        raise PermissionDenied("You can only publish for your own church.")
    return church


def _uploader_display_name(user):
    """Return the public display name for uploaded media, never an email address."""
    display_name = user.get_full_name().strip()
    if display_name and "@" not in display_name:
        return display_name
    return "Gospread Member"


def _notify_followers(church, *, kind, title, body="", link="", dedup_key=None):
    """Create immediate notifications for followers using all-live alerts."""
    if church is None:
        return

    followers = church.followers.all()
    preference_map = dict(
        FollowPreference.objects.filter(
            church=church,
            user__in=followers,
        ).values_list("user_id", "bell_mode")
    )
    for follower in followers.iterator():
        account_preferences = NotificationPreference.objects.filter(user=follower).first()
        if (
            kind == Notification.Kind.LIVE_STARTED
            and account_preferences
            and not account_preferences.live_broadcast_alerts
        ):
            continue
        bell_mode = preference_map.get(follower.id, FollowPreference.BellMode.ALL)
        if bell_mode in {
            FollowPreference.BellMode.NONE,
            FollowPreference.BellMode.PERSONALIZED,
        }:
            continue
        Notification.objects.get_or_create(
            recipient=follower,
            dedup_key=dedup_key,
            defaults={
                "church": church,
                "kind": kind,
                "title": title,
                "body": body,
                "link": link,
            },
        )


def _notify_activity(recipient, actor, *, kind, title, body="", link="", church=None, dedup_key=None):
    if recipient is None or actor is None or recipient.pk == actor.pk:
        return
    account_preferences = NotificationPreference.objects.filter(user=recipient).first()
    if kind == Notification.Kind.PRAYER and account_preferences and not account_preferences.prayer_update_alerts:
        return
    if kind in {
        Notification.Kind.SOCIAL_LIKE,
        Notification.Kind.COMMENT,
        Notification.Kind.FOLLOW,
        Notification.Kind.BOOKMARK,
    } and account_preferences and not account_preferences.social_activity_alerts:
        return
    Notification.objects.get_or_create(
        recipient=recipient,
        dedup_key=dedup_key,
        defaults={
            "actor": actor,
            "church": church,
            "kind": kind,
            "title": title,
            "body": body,
            "link": link,
        },
    )


def _generate_daily_rhema(user, now=None):
    now = now or timezone.now()
    preferences, _ = NotificationPreference.objects.get_or_create(user=user)
    if not preferences.daily_rhema_alerts:
        return
    if preferences.last_daily_rhema_at and preferences.last_daily_rhema_at.date() == now.date():
        return
    reminder_time = preferences.morning_reminder_time
    if isinstance(reminder_time, str):
        reminder_time = datetime_time.fromisoformat(reminder_time)
    if now.time().replace(tzinfo=None) < reminder_time:
        return
    scripture = Scripture.objects.filter(is_active=True).order_by("?").first()
    if scripture is None:
        return
    Notification.objects.get_or_create(
        recipient=user,
        dedup_key=f"daily-rhema-{now.date().isoformat()}",
        defaults={
            "kind": Notification.Kind.ACCOUNT,
            "title": "Daily Rhema",
            "body": f"{scripture.reference} — {scripture.text}",
            "link": "/",
        },
    )
    preferences.last_daily_rhema_at = now
    preferences.save(update_fields=("last_daily_rhema_at",))


def _generate_personalized_summaries(user, now=None):
    """Generate due daily and weekly summaries for personalized followers."""
    now = now or timezone.now()
    preferences = FollowPreference.objects.filter(
        user=user,
        bell_mode=FollowPreference.BellMode.PERSONALIZED,
    ).select_related("church")

    for preference in preferences.iterator():
        church = preference.church
        account_preferences, _ = NotificationPreference.objects.get_or_create(user=user)

        if (
            account_preferences
            and account_preferences.daily_rhema_alerts
            and (preference.last_daily_digest_at is None or now - preference.last_daily_digest_at >= timedelta(days=1))
        ):
            start = preference.last_daily_digest_at or now - timedelta(days=1)
            sermons = Sermon.objects.filter(
                church=church,
                is_published=True,
                visibility="public",
                published_at__gte=start,
                published_at__lte=now,
            ).order_by("-is_featured", "-view_count", "-published_at")[:5]
            streams = LiveStream.objects.filter(
                church=church,
                status__in=(LiveStream.Status.LIVE, LiveStream.Status.ENDED),
                started_at__gte=start,
                started_at__lte=now,
            ).order_by("-is_featured", "-viewer_count", "-started_at")[:5]
            if sermons or streams:
                sermon_count = len(sermons)
                stream_count = len(streams)
                parts = []
                if sermon_count:
                    parts.append(f"{sermon_count} new sermon{'s' if sermon_count != 1 else ''}")
                if stream_count:
                    parts.append(f"{stream_count} broadcast{'s' if stream_count != 1 else ''}")
                titles = [sermon.title for sermon in sermons[:3]]
                titles.extend(stream.title for stream in streams[:2])
                Notification.objects.get_or_create(
                    recipient=user,
                    dedup_key=f"daily-highlight-{church.pk}-{now.date().isoformat()}",
                    defaults={
                        "church": church,
                        "kind": Notification.Kind.DAILY_DIGEST,
                        "title": f"Daily highlights from {church.name}",
                        "body": f"{' and '.join(parts)}. {' · '.join(titles)}",
                        "link": "/discover",
                    },
                )
            preference.last_daily_digest_at = now

        if (
            account_preferences
            and account_preferences.weekly_spiritual_digest
            and (preference.last_weekly_digest_at is None or now - preference.last_weekly_digest_at >= timedelta(days=7))
        ):
            start = preference.last_weekly_digest_at or now - timedelta(days=7)
            sermons = Sermon.objects.filter(
                church=church,
                is_published=True,
                visibility="public",
                published_at__gte=start,
                published_at__lte=now,
            ).order_by("-is_featured", "-view_count", "-published_at")[:5]
            streams = LiveStream.objects.filter(
                church=church,
                status__in=(LiveStream.Status.LIVE, LiveStream.Status.ENDED),
                started_at__gte=start,
                started_at__lte=now,
            ).order_by("-is_featured", "-viewer_count", "-started_at")[:5]
            if sermons or streams:
                sermon_count = len(sermons)
                stream_count = len(streams)
                parts = []
                if sermon_count:
                    parts.append(f"{sermon_count} sermon{'s' if sermon_count != 1 else ''}")
                if stream_count:
                    parts.append(f"{stream_count} broadcast{'s' if stream_count != 1 else ''}")
                titles = [sermon.title for sermon in sermons[:3]]
                titles.extend(stream.title for stream in streams[:2])
                iso_year, iso_week, _ = now.isocalendar()
                Notification.objects.get_or_create(
                    recipient=user,
                    dedup_key=f"weekly-highlight-{church.pk}-{iso_year}-W{iso_week}",
                    defaults={
                        "church": church,
                        "kind": Notification.Kind.WEEKLY_DIGEST,
                        "title": f"Weekly highlights from {church.name}",
                        "body": f"{' and '.join(parts)}. {' · '.join(titles)}",
                        "link": "/discover",
                    },
                )
            preference.last_weekly_digest_at = now

        preference.save(update_fields=("last_daily_digest_at", "last_weekly_digest_at"))


def _save_sermon_for_user(serializer, user):
    church = _resolve_church_for_user(user, serializer.validated_data.get("church"))
    display_name = _uploader_display_name(user)
    serializer.validated_data["speaker"] = display_name

    if serializer.validated_data.get("is_published", False):
        return serializer.save(church=church, published_at=timezone.now(), scheduled_for=None)
    return serializer.save(church=church)


class SermonUploadSessionView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = SermonUploadInitSerializer

    def get(self, request):
        _cleanup_expired_sermon_upload_sessions()
        sessions = SermonUploadSession.objects.filter(
            owner=request.user,
            sermon__isnull=True,
        ).order_by("created_at")
        return Response([
            {
                "upload_id": str(session.upload_id),
                "file_name": session.file_name,
                "file_size": session.file_size,
                "received_size": session.received_size,
                "created_at": session.created_at,
            }
            for session in sessions
        ])

    @transaction.atomic
    def post(self, request):
        # Lock the authenticated user's row while checking and creating a session.
        # This serializes concurrent upload-init requests for the same user on PostgreSQL.
        owner = User.objects.select_for_update().get(pk=request.user.pk)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        metadata = data["metadata"]
        # Data-URI thumbnails are decoded and validated at completion, so exclude them from URL validation.
        thumbnail_url = metadata.get("thumbnail_url")
        if isinstance(thumbnail_url, str) and thumbnail_url.startswith("data:"):
            if not re.match(r"data:image/(?:jpeg|png|webp);base64,", thumbnail_url):
                raise ValidationError({"thumbnail_url": "Use a JPEG, PNG, or WebP thumbnail."})
            if len(thumbnail_url) > 7 * 1024 * 1024:
                raise ValidationError({"thumbnail_url": "Thumbnail must be no larger than 5 MB."})
            validation_metadata = {key: value for key, value in metadata.items() if key != "thumbnail_url"}
        else:
            validation_metadata = metadata
        sermon_metadata = SermonSerializer(data=validation_metadata, context={"request": request})
        sermon_metadata.is_valid(raise_exception=True)
        if not metadata.get("title") or not metadata.get("speaker"):
            raise ValidationError({"metadata": "A title and speaker are required."})

        upload_id = data["upload_id"]
        file_name = Path(data["file_name"].replace("\\", "/")).name
        _cleanup_expired_sermon_upload_sessions()

        # Resuming an existing session does not consume an additional slot.
        # Count only this user's unfinished sessions; completed sessions do not count.
        existing_session = SermonUploadSession.objects.filter(
            upload_id=upload_id,
            owner=owner,
        ).exists()
        pending_count = SermonUploadSession.objects.filter(
            owner=owner,
            sermon__isnull=True,
        ).count()
        if not existing_session and pending_count >= SERMON_UPLOAD_MAX_PENDING:
            raise ValidationError({
                "detail": (
                    f"You already have {SERMON_UPLOAD_MAX_PENDING} unfinished uploads. "
                    "Resume or discard one before starting another."
                ),
                "code": SERMON_UPLOAD_LIMIT_CODE,
            })

        session, created = SermonUploadSession.objects.get_or_create(
            upload_id=upload_id,
            defaults={
                "owner": owner,
                "file_name": file_name,
                "file_size": data["file_size"],
                "metadata": metadata,
            },
        )
        if session.owner_id != owner.id:
            raise NotFound()
        if _sermon_upload_expired(session):
            _sermon_upload_path(upload_id).unlink(missing_ok=True)
            session.delete()
            session = SermonUploadSession.objects.create(
                upload_id=upload_id,
                owner=owner,
                file_name=file_name,
                file_size=data["file_size"],
                metadata=metadata,
            )
            created = True
        elif not created and (
            session.file_size != data["file_size"]
            or session.file_name != file_name
        ):
            raise ValidationError({"upload_id": "This upload ID is already associated with different file details."})
        elif not created and session.sermon_id is None and session.metadata != metadata:
            session.metadata = metadata
            session.save(update_fields=("metadata",))

        if created:
            path = _sermon_upload_path(upload_id)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.touch()
        elif session.received_size and not _sermon_upload_path(upload_id).is_file():
            session.received_size = 0
            session.save(update_fields=("received_size",))
            _sermon_upload_path(upload_id).touch()
        return Response({
            "upload_id": str(session.upload_id),
            "offset": session.received_size,
            "file_size": session.file_size,
            "chunk_size": SERMON_UPLOAD_CHUNK_SIZE,
            "complete": bool(session.sermon_id),
        })


class SermonUploadSessionDiscardView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def delete(self, request, upload_id):
        with transaction.atomic():
            session = get_object_or_404(
                SermonUploadSession.objects.select_for_update(),
                upload_id=upload_id,
                owner=request.user,
                sermon__isnull=True,
            )
            _sermon_upload_path(upload_id).unlink(missing_ok=True)
            session.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class SermonUploadChunkView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def put(self, request, upload_id):
        try:
            offset = int(request.headers.get("Upload-Offset", ""))
        except ValueError as error:
            raise ValidationError({"Upload-Offset": "Provide a valid byte offset."}) from error

        body = request.body
        if not body or len(body) > SERMON_UPLOAD_CHUNK_SIZE:
            raise ValidationError({"detail": f"Each chunk must be between 1 and {SERMON_UPLOAD_CHUNK_SIZE} bytes."})

        with transaction.atomic():
            session = SermonUploadSession.objects.select_for_update().filter(
                upload_id=upload_id, owner=request.user
            ).first()
            if session is None:
                raise NotFound()
            if session.sermon_id:
                return Response({"offset": session.received_size, "complete": True})
            if _sermon_upload_expired(session):
                raise ValidationError({"detail": "This upload session has expired. Start the upload again."})
            if offset != session.received_size:
                raise ValidationError({"detail": "Upload offset does not match the server.", "offset": session.received_size})
            if session.received_size + len(body) > session.file_size:
                raise ValidationError({"detail": "Chunk exceeds the declared file size."})

            path = _sermon_upload_path(upload_id)
            if not path.exists():
                if session.received_size:
                    raise APIException("The partial upload file is missing; start this upload again.")
                path.parent.mkdir(parents=True, exist_ok=True)
                path.touch()
            with path.open("ab") as partial_file:
                partial_file.write(body)
            session.received_size += len(body)
            session.save(update_fields=("received_size",))
        return Response({"offset": session.received_size, "complete": False})


class SermonUploadCompleteView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, upload_id):
        with transaction.atomic():
            session = SermonUploadSession.objects.select_for_update().filter(
                upload_id=upload_id, owner=request.user
            ).first()
            if session is None:
                raise NotFound()
            if session.sermon_id:
                return Response(SermonSerializer(session.sermon, context={"request": request}).data)
            if _sermon_upload_expired(session):
                raise ValidationError({"detail": "This upload session has expired. Start the upload again."})
            if session.received_size != session.file_size:
                raise ValidationError({"detail": "The upload is incomplete.", "offset": session.received_size})

            path = _sermon_upload_path(upload_id)
            if not path.is_file() or path.stat().st_size != session.file_size:
                # The temporary chunks are gone (for example after a server restart). Drop the dead
                # session so it stops counting toward the unfinished-upload limit, and tell the client
                # to start over. Returned, not raised, so the delete is committed.
                session.delete()
                return Response(
                    {
                        "detail": "The uploaded file was lost before it could be saved. Please upload it again.",
                        "code": "upload_file_missing",
                    },
                    status=status.HTTP_409_CONFLICT,
                )

            data = dict(session.metadata)
            thumbnail_url = data.get("thumbnail_url", "")
            if isinstance(thumbnail_url, str) and thumbnail_url.startswith("data:"):
                match = re.fullmatch(r"data:(image/(?:jpeg|png|webp));base64,(.+)", thumbnail_url, re.DOTALL)
                if not match:
                    raise ValidationError({"thumbnail_url": "Use a JPEG, PNG, or WebP thumbnail."})
                try:
                    thumbnail_bytes = base64.b64decode(match.group(2), validate=True)
                except (binascii.Error, ValueError) as error:
                    raise ValidationError({"thumbnail_url": "The thumbnail data is invalid."}) from error
                if not thumbnail_bytes or len(thumbnail_bytes) > 5 * 1024 * 1024:
                    raise ValidationError({"thumbnail_url": "Thumbnail must be no larger than 5 MB."})
                extension = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[match.group(1)]
                data["thumbnail_file"] = SimpleUploadedFile(
                    f"thumbnail.{extension}", thumbnail_bytes, content_type=match.group(1)
                )
                data.pop("thumbnail_url", None)

            with path.open("rb") as uploaded_stream:
                data["media_file"] = File(uploaded_stream, name=session.file_name)
                sermon_serializer = SermonSerializer(data=data, context={"request": request})
                sermon_serializer.is_valid(raise_exception=True)
                try:
                    sermon = _save_sermon_for_user(sermon_serializer, request.user)
                except (APIException, DjangoValidationError, DjangoPermissionDenied, Http404):
                    raise  # Expected request errors keep their own status codes.
                except Exception as error:
                    # Anything else here is a storage or configuration failure (for example boto3's
                    # S3UploadFailedError), so report it clearly instead of returning a bare 500.
                    logger.exception("Could not store media for upload %s: %s", upload_id, error)
                    reason = _storage_error_reason(error)
                    raise StorageUnavailable(
                        f"The file could not be saved to storage ({reason}). Please try again in a moment."
                    ) from error
            session.sermon = sermon
            session.save(update_fields=("sermon",))
            path.unlink(missing_ok=True)
            return Response(SermonSerializer(sermon, context={"request": request}).data, status=status.HTTP_201_CREATED)


class SignupView(generics.CreateAPIView):
    serializer_class = SignupSerializer
    permission_classes = [permissions.AllowAny]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        try:
            email_verification_sent = bool(send_email_verification(user))
        except (OSError, smtplib.SMTPException):
            logger.exception("Could not send signup email verification to user %s", user.pk)
            email_verification_sent = False
        if email_verification_sent:
            user.email_verification_sent_at = timezone.now()
            user.save(update_fields=["email_verification_sent_at"])
        else:
            logger.error("Email verification was not sent to newly registered user %s", user.pk)
        refresh = RefreshToken.for_user(user)
        return Response({
            "refresh": str(refresh),
            "access": str(refresh.access_token),
            "user": UserSerializer(user).data,
            "email_verification_sent": email_verification_sent,
        }, status=status.HTTP_201_CREATED)


class EmailVerificationRequestView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        user = User.objects.select_for_update().get(pk=request.user.pk)
        if user.email_verified_at:
            return Response({"email_verified": True, "detail": "This email address is already verified."})
        now = timezone.now()
        sent_at = user.email_verification_sent_at
        if sent_at and now - sent_at < timedelta(minutes=1):
            return Response(
                {"detail": "Wait one minute before requesting another verification email."},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        try:
            sent = bool(send_email_verification(user))
        except (OSError, smtplib.SMTPException) as error:
            logger.exception("Could not send email verification to user %s", user.pk)
            raise APIException("Could not send the verification email. Please try again later.") from error
        if not sent:
            logger.error("Email backend did not send verification to user %s", user.pk)
            raise APIException("Could not send the verification email. Please try again later.")
        user.email_verification_sent_at = now
        user.save(update_fields=["email_verification_sent_at"])
        return Response({"email_verified": False, "detail": "A verification link has been sent."})


class EmailVerificationConfirmView(generics.GenericAPIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        uid = request.data.get("uid")
        token = request.data.get("token")
        if not isinstance(uid, str) or not isinstance(token, str) or not uid or not token:
            raise ValidationError({"detail": "A valid verification link is required."})
        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id, is_active=True)
        except (ValueError, UnicodeDecodeError, binascii.Error, User.DoesNotExist):
            raise ValidationError({"detail": "This verification link is invalid or has expired."})
        if not email_verification_token_generator.check_token(user, token):
            raise ValidationError({"detail": "This verification link is invalid or has expired."})
        if user.email_verified_at is None:
            user.email_verified_at = timezone.now()
            user.save(update_fields=["email_verified_at"])
        return Response({"email_verified": True, "detail": "Your email address is verified."})


class VerificationApplicationView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = VerificationApplicationSerializer

    def get(self, request):
        application = VerificationApplication.objects.filter(user=request.user).first()
        profile = getattr(request.user, "onboarding", None)
        return Response({
            "email_verified": request.user.email_verified_at is not None,
            "track": profile.track if profile else None,
            "application": self.get_serializer(application).data if application else None,
        })

    @transaction.atomic
    def post(self, request):
        existing = VerificationApplication.objects.filter(user=request.user).first()
        profile = getattr(request.user, "onboarding", None)
        is_track_change = bool(existing and profile and existing.track != profile.track)
        if existing and existing.status not in (
            VerificationApplication.Status.ACTION_REQUIRED,
            VerificationApplication.Status.REJECTED,
        ) and not is_track_change:
            raise ValidationError({"status": "This application cannot be changed in its current state."})
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        values.pop("authorization_confirmed")
        values.pop("privacy_notice_acknowledged")
        now = timezone.now()
        if existing:
            for field, value in values.items():
                setattr(existing, field, value)
            existing.status = VerificationApplication.Status.PENDING
            existing.authorization_confirmed = True
            existing.privacy_notice_acknowledged_at = now
            existing.decision_reason = ""
            existing.reviewer_notes = ""
            existing.appeal_reason = ""
            existing.appeal_evidence_urls = []
            existing.appealed_at = None
            existing.reviewer = None
            existing.reviewed_at = None
            existing.submitted_at = now
            existing.evidence_expires_at = None
            existing.evidence_purged_at = None
            existing.save()
            application = existing
            history_reason = "Applicant updated and resubmitted the application."
        else:
            application = VerificationApplication.objects.create(
                user=request.user,
                **values,
                authorization_confirmed=True,
                privacy_notice_acknowledged_at=now,
            )
            history_reason = "Application submitted."
        VerificationStatusHistory.objects.create(
            application=application,
            status=VerificationApplication.Status.PENDING,
            reason=history_reason,
            changed_by=request.user,
        )
        return Response(self.get_serializer(application).data, status=status.HTTP_201_CREATED)


class VerificationAppealView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = VerificationAppealSerializer

    @transaction.atomic
    def post(self, request):
        application = VerificationApplication.objects.select_for_update().filter(user=request.user).first()
        if application is None or application.status != VerificationApplication.Status.REJECTED:
            raise ValidationError({"status": "Only rejected applications can be appealed."})
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        values = serializer.validated_data
        if application.evidence_purged_at and not values.get("evidence_urls"):
            raise ValidationError({"evidence_urls": "Add supporting links because the original evidence has expired."})
        application.appeal_reason = values["reason"]
        application.appeal_evidence_urls = values.get("evidence_urls", [])
        application.appealed_at = timezone.now()
        application.status = VerificationApplication.Status.PENDING
        application.decision_reason = ""
        application.reviewer_notes = ""
        application.reviewer = None
        application.reviewed_at = None
        application.evidence_expires_at = None
        application.evidence_purged_at = None
        application.save()
        VerificationStatusHistory.objects.create(
            application=application,
            status=VerificationApplication.Status.PENDING,
            reason=values["reason"],
            changed_by=request.user,
        )
        return Response(
            VerificationApplicationSerializer(application, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class GospreadTokenView(TokenObtainPairView):
    serializer_class = GospreadTokenSerializer


class GospreadTokenRefreshView(TokenRefreshView):
    serializer_class = GospreadTokenRefreshSerializer


class LogoutView(generics.GenericAPIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh = request.data.get("refresh")
        if not refresh:
            return Response({"refresh": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)
        try:
            RefreshToken(refresh).blacklist()
        except Exception:
            return Response({"refresh": ["Invalid or expired refresh token."]}, status=status.HTTP_400_BAD_REQUEST)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ChangePasswordView(generics.GenericAPIView):
    serializer_class = ChangePasswordSerializer
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        request.user.set_password(serializer.validated_data["new_password"])
        request.user.save(update_fields=["password"])
        return Response({"detail": "Password changed successfully."})


class PasswordResetRequestView(generics.GenericAPIView):
    serializer_class = PasswordResetRequestSerializer
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        frontend_url = settings.FRONTEND_URL.rstrip("/")
        frontend = urlsplit(frontend_url)
        if frontend.scheme not in {"http", "https"} or not frontend.netloc:
            raise ImproperlyConfigured("FRONTEND_URL must be an absolute HTTP or HTTPS URL.")

        form = ReportingPasswordResetForm(data={"email": serializer.validated_data["email"]})
        if form.is_valid():
            try:
                form.save(
                    request=request,
                    use_https=frontend.scheme == "https",
                    domain_override=frontend.netloc,
                    email_template_name="api/password_reset_email.txt",
                    subject_template_name="api/password_reset_subject.txt",
                    extra_email_context={"frontend_url": frontend_url},
                )
            except Exception:
                logger.exception("Unable to deliver password reset email")
                return Response(
                    {"detail": "Unable to send a password reset email right now. Please try again later."},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )

        return Response({
            "detail": "If an account exists for this email address, a password reset link has been sent."
        })


class PasswordResetConfirmView(generics.GenericAPIView):
    serializer_class = PasswordResetConfirmSerializer
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]
        user.set_password(serializer.validated_data["new_password"])
        user.save(update_fields=["password"])
        return Response({"detail": "Password has been reset successfully."})


class MeView(generics.RetrieveUpdateAPIView):
    serializer_class = UserSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user


class PublicUserProfileView(generics.RetrieveAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = PublicUserProfileSerializer
    queryset = User.objects.filter(is_active=True)
    lookup_field = "username"


class OnboardingQuestionsView(generics.GenericAPIView):
    """GET /onboarding/questions/?track=ministry|artiste|creator (all tracks if omitted)."""
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        track = request.query_params.get("track")
        if track:
            if track not in onboarding.QUESTIONS:
                raise ValidationError({"track": "Unknown track."})
            return Response({"track": track, "questions": onboarding.QUESTIONS[track]})
        return Response({"tracks": onboarding.QUESTIONS})


class OnboardingView(generics.GenericAPIView):
    """GET returns the saved onboarding; POST submits or updates answers and sets the user's role."""
    serializer_class = OnboardingSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        profile = OnboardingProfile.objects.filter(user=request.user).first()
        if not profile:
            return Response({"completed": False, "track": None, "answers": {}})
        return Response({"completed": True, "track": profile.track, "answers": profile.answers})

    @transaction.atomic
    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        track, answers = serializer.validated_data["track"], serializer.validated_data["answers"]

        # Prevent a track change while a verification application is active (pending,
        # under review, or already verified). Changing track would orphan the
        # application and silently strip a verified badge.
        existing_profile = OnboardingProfile.objects.filter(user=request.user).first()
        if existing_profile and existing_profile.track != track:
            application = getattr(request.user, "verification_application", None)
            if application and application.status not in (
                VerificationApplication.Status.REJECTED,
                VerificationApplication.Status.SUSPENDED,
            ):
                raise ValidationError({
                    "track": (
                        "You cannot change your account category while a verification application "
                        f"is {application.get_status_display().lower()}. Withdraw or resolve your "
                        "application first."
                    )
                })

        OnboardingProfile.objects.update_or_create(user=request.user, defaults={"track": track, "answers": answers})
        request.user.role = onboarding.ROLE_BY_TRACK[track]
        request.user.save(update_fields=["role"])
        return Response({"completed": True, "track": track, "answers": answers, "user": UserSerializer(request.user).data})


class StreakCheckinView(generics.GenericAPIView):
    """
    POST /auth/streak/checkin/
    Awards +50 Praise XP for the first check-in of the day.
    Returns streak_days, praise_xp_earned, and total_praise_xp.
    Idempotent — calling twice on the same day returns already_checked_in=True.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        import datetime
        user = request.user
        today = timezone.localdate()
        already_checked_in = user.last_checkin_date == today

        if already_checked_in:
            return Response({
                "success": True,
                "streak_days": user.streak_days,
                "praise_xp_earned": 0,
                "total_praise_xp": user.praise_xp,
                "already_checked_in": True,
                "message": "You already checked in today. Come back tomorrow for your next streak!",
            })

        # Determine if streak continues or resets
        yesterday = today - datetime.timedelta(days=1)
        if user.last_checkin_date == yesterday:
            # Streak continues
            user.streak_days += 1
        else:
            # Streak broken or first ever check-in
            user.streak_days = 1

        xp_earned = 50
        user.praise_xp += xp_earned
        user.last_checkin_date = today
        user.save(update_fields=["streak_days", "praise_xp", "last_checkin_date"])

        return Response({
            "success": True,
            "streak_days": user.streak_days,
            "praise_xp_earned": xp_earned,
            "total_praise_xp": user.praise_xp,
            "already_checked_in": False,
            "message": f"Grace streak day {user.streak_days}! +{xp_earned} Praise XP awarded. 🔥",
        })


class RandomScriptureView(generics.RetrieveAPIView):
    serializer_class = ScriptureSerializer
    permission_classes = [permissions.AllowAny]

    def get_object(self):
        scriptures = Scripture.objects.filter(is_active=True)
        previous_reference = self.request.query_params.get("exclude", "").strip()
        if previous_reference and scriptures.count() > 1:
            scriptures = scriptures.exclude(reference=previous_reference)
        scripture = scriptures.order_by("?").first()
        if scripture is None:
            from rest_framework.exceptions import NotFound
            raise NotFound("No active scriptures are available.")
        return scripture


class DirectoryView(generics.GenericAPIView):
    """GET /directory/?category=churches|artistes|creators&search= - public, categorized profiles."""
    permission_classes = [permissions.AllowAny]
    pagination_class = None

    @staticmethod
    def _user_profile(user, category):
        answers = getattr(getattr(user, "onboarding", None), "answers", None) or {}
        application = getattr(user, "verification_application", None)
        current_track = {"artistes": "artiste", "creators": "creator"}.get(category)
        if category == "artistes":
            name = answers.get("stage_name")
            focus = ", ".join(answers.get("genres") or [])
            tags = (answers.get("artiste_type") or []) + (answers.get("genres") or [])
            location = answers.get("ministry_affiliation") or ""
        else:
            name = answers.get("creator_name")
            focus = ", ".join(answers.get("categories") or [])
            tags = (answers.get("categories") or []) + (answers.get("topics") or [])
            location = ""
        return {
            "id": f"user-{user.id}",
            "name": name or user.get_full_name() or user.username,
            "category": category,
            "avatar": user.avatar_url,
            "banner_image": "",
            "followers_count": 0,
            "location": location,
            "lead": focus,
            "description": user.bio,
            "verified": bool(
                application
                and application.track == current_track
                and application.status == VerificationApplication.Status.VERIFIED
            ),
            "tags": tags[:6],
            "handle": f"@{user.username}",
        }

    def get(self, request):
        category = request.query_params.get("category", "").strip()
        search = request.query_params.get("search", "").strip()
        if category and category not in ("churches", "artistes", "creators"):
            raise ValidationError({"category": "Use churches, artistes or creators."})
        results = []

        if category in ("", "churches"):
            churches = Church.objects.select_related(
                "owner__onboarding",
                "owner__verification_application",
            ).annotate(follower_total=Count("followers", distinct=True))
            if search:
                churches = churches.filter(Q(name__icontains=search) | Q(location__icontains=search) | Q(denomination__icontains=search))
            for church in churches:
                results.append({
                    "id": church.slug,
                    "name": church.name,
                    "category": "churches",
                    "avatar": church.logo_url,
                    "banner_image": church.cover_image_url,
                    "followers_count": church.follower_total,
                    "location": church.location,
                    "lead": church.owner.get_full_name() or church.owner.username,
                    "description": church.description,
                    "verified": bool(
                        getattr(church.owner, "verification_application", None)
                        and getattr(getattr(church.owner, "onboarding", None), "track", None)
                        == VerificationApplication.Track.MINISTRY
                        and church.owner.verification_application.track == VerificationApplication.Track.MINISTRY
                        and church.owner.verification_application.status == VerificationApplication.Status.VERIFIED
                    ),
                    "tags": [t for t in (church.denomination, church.ministry_focus) if t],
                    "handle": f"@{church.slug}",
                })

        for role, key, track in ((User.Role.ARTISTE, "artistes", "artiste"), (User.Role.CREATOR, "creators", "creator")):
            if category not in ("", key):
                continue
            users = User.objects.filter(Q(role=role) | Q(onboarding__track=track), is_active=True).select_related(
                "onboarding",
                "verification_application",
            )
            if search:
                users = users.filter(Q(username__icontains=search) | Q(first_name__icontains=search) | Q(last_name__icontains=search) | Q(bio__icontains=search))
            results.extend(self._user_profile(user, key) for user in users.distinct())

        return Response(results)


class HealthCheckView(generics.GenericAPIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response(
            {
                "status": "ok",
                "message": "Django backend is healthy",
                "version": "Django DRF",
                "timestamp": timezone.now(),
            }
        )


class DiscoveryConfigView(generics.GenericAPIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response(
            {
                "config_version": discovery.CONFIG_VERSION,
                "algorithm_enabled": settings.DISCOVERY_ALGORITHM_ENABLED,
                "events_enabled": settings.DISCOVERY_EVENTS_ENABLED,
                "playback_analytics_enabled": (
                    settings.PLAYBACK_ANALYTICS_ENABLED or settings.DISCOVERY_EVENTS_ENABLED
                ),
            }
        )


class DiscoveryFairnessReportView(generics.GenericAPIView):
    permission_classes = [permissions.IsAdminUser]

    def get(self, request):
        now = timezone.now()
        current_start = now - timedelta(days=7)
        previous_start = now - timedelta(days=14)
        surfaces = ("home", "explore", "sermons")

        def summarize(start, end):
            impressions = DiscoveryImpression.objects.filter(
                surface__in=surfaces,
                created_at__gte=start,
                created_at__lt=end,
            )
            total = impressions.count()
            small_accounts = impressions.filter(follower_count__lte=discovery.GROWING_MAX_FOLLOWERS).count()
            fairness_slots = impressions.filter(is_fairness_slot=True).count()
            filled_slots = impressions.filter(
                is_fairness_filled=True,
                follower_count__lte=discovery.GROWING_MAX_FOLLOWERS,
            ).count()

            account_counts = list(
                impressions.filter(follower_count__lte=discovery.GROWING_MAX_FOLLOWERS)
                .values("church_id")
                .annotate(impression_count=Count("id"))
                .values_list("impression_count", flat=True)
            )
            account_counts.sort(reverse=True)
            top_account_count = math.ceil(len(account_counts) * 0.10)
            small_impression_total = sum(account_counts)
            top_account_impressions = sum(account_counts[:top_account_count])

            attributed_small_impressions = impressions.filter(
                viewer__isnull=False,
                follower_count__lte=discovery.GROWING_MAX_FOLLOWERS,
            )
            repeated_exposure_groups = attributed_small_impressions.values(
                "viewer_id", "church_id"
            ).annotate(exposure_count=Count("id")).filter(exposure_count__gt=1)
            repeated_exposures = sum(group["exposure_count"] - 1 for group in repeated_exposure_groups)
            attributed_small_count = attributed_small_impressions.count()

            cold_impressions = impressions.filter(cold_start_prior_applied=True).count()
            cold_sermon_ids = impressions.filter(cold_start_prior_applied=True).values("sermon_id")
            cold_qualified = PlaybackSession.objects.filter(
                sermon_id__in=cold_sermon_ids,
                is_qualified=True,
                last_heartbeat_at__gte=start,
                last_heartbeat_at__lt=end,
            ).values("sermon_id", "user_id").distinct().count()
            non_cold_impressions = total - cold_impressions
            non_cold_sermon_ids = impressions.filter(cold_start_prior_applied=False).values("sermon_id")
            non_cold_qualified = PlaybackSession.objects.filter(
                sermon_id__in=non_cold_sermon_ids,
                is_qualified=True,
                last_heartbeat_at__gte=start,
                last_heartbeat_at__lt=end,
            ).values("sermon_id", "user_id").distinct().count()

            return {
                "eligible_algorithmic_impressions": total,
                "seed_and_growing_impressions": small_accounts,
                "fairness_impression_share": small_accounts / total if total else None,
                "fairness_slots": fairness_slots,
                "filled_fairness_slots": filled_slots,
                "fairness_slot_fill_rate": filled_slots / fairness_slots if fairness_slots else None,
                "viewer_attributed_seed_and_growing_impressions": attributed_small_count,
                "repeat_exposure_rate": (
                    repeated_exposures / attributed_small_count if attributed_small_count else None
                ),
                "small_account_count": len(account_counts),
                "top_10_percent_small_account_impression_share": (
                    top_account_impressions / small_impression_total if small_impression_total else None
                ),
                "cold_start": {
                    "impressions": cold_impressions,
                    "qualified_views": cold_qualified,
                    "qualified_views_per_impression": cold_qualified / cold_impressions if cold_impressions else None,
                },
                "non_cold_start": {
                    "impressions": non_cold_impressions,
                    "qualified_views": non_cold_qualified,
                    "qualified_views_per_impression": (
                        non_cold_qualified / non_cold_impressions if non_cold_impressions else None
                    ),
                },
            }

        current = summarize(current_start, now)
        previous = summarize(previous_start, current_start)
        current_concentration = current["top_10_percent_small_account_impression_share"]
        previous_concentration = previous["top_10_percent_small_account_impression_share"]
        concentration_change = (
            (current_concentration - previous_concentration) * 100
            if current_concentration is not None and previous_concentration is not None
            else None
        )
        current["top_account_concentration_change_percentage_points"] = concentration_change

        alerts = []
        share = current["fairness_impression_share"]
        if share is not None and not 0.12 <= share <= 0.18:
            alerts.append("Fairness impression share is outside the initial 12%-18% range.")
        fill_rate = current["fairness_slot_fill_rate"]
        if fill_rate is not None and fill_rate < 0.60:
            alerts.append("Fairness slot fill rate is below the initial 60% threshold.")
        repeat_rate = current["repeat_exposure_rate"]
        if repeat_rate is not None and repeat_rate > 0.10:
            alerts.append("Repeat exposure rate is above the initial 10% threshold.")
        return Response(
            {
                "window_start": current_start,
                "window_end": now,
                "previous_window_start": previous_start,
                "config_version": discovery.CONFIG_VERSION,
                "current": current,
                "previous": previous,
                "alerts": alerts,
            }
        )


class AudioSpaceTokenView(generics.GenericAPIView):
    # Every participant (host, speaker or listener) must be signed in. Guest tokens are no longer issued.
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        room_name = str(request.data.get("room_name", "")).strip()
        if not room_name:
            return Response({"room_name": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)

        requested_publish = request.data.get("can_publish", False)
        if not isinstance(requested_publish, bool):
            return Response({"can_publish": ["Must be a boolean."]}, status=status.HTTP_400_BAD_REQUEST)

        space = AudioSpace.objects.filter(room_name=room_name, is_live=True).first()
        if not space and not requested_publish:
            return Response({"detail": "This Audio Space is no longer live."}, status=status.HTTP_404_NOT_FOUND)

        identity = f"user-{request.user.id}"
        role = AudioSpaceParticipant.objects.filter(audio_space=space, identity=identity).values_list("role", flat=True).first() if space else None
        is_host = not space or space.host_id == request.user.id
        can_publish = is_host or role in (AudioSpaceParticipant.Role.SPEAKER, AudioSpaceParticipant.Role.COHOST)
        if requested_publish and not can_publish:
            return Response({"detail": "You are not authorized to speak in this Audio Space."}, status=status.HTTP_403_FORBIDDEN)

        livekit_url = getattr(settings, "LIVEKIT_URL", "")
        api_key = getattr(settings, "LIVEKIT_API_KEY", "")
        api_secret = getattr(settings, "LIVEKIT_API_SECRET", "")
        if not _livekit_is_configured():
            return Response({
                "detail": "LiveKit is not configured correctly on the backend.",
                "code": "livekit_credentials_missing",
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        created_space = space is None
        if created_space:
            space = AudioSpace.objects.create(
                room_name=room_name,
                host=request.user,
                title=str(request.data.get("title", "Live Audio Space")).strip()[:220],
                topic=str(request.data.get("topic", "")).strip()[:280],
                ministry_name=str(request.data.get("ministry_name", "")).strip()[:180],
            )

        if created_space:
            try:
                _run_livekit_room_call(
                    "create_room",
                    livekit_api.CreateRoomRequest(name=room_name, empty_timeout=43200, max_participants=500),
                )
            except Exception:
                space.delete()
                logger.exception("Could not create LiveKit room %s", room_name)
                return Response(
                    {"detail": "Could not create the live Audio Space."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        display_name = request.user.get_full_name() or request.user.username

        publish_sources = []
        if can_publish:
            publish_sources = [
                "microphone",
                "camera",
                "screen_share",
                "screen_share_audio",
            ]

        try:
            token = livekit_api.AccessToken(api_key, api_secret).with_identity(identity).with_name(
                display_name
            ).with_ttl(timedelta(hours=24)).with_grants(livekit_api.VideoGrants(
                room_join=True,
                room=room_name,
                can_publish=can_publish,
                can_publish_data=True,
                can_subscribe=True,
                can_publish_sources=publish_sources,
            ))

            generated_token = token.to_jwt()
            token_claims = jwt.decode(
                generated_token,
                api_secret,
                algorithms=["HS256"],
                issuer=api_key,
            )
            token_claims["iat"] = token_claims["nbf"]
            participant_token = jwt.encode(token_claims, api_secret, algorithm="HS256")
        except Exception:
            logger.exception("Failed to generate audio space token")
            return Response({
                "detail": "Could not generate access token for Audio Space.",
                "code": "token_generation_failed",
            }, status=status.HTTP_502_BAD_GATEWAY)

        return Response({
            "server_url": _livekit_browser_url(livekit_url),
            "participant_token": participant_token,
            "room_name": room_name,
            "identity": identity,
            "role": "host" if is_host else role or "listener",
        })


class AudioSpaceListView(generics.ListAPIView):
    permission_classes = [permissions.AllowAny]
    serializer_class = AudioSpaceSerializer

    def get_queryset(self):
        return AudioSpace.objects.filter(is_live=True).select_related("host")


class AudioSpaceEndView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        room_name = str(request.data.get("room_name", "")).strip()
        if not room_name:
            return Response({"room_name": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)
        space = AudioSpace.objects.filter(room_name=room_name, is_live=True).first()
        if not space:
            return Response({"detail": "This Audio Space is no longer live."}, status=status.HTTP_404_NOT_FOUND)
        if space.host_id != request.user.id:
            return Response({"detail": "Only the host can end this Audio Space."}, status=status.HTTP_403_FORBIDDEN)

        livekit_closed = True
        try:
            _run_livekit_room_call(
                "delete_room",
                livekit_api.DeleteRoomRequest(room=room_name),
            )
        except Exception:
            livekit_closed = False
            logger.exception("Could not close LiveKit room %s after ending the Audio Space", room_name)

        space.is_live = False
        space.ended_at = timezone.now()
        space.save(update_fields=("is_live", "ended_at"))
        return Response({"ended": True, "livekit_closed": livekit_closed})


class AudioSpaceParticipantsView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def _space_and_role(self, request):
        room_name = str(request.data.get("room_name") or request.query_params.get("room_name") or "").strip()
        space = AudioSpace.objects.filter(room_name=room_name, is_live=True).first()
        if not space:
            return None, False
        is_host = space.host_id == request.user.id
        is_cohost = AudioSpaceParticipant.objects.filter(
            audio_space=space,
            identity=f"user-{request.user.id}",
            role=AudioSpaceParticipant.Role.COHOST,
        ).exists()
        if not is_host and not is_cohost:
            return None, False
        return space, is_host

    def get(self, request):
        space, _ = self._space_and_role(request)
        if not space:
            return Response({"detail": "You cannot manage this Audio Space."}, status=status.HTTP_403_FORBIDDEN)
        participants = AudioSpaceParticipant.objects.filter(audio_space=space).order_by("display_name", "identity")
        return Response([{
            "identity": participant.identity,
            "display_name": participant.display_name,
            "role": participant.role,
        } for participant in participants])

    def post(self, request):
        space, is_host = self._space_and_role(request)
        if not space:
            return Response({"detail": "You cannot manage this Audio Space."}, status=status.HTTP_403_FORBIDDEN)

        identity = str(request.data.get("identity", "")).strip()
        role = str(request.data.get("role", "")).strip()
        display_name = str(request.data.get("display_name", "")).strip()[:180]
        if not identity or len(identity) > 180:
            return Response({"identity": ["A valid participant identity is required."]}, status=status.HTTP_400_BAD_REQUEST)
        if identity == f"user-{space.host_id}":
            return Response({"detail": "The host role cannot be changed."}, status=status.HTTP_400_BAD_REQUEST)
        if role not in (AudioSpaceParticipant.Role.SPEAKER, AudioSpaceParticipant.Role.COHOST, "listener", "remove"):
            return Response({"role": ["Choose speaker, cohost, listener, or remove."]}, status=status.HTTP_400_BAD_REQUEST)
        if role == AudioSpaceParticipant.Role.COHOST and not is_host:
            return Response({"detail": "Only the host can appoint co-hosts."}, status=status.HTTP_403_FORBIDDEN)
        if role == AudioSpaceParticipant.Role.COHOST and not re.fullmatch(r"user-\d+", identity):
            return Response({"detail": "Only signed-in participants can be co-hosts."}, status=status.HTTP_400_BAD_REQUEST)

        current_participant = AudioSpaceParticipant.objects.filter(audio_space=space, identity=identity).first()
        if not is_host and current_participant and current_participant.role == AudioSpaceParticipant.Role.COHOST:
            return Response({"detail": "Only the host can manage co-hosts."}, status=status.HTTP_403_FORBIDDEN)

        try:
            if role == "remove":
                _run_livekit_room_call(
                    "remove_participant",
                    livekit_api.RoomParticipantIdentity(room=space.room_name, identity=identity),
                )
                AudioSpaceParticipant.objects.filter(audio_space=space, identity=identity).delete()
                return Response({"identity": identity, "role": "removed"})

            can_publish = role in (AudioSpaceParticipant.Role.SPEAKER, AudioSpaceParticipant.Role.COHOST)
            publish_sources = [
                livekit_models.TrackSource.MICROPHONE,
                livekit_models.TrackSource.CAMERA,
                livekit_models.TrackSource.SCREEN_SHARE,
                livekit_models.TrackSource.SCREEN_SHARE_AUDIO,
            ] if can_publish else []
            _run_livekit_room_call(
                "update_participant",
                livekit_api.UpdateParticipantRequest(
                    room=space.room_name,
                    identity=identity,
                    permission=livekit_api.ParticipantPermission(
                        can_publish=can_publish,
                        can_publish_data=True,
                        can_subscribe=True,
                        can_publish_sources=publish_sources,
                    ),
                ),
            )
        except Exception:
            logger.exception("Could not update Audio Space participant %s in %s", identity, space.room_name)
            return Response({"detail": "Could not update this participant's room permissions."}, status=status.HTTP_502_BAD_GATEWAY)

        if can_publish:
            AudioSpaceParticipant.objects.update_or_create(
                audio_space=space,
                identity=identity,
                defaults={
                    "display_name": display_name,
                    "role": role,
                },
            )
        else:
            AudioSpaceParticipant.objects.filter(audio_space=space, identity=identity).delete()
        return Response({"identity": identity, "display_name": display_name, "role": role})


class ChurchViewSet(viewsets.ModelViewSet):
    queryset = Church.objects.select_related(
        "owner__onboarding",
        "owner__verification_application",
    ).prefetch_related("followers")
    serializer_class = ChurchSerializer
    permission_classes = [IsPastorOwnerOrReadOnly]
    search_fields = ("name", "description", "location", "denomination", "ministry_focus", "owner__first_name", "owner__last_name")
    ordering_fields = ("name", "created_at", "is_featured")
    lookup_field = "slug"

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def follow(self, request, slug=None):
        church = self.get_object()
        if church.followers.filter(id=request.user.id).exists():
            church.followers.remove(request.user)
            FollowPreference.objects.filter(user=request.user, church=church).delete()
            Notification.objects.filter(
                recipient=church.owner,
                dedup_key=f"church-follow-{church.pk}-{request.user.pk}",
            ).delete()
            return Response({"following": False, "bell_mode": "none"})
        church.followers.add(request.user)
        preference, _ = FollowPreference.objects.get_or_create(
            user=request.user,
            church=church,
            defaults={"bell_mode": FollowPreference.BellMode.ALL},
        )
        actor_name = request.user.get_full_name() or request.user.username
        _notify_activity(
            church.owner,
            request.user,
            church=church,
            kind=Notification.Kind.FOLLOW,
            title=f"{actor_name} followed {church.name}",
            body="You have a new follower.",
            link=f"/church/{church.slug}",
            dedup_key=f"church-follow-{church.pk}-{request.user.pk}",
        )
        return Response({"following": True, "bell_mode": preference.bell_mode})

    @action(detail=True, methods=["patch"], url_path="notification-preference", permission_classes=[permissions.IsAuthenticated])
    def notification_preference(self, request, slug=None):
        church = self.get_object()
        if not church.followers.filter(id=request.user.id).exists():
            raise ValidationError({"detail": "Follow this ministry before changing notification preferences."})
        bell_mode = request.data.get("bell_mode")
        if bell_mode not in {
            FollowPreference.BellMode.ALL,
            FollowPreference.BellMode.PERSONALIZED,
            FollowPreference.BellMode.NONE,
        }:
            raise ValidationError({"bell_mode": "Choose all, personalized, or none."})
        preference, _ = FollowPreference.objects.update_or_create(
            user=request.user,
            church=church,
            defaults={"bell_mode": bell_mode},
        )
        return Response({"following": True, "bell_mode": preference.bell_mode})


def _delete_uploaded_files(*urls):
    """Remove files this app stored under uploads/; ignore external URLs."""
    from urllib.parse import unquote, urlparse
    from django.core.files.storage import default_storage

    media_path = urlparse(settings.MEDIA_URL or "/media/").path
    custom_domain = (getattr(settings, "AWS_S3_CUSTOM_DOMAIN", "") or "").strip().rstrip("/")
    custom_domain_url = urlparse(
        custom_domain if "://" in custom_domain else f"//{custom_domain}"
    )
    custom_host = custom_domain_url.hostname
    malformed_domain_path_prefix = (
        f"//{custom_domain_url.netloc}/" if custom_domain_url.netloc else ""
    )
    for url in urls:
        if not url:
            continue
        parsed_url = urlparse(url)
        path = unquote(parsed_url.path)
        if path.startswith(media_path):
            name = path[len(media_path):].lstrip("/")
        elif custom_host and parsed_url.hostname == custom_host:
            name = path.lstrip("/")
        elif (
            malformed_domain_path_prefix
            and parsed_url.hostname == "https"
            and path.startswith(malformed_domain_path_prefix)
        ):
            name = path[len(malformed_domain_path_prefix):]
        else:
            continue
        if name.startswith("uploads/") and ".." not in name:
            try:
                default_storage.delete(name)
            except Exception:
                logger.exception("Could not delete stored file %s", name)


class SermonViewSet(viewsets.ModelViewSet):
    serializer_class = SermonSerializer
    permission_classes = [IsPastorOwnerOrReadOnly]
    search_fields = ("title", "description", "speaker", "category", "church__name")
    ordering_fields = ("published_at", "created_at", "title", "view_count")

    def get_queryset(self):
        scheduled_sermons = list(Sermon.objects.filter(
            is_published=False,
            scheduled_for__isnull=False,
            scheduled_for__lte=timezone.now(),
        ))
        Sermon.objects.filter(pk__in=[sermon.pk for sermon in scheduled_sermons]).update(
            is_published=True,
            published_at=F("scheduled_for"),
        )
        for sermon in scheduled_sermons:
            _notify_followers(
                sermon.church,
                kind=Notification.Kind.NEW_CONTENT,
                title=f"New from {sermon.church.name}",
                body=sermon.title,
                link=f"/video/{sermon.pk}",
                dedup_key=f"sermon-published-{sermon.pk}",
            )
        queryset = Sermon.objects.select_related("church__owner").prefetch_related("saved_by")
        if self.request.query_params.get("mine") == "true":
            if not self.request.user.is_authenticated:
                return queryset.none()
            queryset = queryset.filter(church__owner=self.request.user)
        category = self.request.query_params.get("category")
        if category and category.lower() != "all":
            queryset = queryset.filter(category__iexact=category)
        kind = self.request.query_params.get("kind")
        if kind:
            if kind not in {"video", "audio", "article"}:
                raise ValidationError({"kind": "Choose video, audio, or article."})
            queryset = queryset.filter(kind=kind)
        if self.request.query_params.get("public_only") == "true":
            return queryset.filter(is_published=True, visibility="public")
        if self.request.user.is_authenticated:
            public_content = Q(is_published=True, visibility="public")
            unlisted_detail = Q(is_published=True, visibility="unlisted", pk=self.kwargs.get("pk"))
            return queryset.filter(public_content | unlisted_detail | Q(church__owner=self.request.user)).distinct()
        public_content = Q(is_published=True, visibility="public")
        if self.action == "retrieve":
            public_content |= Q(is_published=True, visibility="unlisted", pk=self.kwargs.get("pk"))
        return queryset.filter(public_content)

    @action(detail=False, methods=["get"], permission_classes=[permissions.AllowAny])
    def discover(self, request):
        surface = request.query_params.get("surface", "home")
        if surface not in {"home", "explore", "sermons", "following"}:
            raise ValidationError({"surface": "Choose home, explore, sermons, or following."})
        if surface == "following" and not request.user.is_authenticated:
            return Response({"detail": "Sign in to view your Following feed."}, status=status.HTTP_401_UNAUTHORIZED)
        if (
            surface != "following"
            and settings.DISCOVERY_ALGORITHM_ENABLED
            and not settings.DISCOVERY_EVENTS_ENABLED
        ):
            return Response(
                {"detail": "Enable playback event ingestion before ranked Discovery."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        queryset = Sermon.objects.select_related("church__owner").filter(
            is_published=True,
            visibility="public",
            kind="video",
        )
        if surface == "following":
            queryset = queryset.filter(church__followers=request.user).distinct()
        elif settings.DISCOVERY_ALGORITHM_ENABLED:
            queryset = queryset.exclude(
                Q(category__icontains="prayer altar") | Q(title__icontains="prayer altar")
            )

        category = request.query_params.get("category", "").strip()
        if category and category.casefold() != "all":
            queryset = queryset.filter(category__iexact=category)
        search = request.query_params.get("search", "").strip()
        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(speaker__icontains=search)
                | Q(category__icontains=search)
                | Q(church__name__icontains=search)
            )

        if surface == "following" or not settings.DISCOVERY_ALGORITHM_ENABLED:
            sermons = queryset.order_by("-published_at", "-created_at")
        else:
            sermons = list(
                queryset.annotate(
                    follower_count=Count("church__followers", distinct=True),
                    qualified_view_count=Count(
                        "playback_sessions__user_id",
                        filter=Q(playback_sessions__is_qualified=True),
                        distinct=True,
                    ),
                )
            )
            sermons = discovery.rank_sermons(
                sermons,
                surface=surface,
                category=category if category.casefold() != "all" else "",
                search=search,
                viewer_id=request.user.pk if request.user.is_authenticated else None,
            )

        page = self.paginate_queryset(sermons)
        if settings.DISCOVERY_ALGORITHM_ENABLED and surface != "following":
            from_page = page if page is not None else sermons
            DiscoveryImpression.objects.bulk_create(
                [
                    DiscoveryImpression(
                        sermon=sermon,
                        church_id=sermon.church_id,
                        viewer=request.user if request.user.is_authenticated else None,
                        surface=surface,
                        config_version=discovery.CONFIG_VERSION,
                        follower_count=getattr(sermon, "_discovery_follower_count", 0),
                        is_fairness_slot=getattr(sermon, "_discovery_is_fairness_slot", False),
                        is_fairness_filled=getattr(sermon, "_discovery_is_fairness_filled", False),
                        cold_start_prior_applied=getattr(
                            sermon, "_discovery_cold_start_prior_applied", False
                        ),
                    )
                    for sermon in from_page
                ]
            )
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        serializer = self.get_serializer(sermons, many=True)
        return Response(serializer.data)

    def perform_create(self, serializer):
        sermon = _save_sermon_for_user(serializer, self.request.user)
        if sermon.is_published and sermon.visibility == "public":
            _notify_followers(
                sermon.church,
                kind=Notification.Kind.NEW_CONTENT,
                title=f"New from {sermon.church.name}",
                body=sermon.title,
                link=f"/video/{sermon.pk}",
                dedup_key=f"sermon-published-{sermon.pk}",
            )

    def perform_update(self, serializer):
        is_publishing = serializer.validated_data.get(
            "is_published", serializer.instance.is_published
        )
        if is_publishing and not serializer.instance.is_published:
            sermon = serializer.save(published_at=timezone.now(), scheduled_for=None)
            if sermon.visibility == "public":
                _notify_followers(
                    sermon.church,
                    kind=Notification.Kind.NEW_CONTENT,
                    title=f"New from {sermon.church.name}",
                    body=sermon.title,
                    link=f"/video/{sermon.pk}",
                    dedup_key=f"sermon-published-{sermon.pk}",
                )
            return
        serializer.save()

    def perform_destroy(self, instance):
        urls = (instance.media_url, instance.thumbnail_url)
        instance.delete()
        transaction.on_commit(lambda: _delete_uploaded_files(*urls))

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def save(self, request, pk=None):
        sermon = self.get_object()
        saved, created = SavedSermon.objects.get_or_create(user=request.user, sermon=sermon)
        if not created:
            saved.delete()
        return Response({"saved": created})


class SermonHeartbeatView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = PlaybackHeartbeatSerializer

    @transaction.atomic
    def post(self, request, sermon_id):
        if not (settings.PLAYBACK_ANALYTICS_ENABLED or settings.DISCOVERY_EVENTS_ENABLED):
            return Response(
                {"detail": "Playback event ingestion is not enabled."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        sermon = get_object_or_404(
            Sermon,
            pk=sermon_id,
            is_published=True,
            visibility="public",
        )
        if sermon.category.casefold() == "prayer altar" or "prayer altar" in sermon.title.casefold():
            raise NotFound()

        serializer = self.get_serializer(data=request.data, context={"sermon": sermon})
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        if PlaybackEvent.objects.filter(event_id=data["event_id"]).exists():
            return Response({"accepted": True, "duplicate": True})

        session, _ = PlaybackSession.objects.select_for_update().get_or_create(
            user=request.user,
            sermon=sermon,
            session_id=data["session_id"],
        )
        if PlaybackEvent.objects.filter(event_id=data["event_id"]).exists():
            return Response({"accepted": True, "duplicate": True})

        now = timezone.now()
        position = data["position_seconds"]
        accepted_seconds = 0
        if session.last_heartbeat_at:
            elapsed = int((now - session.last_heartbeat_at).total_seconds())
            position_delta = position - session.last_position_seconds
            if 5 <= elapsed <= 60 and 0 <= position_delta <= elapsed + 10:
                accepted_seconds = min(elapsed, position_delta)

        try:
            with transaction.atomic():
                PlaybackEvent.objects.create(
                    session=session,
                    event_id=data["event_id"],
                    position_seconds=position,
                    accepted_watch_seconds=accepted_seconds,
                )
        except IntegrityError:
            return Response({"accepted": True, "duplicate": True})

        session.qualified_watch_seconds += accepted_seconds
        session.is_qualified = (
            session.is_qualified
            or session.qualified_watch_seconds >= discovery.QUALIFIED_VIEW_SECONDS
        )
        session.last_position_seconds = position
        session.last_heartbeat_at = now
        session.save(
            update_fields=(
                "qualified_watch_seconds",
                "is_qualified",
                "last_position_seconds",
                "last_heartbeat_at",
            )
        )
        return Response(
            {
                "accepted": True,
                "duplicate": False,
                "qualified_watch_seconds": session.qualified_watch_seconds,
                "qualified_view": session.is_qualified,
            }
        )


class CreatorAnalyticsView(generics.GenericAPIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        time_range = request.query_params.get("range", "28d")
        days_by_range = {"7d": 7, "28d": 28, "90d": 90}
        if time_range != "all" and time_range not in days_by_range:
            raise ValidationError({"range": "Choose 7d, 28d, 90d, or all."})

        now = timezone.now()
        start = now - timedelta(days=days_by_range[time_range]) if time_range != "all" else None
        sermons = Sermon.objects.filter(
            church__owner=request.user,
            is_published=True,
            visibility="public",
        )
        sermon_ids = sermons.values("id")

        all_sessions = PlaybackSession.objects.filter(sermon_id__in=sermon_ids)
        sessions = all_sessions
        if start:
            sessions = sessions.filter(created_at__gte=start, created_at__lt=now)
        session_totals = sessions.aggregate(
            playback_sessions=Count("id"),
            unique_viewers=Count("user_id", distinct=True),
            qualified_sessions=Count("id", filter=Q(is_qualified=True)),
        )

        playback_tracking_enabled = (
            settings.PLAYBACK_ANALYTICS_ENABLED or settings.DISCOVERY_EVENTS_ENABLED
        )
        events = PlaybackEvent.objects.filter(session__sermon_id__in=sermon_ids)
        if start:
            events = events.filter(received_at__gte=start, received_at__lt=now)
        watch_seconds = (
            events.aggregate(total=Sum("accepted_watch_seconds"))["total"] or 0
            if playback_tracking_enabled
            else None
        )

        top_content_rows = list(
            sessions.values("sermon_id", "sermon__title")
            .annotate(
                playback_sessions=Count("id"),
                unique_viewers=Count("user_id", distinct=True),
            )
            .order_by("-playback_sessions", "sermon__title")[:5]
        )
        top_content_events = events.values("session__sermon_id").annotate(
            watch_seconds=Sum("accepted_watch_seconds")
        )
        watch_seconds_by_sermon = {
            item["session__sermon_id"]: item["watch_seconds"] or 0
            for item in top_content_events
        } if playback_tracking_enabled else {}
        top_content = [
            {
                "sermon_id": item["sermon_id"],
                "title": item["sermon__title"],
                "playback_sessions": item["playback_sessions"],
                "unique_viewers": item["unique_viewers"],
                "watch_hours": (
                    round(watch_seconds_by_sermon.get(item["sermon_id"], 0) / 3600, 2)
                    if playback_tracking_enabled else None
                ),
            }
            for item in top_content_rows
        ]

        donation_queryset = Donation.objects.filter(
            church__owner=request.user,
            status=Donation.Status.COMPLETED,
        )
        if start:
            donation_queryset = donation_queryset.filter(created_at__gte=start, created_at__lt=now)
        donation_totals = list(
            donation_queryset.values("currency")
            .annotate(amount=Sum("amount"), donation_count=Count("id"))
            .order_by("currency")
        )

        return Response({
            "range": time_range,
            "period_start": start.isoformat() if start else None,
            "period_end": now.isoformat(),
            "playback_tracking_enabled": playback_tracking_enabled,
            "content": {
                "published_content_count": sermons.count(),
                "lifetime_playback_sessions": (
                    all_sessions.count() if playback_tracking_enabled else None
                ),
                "playback_sessions": session_totals["playback_sessions"],
                "unique_viewers": session_totals["unique_viewers"],
                "qualified_sessions": session_totals["qualified_sessions"],
                "qualified_rate": (
                    session_totals["qualified_sessions"] / session_totals["playback_sessions"]
                    if session_totals["playback_sessions"] else None
                ),
                "watch_seconds": watch_seconds,
                "watch_hours": round(watch_seconds / 3600, 2) if watch_seconds is not None else None,
                "top_content": top_content,
            },
            "giving": {
                "completed_donations": sum(item["donation_count"] for item in donation_totals),
                "totals_by_currency": [
                    {
                        "currency": item["currency"],
                        "amount": format(item["amount"] or 0, ".2f"),
                        "donations": item["donation_count"],
                    }
                    for item in donation_totals
                ],
            },
        })


class SermonShortViewSet(viewsets.ModelViewSet):
    serializer_class = SermonShortSerializer
    permission_classes = [IsPastorOwnerOrReadOnly]
    search_fields = ("title", "speaker", "caption", "church__name")
    ordering_fields = ("created_at", "duration_seconds", "view_count", "like_count")

    def get_queryset(self):
        queryset = SermonShort.objects.select_related("church__owner", "sermon")
        if self.request.query_params.get("mine") == "true":
            if not self.request.user.is_authenticated:
                return queryset.none()
            queryset = queryset.filter(church__owner=self.request.user)
        if self.request.user.is_authenticated:
            return queryset.filter(Q(is_published=True) | Q(church__owner=self.request.user)).distinct()
        return queryset.filter(is_published=True)

    def perform_create(self, serializer):
        user = self.request.user
        church = _resolve_church_for_user(user, serializer.validated_data.get("church"))
        sermon = serializer.validated_data.get("sermon")
        if sermon and sermon.church_id != church.id:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("The linked sermon must belong to the same church.")
        speaker = _uploader_display_name(user)
        serializer.save(church=church, speaker=speaker)

    def perform_destroy(self, instance):
        urls = (instance.video_url, instance.thumbnail_url)
        instance.delete()
        transaction.on_commit(lambda: _delete_uploaded_files(*urls))


class LiveStreamViewSet(viewsets.ModelViewSet):
    queryset = LiveStream.objects.select_related("church__owner", "created_by")
    serializer_class = LiveStreamSerializer
    permission_classes = [IsPastorOwnerOrReadOnly]
    search_fields = ("title", "description", "church__name")
    ordering_fields = ("scheduled_for", "viewer_count", "is_featured")

    def get_queryset(self):
        queryset = super().get_queryset()
        if self.request.query_params.get("mine") == "true":
            if not self.request.user.is_authenticated:
                return queryset.none()
            queryset = queryset.filter(Q(created_by=self.request.user) | Q(church__owner=self.request.user)).distinct()
        stream_status = self.request.query_params.get("status")
        stream_type = self.request.query_params.get("type")
        if stream_status:
            queryset = queryset.filter(status=stream_status)
        if stream_type:
            queryset = queryset.filter(stream_type=stream_type)
        return queryset

    def perform_create(self, serializer):
        church = serializer.validated_data.get("church")
        if church and church.owner_id != self.request.user.id:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You can only create streams for your own church.")
        serializer.save(created_by=self.request.user)

    def _validate_schedule_time(self, serializer):
        scheduled_for = serializer.validated_data.get(
            "scheduled_for",
            getattr(serializer.instance, "scheduled_for", None),
        )
        if scheduled_for is None or scheduled_for <= timezone.now():
            raise ValidationError({"scheduled_for": "Choose a future broadcast time."})

    @action(detail=False, methods=["post"])
    def schedule(self, request):
        serializer = LiveStreamScheduleSerializer(data=request.data, context=self.get_serializer_context())
        serializer.is_valid(raise_exception=True)
        self._validate_schedule_time(serializer)
        stream = serializer.save(
            created_by=request.user,
            status=LiveStream.Status.SCHEDULED,
            stream_type=LiveStream.StreamType.VIDEO,
        )
        return Response(self.get_serializer(stream).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch"])
    def reschedule(self, request, pk=None):
        stream = self.get_object()
        if stream.status != LiveStream.Status.SCHEDULED:
            raise ValidationError({"status": "Only scheduled broadcasts can be edited."})
        serializer = LiveStreamScheduleSerializer(
            stream,
            data=request.data,
            partial=True,
            context=self.get_serializer_context(),
        )
        serializer.is_valid(raise_exception=True)
        self._validate_schedule_time(serializer)
        stream = serializer.save()
        return Response(self.get_serializer(stream).data)

    @action(detail=False, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def start(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        stream = serializer.save(created_by=request.user, status=LiveStream.Status.SCHEDULED)
        ivs_client = None
        channel_arn = ""
        stream_key_arn = ""
        provisioning_stage = "initialize_client"

        try:
            ivs_client = boto3.client("ivs", region_name=settings.AWS_IVS_REGION)
            provisioning_stage = "create_channel"
            channel_response = ivs_client.create_channel(
                name=f"gospread-live-{stream.id}",
                latencyMode="LOW",
                type="STANDARD",
            )
            channel = channel_response["channel"]
            stream_key = channel_response["streamKey"]
            channel_arn = channel["arn"]
            stream_key_arn = stream_key["arn"]

            provisioning_stage = "save_stream"
            stream.ivs_channel_arn = channel_arn
            stream.ivs_stream_key_arn = stream_key_arn
            stream.playback_url = channel["playbackUrl"]
            stream.save(update_fields=("ivs_channel_arn", "ivs_stream_key_arn", "playback_url"))

            response_data = dict(self.get_serializer(stream).data)
            response_data.update({
                "ingest_endpoint": channel["ingestEndpoint"],
                "stream_key": stream_key["value"],
            })
            return Response(response_data, status=status.HTTP_201_CREATED)
        except Exception as error:
            aws_error = getattr(error, "response", {}).get("Error", {})
            error_code = aws_error.get("Code", type(error).__name__)
            logger.exception("Amazon IVS broadcast provisioning failed for stream %s", stream.id)
            if ivs_client and stream_key_arn:
                try:
                    ivs_client.delete_stream_key(arn=stream_key_arn)
                except Exception:
                    logger.exception("Could not remove IVS stream key after provisioning failure")
            if ivs_client and channel_arn:
                try:
                    ivs_client.delete_channel(arn=channel_arn)
                except Exception:
                    logger.exception("Could not remove IVS channel after provisioning failure")
            stream.delete()
            return Response(
                {
                    "detail": f"Amazon IVS {provisioning_stage} failed ({error_code}). Check AWS credentials, IVS permissions, and region.",
                    "code": error_code,
                    "stage": provisioning_stage,
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

    @action(detail=True, methods=["post"])
    def sync(self, request, pk=None):
        stream = self.get_object()
        if stream.status == LiveStream.Status.ENDED or not stream.ivs_channel_arn:
            return Response({"active": False, "status": stream.status})

        try:
            ivs_client = boto3.client("ivs", region_name=settings.AWS_IVS_REGION)
            ivs_stream = ivs_client.get_stream(channelArn=stream.ivs_channel_arn)["stream"]
            is_active = ivs_stream.get("state") == "LIVE"
        except ClientError as error:
            error_code = error.response.get("Error", {}).get("Code", "ClientError")
            if error_code in {"ResourceNotFoundException", "ChannelNotBroadcasting"}:
                is_active = False
            else:
                logger.exception("Amazon IVS status check failed for stream %s", stream.id)
                return Response(
                    {"detail": f"Amazon IVS status check failed ({error_code})."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )
        except Exception as error:
            logger.exception("Amazon IVS status check failed for stream %s", stream.id)
            return Response(
                {"detail": f"Amazon IVS status check failed ({type(error).__name__})."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if is_active and stream.status != LiveStream.Status.LIVE:
            stream.status = LiveStream.Status.LIVE
            stream.started_at = timezone.now()
            stream.save(update_fields=("status", "started_at"))
            _notify_followers(
                stream.church,
                kind=Notification.Kind.LIVE_STARTED,
                title=f"{stream.church.name if stream.church else 'A ministry'} is live",
                body=stream.title,
                link=f"/live/{stream.pk}",
                dedup_key=f"stream-live-{stream.pk}",
            )
        return Response({"active": is_active, "status": stream.status})

    @action(detail=True, methods=["post"])
    def end(self, request, pk=None):
        stream = self.get_object()
        if stream.ivs_channel_arn:
            try:
                ivs_client = boto3.client("ivs", region_name=settings.AWS_IVS_REGION)
                try:
                    ivs_stream = ivs_client.get_stream(channelArn=stream.ivs_channel_arn)["stream"]
                except ClientError as error:
                    error_code = error.response.get("Error", {}).get("Code", "ClientError")
                    if error_code not in {"ResourceNotFoundException", "ChannelNotBroadcasting"}:
                        raise
                    ivs_stream = None
                if ivs_stream and ivs_stream.get("state") == "LIVE":
                    ivs_client.stop_stream(channelArn=stream.ivs_channel_arn)
                if stream.ivs_stream_key_arn:
                    ivs_client.delete_stream_key(arn=stream.ivs_stream_key_arn)
            except Exception:
                logger.exception("Amazon IVS shutdown failed for stream %s", stream.id)
                return Response(
                    {"detail": "Amazon IVS could not stop this broadcast. Please retry."},
                    status=status.HTTP_502_BAD_GATEWAY,
                )

        stream.status = LiveStream.Status.ENDED
        stream.ended_at = timezone.now()
        stream.save(update_fields=("status", "ended_at"))
        stream.live_viewers.filter(is_active=True).update(is_active=False)
        stream.viewer_count = 0
        stream.save(update_fields=("viewer_count",))
        return Response(self.get_serializer(stream).data)

    @action(detail=True, methods=["get", "post"], permission_classes=[permissions.IsAuthenticatedOrReadOnly])
    def chat(self, request, pk=None):
        stream = self.get_object()
        if request.method == "GET":
            queryset = stream.chat_messages.select_related("author").order_by("created_at")
            page = self.paginate_queryset(queryset)
            serializer = LiveStreamChatMessageSerializer(page or queryset, many=True, context={"request": request})
            if page is not None:
                return self.get_paginated_response(serializer.data)
            return Response(serializer.data)

        message_text = str(request.data.get("message", "")).strip()
        if not message_text:
            return Response({"detail": "A message is required."}, status=status.HTTP_400_BAD_REQUEST)
        if len(message_text) > 500:
            return Response({"detail": "Message is too long."}, status=status.HTTP_400_BAD_REQUEST)

        chat_message = LiveStreamChatMessage.objects.create(
            stream=stream,
            author=request.user,
            message=message_text,
            is_host=request.user == stream.created_by,
            is_moderator=request.user.is_staff or request.user == stream.created_by,
        )
        return Response(LiveStreamChatMessageSerializer(chat_message, context={"request": request}).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], permission_classes=[permissions.AllowAny])
    def join(self, request, pk=None):
        stream = self.get_object()
        session_id = str(request.data.get("session_id") or request.session.session_key or f"anon-{timezone.now().timestamp()}").strip()
        if not session_id:
            return Response({"detail": "A session identifier is required."}, status=status.HTTP_400_BAD_REQUEST)

        viewer, created = LiveStreamViewer.objects.get_or_create(
            stream=stream,
            session_id=session_id,
            defaults={"user": request.user if request.user.is_authenticated else None, "is_active": True},
        )
        viewer.user = request.user if request.user.is_authenticated else viewer.user
        viewer.is_active = True
        viewer.save(update_fields=("user", "is_active", "last_seen_at"))

        stream.viewer_count = stream.live_viewers.filter(is_active=True).count()
        stream.save(update_fields=("viewer_count",))
        return Response({"joined": created, "viewer_count": stream.viewer_count, "session_id": session_id})

    @action(detail=True, methods=["post"], permission_classes=[permissions.AllowAny])
    def leave(self, request, pk=None):
        stream = self.get_object()
        session_id = str(request.data.get("session_id") or "").strip()
        if not session_id:
            return Response({"detail": "A session identifier is required."}, status=status.HTTP_400_BAD_REQUEST)

        viewer = stream.live_viewers.filter(session_id=session_id).first()
        if viewer:
            viewer.is_active = False
            viewer.save(update_fields=("is_active", "last_seen_at"))
            stream.viewer_count = stream.live_viewers.filter(is_active=True).count()
            stream.save(update_fields=("viewer_count",))

        return Response({"viewer_count": stream.viewer_count, "left": bool(viewer)})


class ChurchEventViewSet(viewsets.ModelViewSet):
    serializer_class = ChurchEventSerializer
    permission_classes = [IsPastorOwnerOrReadOnly]
    search_fields = ("title", "description", "church__name", "location")
    ordering_fields = ("starts_at", "created_at", "is_featured")

    def get_queryset(self):
        queryset = ChurchEvent.objects.select_related("church", "stream")
        if self.request.query_params.get("upcoming") in ("1", "true", "True"):
            queryset = queryset.filter(starts_at__gte=timezone.now())
        return queryset

    def perform_create(self, serializer):
        church = serializer.validated_data["church"]
        if church.owner_id != self.request.user.id:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You can only create events for your own church.")
        stream = serializer.validated_data.get("stream")
        if stream and stream.church_id != church.id:
            from rest_framework.exceptions import ValidationError
            raise ValidationError("The linked stream must belong to the same church.")
        serializer.save()


class PrayerRequestViewSet(viewsets.ModelViewSet):
    serializer_class = PrayerRequestSerializer
    search_fields = ("body", "church__name")
    ordering_fields = ("created_at",)

    def get_queryset(self):
        queryset = PrayerRequest.objects.select_related("author", "church").prefetch_related("prayed_by", "comments", "comments__author")
        if self.request.user.is_authenticated:
            return queryset.filter(Q(is_public=True) | Q(author=self.request.user)).distinct()
        return queryset.filter(is_public=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def get_permissions(self):
        if self.action in ("update", "partial_update", "destroy"):
            return [permissions.IsAuthenticated(), permissions.IsAdminUser()]
        return [permissions.IsAuthenticatedOrReadOnly()]

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def pray(self, request, pk=None):
        prayer = self.get_object()
        if prayer.prayed_by.filter(id=request.user.id).exists():
            prayer.prayed_by.remove(request.user)
            Notification.objects.filter(
                recipient=prayer.author,
                dedup_key=f"prayer-pray-{prayer.pk}-{request.user.pk}",
            ).delete()
            return Response({"prayed": False, "prayed_count": prayer.prayed_by.count()})
        prayer.prayed_by.add(request.user)
        actor_name = request.user.get_full_name() or request.user.username
        _notify_activity(
            prayer.author,
            request.user,
            church=prayer.church,
            kind=Notification.Kind.PRAYER,
            title=f"{actor_name} prayed for you",
            body=prayer.body[:160],
            link="/prayer-altar",
            dedup_key=f"prayer-pray-{prayer.pk}-{request.user.pk}",
        )
        return Response({"prayed": True, "prayed_count": prayer.prayed_by.count()})

    @action(detail=True, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    def comment(self, request, pk=None):
        prayer = self.get_object()
        serializer = PrayerCommentSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        comment = PrayerComment.objects.create(prayer=prayer, author=request.user, **serializer.validated_data)
        actor_name = request.user.get_full_name() or request.user.username
        _notify_activity(
            prayer.author,
            request.user,
            church=prayer.church,
            kind=Notification.Kind.COMMENT,
            title=f"{actor_name} commented on your prayer",
            body=comment.body[:160],
            link="/prayer-altar",
            dedup_key=f"prayer-comment-{comment.pk}",
        )
        return Response(PrayerCommentSerializer(comment, context={"request": request}).data, status=status.HTTP_201_CREATED)


class CommunityPostViewSet(viewsets.ModelViewSet):
    serializer_class = CommunityPostSerializer
    search_fields = ("title", "content", "scripture_reference", "tags", "church__name", "author__username")
    ordering_fields = ("created_at",)

    def get_queryset(self):
        queryset = CommunityPost.objects.select_related("author", "church").prefetch_related(
            "amen_by", "prayed_by", "glory_by", "bookmarked_by", "comments", "comments__author", "comments__amen_by"
        )
        category = self.request.query_params.get("category")
        if category and category != "all":
            queryset = queryset.filter(category=category)
        return queryset

    def perform_create(self, serializer):
        church = self.request.user.owned_churches.order_by("created_at").first()
        serializer.save(author=self.request.user, church=church)

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def _toggle(self, request, relation, response_key):
        post = self.get_object()
        members = getattr(post, relation)
        active = not members.filter(id=request.user.id).exists()
        if active:
            members.add(request.user)
            actor_name = request.user.get_full_name() or request.user.username
            kind = Notification.Kind.SOCIAL_LIKE
            title = f"{actor_name} reacted to your post"
            dedup_suffix = "amen"
            if relation == "prayed_by":
                kind = Notification.Kind.PRAYER
                title = f"{actor_name} prayed for your post"
                dedup_suffix = "pray"
            elif relation == "glory_by":
                title = f"{actor_name} glorified your post"
                dedup_suffix = "glory"
            elif relation == "bookmarked_by":
                kind = Notification.Kind.BOOKMARK
                title = f"{actor_name} saved your post"
                dedup_suffix = "bookmark"
            _notify_activity(
                post.author,
                request.user,
                church=post.church,
                kind=kind,
                title=title,
                body=post.title or post.content[:160],
                link="/community",
                dedup_key=f"community-{dedup_suffix}-{post.pk}-{request.user.pk}",
            )
        else:
            members.remove(request.user)
            dedup_suffix = {
                "amen_by": "amen",
                "prayed_by": "pray",
                "glory_by": "glory",
                "bookmarked_by": "bookmark",
            }.get(relation)
            if dedup_suffix:
                Notification.objects.filter(
                    recipient=post.author,
                    dedup_key=f"community-{dedup_suffix}-{post.pk}-{request.user.pk}",
                ).delete()
        return Response({response_key: active, f"{response_key}_count": members.count()})

    @action(detail=True, methods=["post"])
    def amen(self, request, pk=None):
        return self._toggle(request, "amen_by", "amens")

    @action(detail=True, methods=["post"])
    def pray(self, request, pk=None):
        return self._toggle(request, "prayed_by", "prayed")

    @action(detail=True, methods=["post"])
    def glory(self, request, pk=None):
        return self._toggle(request, "glory_by", "glory")

    @action(detail=True, methods=["post"])
    def bookmark(self, request, pk=None):
        return self._toggle(request, "bookmarked_by", "bookmarked")

    @action(detail=True, methods=["post"])
    def comment(self, request, pk=None):
        post = self.get_object()
        serializer = CommunityCommentSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        comment = CommunityComment.objects.create(post=post, author=request.user, content=serializer.validated_data["content"])
        actor_name = request.user.get_full_name() or request.user.username
        _notify_activity(
            post.author,
            request.user,
            church=post.church,
            kind=Notification.Kind.COMMENT,
            title=f"{actor_name} commented on your post",
            body=comment.content[:160],
            link="/community",
            dedup_key=f"community-comment-{comment.pk}",
        )
        return Response(CommunityCommentSerializer(comment, context={"request": request}).data, status=status.HTTP_201_CREATED)


class GivingFundViewSet(viewsets.ModelViewSet):
    serializer_class = GivingFundSerializer
    permission_classes = [IsPastorOwnerOrReadOnly]
    search_fields = ("name", "description", "church__name")
    ordering_fields = ("sort_order", "name", "created_at")

    def get_queryset(self):
        queryset = GivingFund.objects.select_related("church").annotate(
            raised_amount=Coalesce(
                Sum("donations__amount", filter=Q(donations__status=Donation.Status.COMPLETED)),
                Value(0),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            ),
            donor_count=Count("donations__donor", filter=Q(donations__status=Donation.Status.COMPLETED), distinct=True),
        ).order_by("sort_order", "name")
        if self.request.query_params.get("active") in ("1", "true", "True"):
            queryset = queryset.filter(is_active=True)
        return queryset

    def perform_create(self, serializer):
        church = serializer.validated_data["church"]
        if church.owner_id != self.request.user.id:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You can only create giving funds for your own church.")
        serializer.save()


class PayoutAccountViewSet(viewsets.ModelViewSet):
    serializer_class = PayoutAccountSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return PayoutAccount.objects.filter(owner=self.request.user)

    @transaction.atomic
    def _save(self, serializer, **extra):
        instance = serializer.save(**extra)
        owned = PayoutAccount.objects.filter(owner=self.request.user)
        if instance.is_primary:
            owned.exclude(pk=instance.pk).update(is_primary=False)
        elif not owned.filter(is_primary=True).exists():
            instance.is_primary = True
            instance.save(update_fields=["is_primary"])

    def perform_create(self, serializer):
        self._save(serializer, owner=self.request.user)

    def perform_update(self, serializer):
        self._save(serializer)


class DonationViewSet(viewsets.ModelViewSet):
    serializer_class = DonationSerializer
    search_fields = ("donor_name", "donor_email", "fund__name", "church__name", "payment_reference")
    ordering_fields = ("created_at", "amount", "status")

    def get_queryset(self):
        queryset = Donation.objects.select_related("church", "fund", "donor")
        if not self.request.user.is_authenticated:
            return queryset.filter(is_anonymous=False, status=Donation.Status.COMPLETED)
        # Allow authenticated users to see donations they've made and donations for churches they own.
        return queryset.filter(Q(church__owner=self.request.user) | Q(donor=self.request.user)).distinct()

    def get_permissions(self):
        if self.action in ("update", "partial_update", "destroy"):
            return [permissions.IsAuthenticated(), permissions.IsAdminUser()]
        return [permissions.IsAuthenticatedOrReadOnly()]

    def perform_create(self, serializer):
        donor = self.request.user if self.request.user.is_authenticated else None
        serializer.save(donor=donor)

    def _resolve_checkout_church(self, serializer):
        church = serializer.validated_data.get("church")
        if church:
            return church
        user = self.request.user
        if user.is_authenticated:
            church = user.owned_churches.order_by("created_at").first()
            if church:
                return church
        church = Church.objects.order_by("created_at").first()
        if church:
            return church
        from rest_framework.exceptions import ValidationError
        raise ValidationError("Create a church before accepting donations.")

    @action(detail=False, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    @transaction.atomic
    def checkout(self, request):
        serializer = DonationCheckoutSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        church = self._resolve_checkout_church(serializer)
        fund = serializer.validated_data.get("fund")
        if fund is None:
            fund_name = serializer.validated_data["fund_name"].strip()
            fund, _ = GivingFund.objects.get_or_create(
                church=church,
                name=fund_name,
                defaults={"description": "Created from donor checkout.", "is_active": True},
            )
        donation = Donation.objects.create(
            church=church,
            fund=fund,
            donor=request.user if request.user.is_authenticated else None,
            donor_name=serializer.validated_data.get("donor_name", "").strip(),
            donor_email=serializer.validated_data.get("donor_email", "").strip(),
            amount=serializer.validated_data["amount"],
            currency=serializer.validated_data["currency"],
            frequency=serializer.validated_data["frequency"],
            status=Donation.Status.PENDING,
            is_anonymous=serializer.validated_data["is_anonymous"],
        )
        checkout = PaymentGatewayCheckout.objects.create(
            donation=donation,
            provider=serializer.validated_data["provider"],
            status=PaymentGatewayCheckout.Status.PENDING,
            metadata={"return_url": serializer.validated_data.get("return_url", "")},
        )
        checkout.checkout_url = request.build_absolute_uri(f"/donations/checkout/{checkout.gateway_reference}/")
        checkout.save(update_fields=["checkout_url"])
        return Response(PaymentGatewayCheckoutSerializer(checkout, context={"request": request}).data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=["post"], permission_classes=[permissions.IsAuthenticated])
    @transaction.atomic
    def confirm(self, request):
        reference = request.data.get("gateway_reference")
        if not reference:
            return Response({"gateway_reference": ["This field is required."]}, status=status.HTTP_400_BAD_REQUEST)
        try:
            checkout = PaymentGatewayCheckout.objects.select_related("donation").get(gateway_reference=reference)
        except PaymentGatewayCheckout.DoesNotExist:
            return Response({"gateway_reference": ["Checkout was not found."]}, status=status.HTTP_404_NOT_FOUND)
        checkout.status = PaymentGatewayCheckout.Status.PAID
        checkout.save(update_fields=["status", "updated_at"])
        checkout.donation.status = Donation.Status.COMPLETED
        checkout.donation.payment_reference = str(checkout.gateway_reference)
        checkout.donation.save(update_fields=["status", "payment_reference"])
        return Response(PaymentGatewayCheckoutSerializer(checkout, context={"request": request}).data)


class WorshipSongViewSet(viewsets.ModelViewSet):
    serializer_class = WorshipSongSerializer
    permission_classes = [IsPastorOwnerOrReadOnly]
    search_fields = ("title", "author", "church__name")
    ordering_fields = ("title", "created_at", "updated_at")

    def get_queryset(self):
        queryset = WorshipSong.objects.select_related("church").prefetch_related("slides")
        if self.request.user.is_authenticated:
            return queryset.filter(Q(is_active=True) | Q(church__owner=self.request.user)).distinct()
        return queryset.filter(is_active=True)

    def perform_create(self, serializer):
        church = serializer.validated_data["church"]
        if church.owner_id != self.request.user.id:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("You can only create worship songs for your own church.")
        serializer.save()


class SavedSermonViewSet(viewsets.ModelViewSet):
    serializer_class = SavedSermonSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return SavedSermon.objects.filter(user=self.request.user).select_related(
            "sermon", "sermon__church__owner"
        )

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)


class WatchProgressViewSet(viewsets.ModelViewSet):
    serializer_class = WatchProgressSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return WatchProgress.objects.filter(user=self.request.user).select_related("sermon", "sermon__church")

    def perform_create(self, serializer):
        progress, _ = WatchProgress.objects.update_or_create(
            user=self.request.user,
            sermon=serializer.validated_data["sermon"],
            defaults={
                "position_seconds": serializer.validated_data.get("position_seconds", 0),
                "completed": serializer.validated_data.get("completed", False),
            },
        )
        serializer.instance = progress