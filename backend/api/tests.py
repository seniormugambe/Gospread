from datetime import timedelta
from io import StringIO
from pathlib import Path
import tempfile
from unittest.mock import patch
from urllib.parse import urlparse
from uuid import uuid4

from botocore.exceptions import ClientError
from django.contrib.admin.sites import site
from django.contrib.auth.tokens import default_token_generator
from django.core import mail
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import RequestFactory, override_settings
from django.urls import reverse
from django.utils.encoding import force_bytes
from django.utils import timezone
from django.utils.http import urlsafe_base64_encode
from rest_framework import status
from rest_framework.test import APITestCase

from .models import (
    AudioSpace, AudioSpaceParticipant, Church, ChurchEvent, CommunityPost, Donation, FeedbackSubmission, GivingFund, LiveStream,
    DiscoveryImpression, FollowPreference, Notification, NotificationPreference, OnboardingProfile, PaymentGatewayCheckout, PlaybackEvent, PlaybackSession, Scripture, Sermon,
    SermonShort, SermonUploadSession, User, VerificationApplication, VerificationStatusHistory,
)
from .verification import email_verification_token_generator
from .views import _delete_uploaded_files, _generate_personalized_summaries, _notify_followers


class NotificationTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username="owner", email="owner@example.com", password="StrongPass123!",
        )
        self.follower = User.objects.create_user(
            username="follower", email="follower@example.com", password="StrongPass123!",
        )
        self.church = Church.objects.create(name="Grace Church", slug="grace-church", owner=self.owner)

    def test_follow_preference_and_notification_inbox(self):
        self.client.force_authenticate(self.follower)
        followed = self.client.post("/api/v1/churches/grace-church/follow/")
        self.assertEqual(followed.status_code, status.HTTP_200_OK)
        self.assertTrue(followed.data["following"])

        preference = self.client.patch(
            "/api/v1/churches/grace-church/notification-preference/",
            {"bell_mode": "none"},
            format="json",
        )
        self.assertEqual(preference.status_code, status.HTTP_200_OK)
        self.assertEqual(preference.data["bell_mode"], "none")

        account_preferences = NotificationPreference.objects.create(
            user=self.follower,
            daily_rhema_alerts=False,
        )
        self.assertTrue(account_preferences.pk)

        Notification.objects.create(
            recipient=self.follower,
            church=self.church,
            kind=Notification.Kind.NEW_CONTENT,
            title="A new sermon",
            body="Hope in difficult times",
        )
        inbox = self.client.get("/api/v1/notifications/")
        self.assertEqual(inbox.status_code, status.HTTP_200_OK)
        self.assertEqual(inbox.data["unread_count"], 1)

        notification_id = inbox.data["notifications"][0]["id"]
        read = self.client.post(f"/api/v1/notifications/{notification_id}/read/")
        self.assertEqual(read.status_code, status.HTTP_200_OK)
        inbox = self.client.get("/api/v1/notifications/")
        self.assertEqual(inbox.data["unread_count"], 0)

    def test_notification_preferences_api(self):
        self.client.force_authenticate(self.follower)
        response = self.client.patch(
            "/api/v1/notifications/preferences/",
            {
                "daily_rhema_alerts": False,
                "prayer_update_alerts": False,
                "live_broadcast_alerts": False,
                "morning_reminder_time": "07:15",
            },
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        preference = NotificationPreference.objects.get(user=self.follower)
        self.assertFalse(preference.daily_rhema_alerts)
        self.assertFalse(preference.prayer_update_alerts)
        self.assertFalse(preference.live_broadcast_alerts)
        self.assertEqual(preference.morning_reminder_time.strftime("%H:%M"), "07:15")

    def test_muted_follower_does_not_receive_published_content_notification(self):
        self.church.followers.add(self.follower)
        FollowPreference.objects.create(
            user=self.follower,
            church=self.church,
            bell_mode=FollowPreference.BellMode.NONE,
        )
        sermon = Sermon.objects.create(
            church=self.church,
            speaker="Pastor",
            title="Muted sermon",
            is_published=True,
            published_at=timezone.now(),
            visibility="public",
        )
        _notify_followers(
            self.church,
            kind=Notification.Kind.NEW_CONTENT,
            title="New sermon",
            body=sermon.title,
        )
        self.assertFalse(Notification.objects.filter(recipient=self.follower).exists())

    def test_personalized_follower_does_not_receive_immediate_notification(self):
        self.church.followers.add(self.follower)
        FollowPreference.objects.create(
            user=self.follower,
            church=self.church,
            bell_mode=FollowPreference.BellMode.PERSONALIZED,
        )
        sermon = Sermon.objects.create(
            church=self.church,
            speaker="Pastor",
            title="Highlighted sermon",
            is_published=True,
            published_at=timezone.now(),
            visibility="public",
        )
        _notify_followers(
            self.church,
            kind=Notification.Kind.NEW_CONTENT,
            title="New sermon",
            body=sermon.title,
            link=f"/video/{sermon.pk}",
        )
        self.assertFalse(Notification.objects.filter(recipient=self.follower).exists())

    def test_personalized_follower_receives_daily_and_weekly_summaries(self):
        self.church.followers.add(self.follower)
        FollowPreference.objects.create(
            user=self.follower,
            church=self.church,
            bell_mode=FollowPreference.BellMode.PERSONALIZED,
        )
        sermon = Sermon.objects.create(
            church=self.church,
            speaker="Pastor",
            title="Highlighted sermon",
            is_published=True,
            published_at=timezone.now(),
            visibility="public",
            is_featured=True,
        )

        _generate_personalized_summaries(self.follower)

        summaries = Notification.objects.filter(
            recipient=self.follower,
            kind__in=[
                Notification.Kind.DAILY_DIGEST,
                Notification.Kind.WEEKLY_DIGEST,
            ],
        )
        self.assertEqual(summaries.count(), 2)
        self.assertTrue(summaries.filter(kind=Notification.Kind.DAILY_DIGEST, body__contains=sermon.title).exists())
        self.assertTrue(summaries.filter(kind=Notification.Kind.WEEKLY_DIGEST, body__contains=sermon.title).exists())

    def test_follow_and_comment_create_activity_notifications(self):
        post = CommunityPost.objects.create(
            author=self.follower,
            church=self.church,
            category=CommunityPost.Category.TESTIMONY,
            title="My testimony",
            content="Faith lifted me.",
        )

        self.client.force_authenticate(self.owner)
        comment = self.client.post(
            f"/api/v1/community/posts/{post.pk}/comment/",
            {"content": "Praise God!"},
            format="json",
        )
        self.assertEqual(comment.status_code, status.HTTP_201_CREATED)
        activity = Notification.objects.filter(
            recipient=self.follower,
            kind=Notification.Kind.COMMENT,
        ).first()
        self.assertIsNotNone(activity)
        self.assertEqual(activity.actor, self.owner)
        self.assertIn("commented", activity.title)

        self.client.force_authenticate(self.follower)
        follow = self.client.post("/api/v1/churches/grace-church/follow/")
        self.assertEqual(follow.status_code, status.HTTP_200_OK)
        follow_activity = Notification.objects.filter(
            recipient=self.owner,
            kind=Notification.Kind.FOLLOW,
        ).first()
        self.assertIsNotNone(follow_activity)
        self.assertEqual(follow_activity.actor, self.follower)


class PublicProfileTests(APITestCase):
    def test_public_profile_contains_only_public_fields(self):
        user = User.objects.create_user(
            username="mary.kamau", email="mary-private@example.com", password="StrongPass123!",
            first_name="Mary", last_name="Kamau", bio="Sharing music", role=User.Role.ARTISTE,
            avatar_url="https://example.com/avatar.jpg",
        )

        response = self.client.get("/api/v1/profiles/mary.kamau/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data, {
            "username": user.username,
            "name": "Mary Kamau",
            "avatar_url": user.avatar_url,
            "bio": user.bio,
            "role": user.role,
            "verified": False,
            "media": [],
        })

    def test_public_profile_includes_only_owners_published_public_audio_and_video(self):
        owner = User.objects.create_user(
            username="media-owner", email="media-owner@example.com", password="StrongPass123!",
        )
        other_user = User.objects.create_user(
            username="other-owner", email="other-owner@example.com", password="StrongPass123!",
        )
        church = Church.objects.create(name="Owner Ministry", slug="owner-ministry", owner=owner)
        other_church = Church.objects.create(name="Other Ministry", slug="other-ministry", owner=other_user)
        public_video = Sermon.objects.create(
            church=church, title="Public video", speaker="Owner", kind=Sermon.Kind.VIDEO,
            media_url="https://media.example.com/public-video.mp4", is_published=True,
            visibility="public", published_at=timezone.now(),
        )
        public_audio = Sermon.objects.create(
            church=church, title="Public audio", speaker="Owner", kind=Sermon.Kind.AUDIO,
            media_url="https://media.example.com/public-audio.mp3", is_published=True,
            visibility="public", published_at=timezone.now(),
        )
        hidden_sermons = [
            Sermon.objects.create(
                church=church, title="Private", speaker="Owner", kind=Sermon.Kind.VIDEO,
                media_url="https://media.example.com/private.mp4", is_published=True, visibility="private",
            ),
            Sermon.objects.create(
                church=church, title="Unlisted", speaker="Owner", kind=Sermon.Kind.AUDIO,
                media_url="https://media.example.com/unlisted.mp3", is_published=True, visibility="unlisted",
            ),
            Sermon.objects.create(
                church=church, title="Draft", speaker="Owner", kind=Sermon.Kind.VIDEO,
                media_url="https://media.example.com/draft.mp4", is_published=False, visibility="public",
            ),
            Sermon.objects.create(
                church=other_church, title="Other user's video", speaker="Other", kind=Sermon.Kind.VIDEO,
                media_url="https://media.example.com/other.mp4", is_published=True, visibility="public",
            ),
        ]

        response = self.client.get(f"/api/v1/profiles/{owner.username}/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        media_ids = {item["id"] for item in response.data["media"]}
        self.assertEqual(
            media_ids,
            {public_video.id, public_audio.id},
        )
        self.assertFalse(media_ids & {sermon.id for sermon in hidden_sermons})
        self.assertTrue(all(item["kind"] in {"video", "audio"} for item in response.data["media"]))

    def test_missing_and_inactive_profiles_are_not_available(self):
        User.objects.create_user(
            username="inactive", email="inactive@example.com", password="StrongPass123!", is_active=False,
        )

        for username in ("missing", "inactive"):
            response = self.client.get(f"/api/v1/profiles/{username}/")
            self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_anonymous_post_does_not_expose_a_profile_handle_or_avatar(self):
        user = User.objects.create_user(
            username="private-person", email="private@example.com", password="StrongPass123!",
            avatar_url="https://example.com/private.jpg",
        )
        church = Church.objects.create(name="Private Church", slug="private-church", owner=user)
        post = CommunityPost.objects.create(
            author=user, church=church, category=CommunityPost.Category.PRAYER,
            content="A prayer", is_anonymous=True,
        )

        response = self.client.get(f"/api/v1/community/posts/{post.pk}/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["author_name"], "Kingdom Intercessor")
        self.assertEqual(response.data["author_handle"], "")
        self.assertEqual(response.data["author_avatar"], "")
        self.assertEqual(response.data["author_role"], "Anonymous")
        self.assertEqual(response.data["author_church"], "Global Fellowship")

    def test_directory_entry_uses_actual_username_for_profile_link(self):
        user = User.objects.create_user(
            username="mary.kamau", email="directory@example.com", password="StrongPass123!",
            first_name="Mary", last_name="Kamau", role=User.Role.ARTISTE,
        )

        response = self.client.get("/api/v1/directory/?category=artistes")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["id"], f"user-{user.id}")
        self.assertEqual(response.data[0]["handle"], "@mary.kamau")


class FeedbackSubmissionTests(APITestCase):
    def test_guest_can_submit_feedback(self):
        response = self.client.post("/api/v1/feedback/", {
            "category": "suggestion",
            "message": "Please add a way to filter sermons by language.",
            "contact_email": "listener@example.com",
            "page_path": "/sermons",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        submission = FeedbackSubmission.objects.get()
        self.assertIsNone(submission.user)
        self.assertEqual(submission.category, "suggestion")
        self.assertEqual(submission.contact_email, "listener@example.com")
        self.assertEqual(submission.page_path, "/sermons")

    def test_authenticated_submission_is_associated_with_user(self):
        user = User.objects.create_user(
            username="feedback-user", email="feedback@example.com", password="StrongPass123!",
        )
        self.client.force_authenticate(user)

        response = self.client.post("/api/v1/feedback/", {
            "category": "bug",
            "message": "The player stopped after opening the transcript.",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(FeedbackSubmission.objects.get().user, user)

    def test_feedback_requires_valid_category_and_message(self):
        response = self.client.post("/api/v1/feedback/", {
            "category": "complaint",
            "message": "",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(FeedbackSubmission.objects.exists())


class AuthenticationTests(APITestCase):
    def test_pastor_signup_creates_church_and_can_login(self):
        response = self.client.post(reverse("signup"), {
            "email": "pastor@example.com",
            "password": "StrongPass123!",
            "name": "Mary Kamau",
            "church_name": "Grace Community",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Church.objects.filter(name="Grace Community", owner__email="pastor@example.com").exists())

        token = self.client.post(reverse("token"), {
            "email": "pastor@example.com",
            "password": "StrongPass123!",
        }, format="json")
        self.assertEqual(token.status_code, status.HTTP_200_OK)
        self.assertIn("access", token.data)
        self.assertEqual(token.data["user"]["church_name"], "Grace Community")

    def test_signup_returns_tokens_for_frontend_session(self):
        response = self.client.post(reverse("signup"), {
            "email": "new-member@example.com",
            "password": "StrongPass123!",
            "name": "New Member",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertEqual(response.data["user"]["email"], "new-member@example.com")

    @override_settings(
        EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
        FRONTEND_URL="https://gospread.example",
    )
    def test_password_reset_email_can_set_a_new_password(self):
        user = User.objects.create_user(
            username="reset-member",
            email="reset@example.com",
            password="StrongPass123!",
        )

        response = self.client.post(
            reverse("password-reset"),
            {"email": user.email},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)
        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        self.assertIn(
            f"https://gospread.example/?password_reset_uid={uid}&password_reset_token={token}",
            mail.outbox[0].body,
        )

        confirmation = self.client.post(
            reverse("password-reset-confirm"),
            {
                "uid": uid,
                "token": token,
                "new_password": "NewSecurePass456!",
            },
            format="json",
        )

        user.refresh_from_db()
        self.assertEqual(confirmation.status_code, status.HTTP_200_OK)
        self.assertTrue(user.check_password("NewSecurePass456!"))

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_password_reset_response_does_not_reveal_unknown_emails(self):
        response = self.client.post(
            reverse("password-reset"),
            {"email": "not-registered@example.com"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("If an account exists", response.data["detail"])
        self.assertEqual(mail.outbox, [])

    @override_settings(EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_password_reset_reports_email_delivery_failure(self):
        User.objects.create_user(
            username="reset-mail-failure",
            email="reset-mail-failure@example.com",
            password="StrongPass123!",
        )

        with patch("django.core.mail.EmailMultiAlternatives.send", side_effect=OSError("SMTP unavailable")):
            response = self.client.post(
                reverse("password-reset"),
                {"email": "reset-mail-failure@example.com"},
                format="json",
            )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(
            response.data["detail"],
            "Unable to send a password reset email right now. Please try again later.",
        )

    def test_password_reset_rejects_an_invalid_token(self):
        user = User.objects.create_user(
            username="reset-invalid",
            email="reset-invalid@example.com",
            password="StrongPass123!",
        )
        response = self.client.post(
            reverse("password-reset-confirm"),
            {
                "uid": urlsafe_base64_encode(force_bytes(user.pk)),
                "token": "invalid-token",
                "new_password": "NewSecurePass456!",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        user.refresh_from_db()
        self.assertTrue(user.check_password("StrongPass123!"))

    def test_invalid_login_does_not_authenticate(self):
        User.objects.create_user(username="member", email="member@example.com", password="StrongPass123!")

        response = self.client.post(reverse("token"), {
            "email": "member@example.com",
            "password": "wrong-password",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_congregant_signup_does_not_create_church(self):
        response = self.client.post(reverse("signup"), {
            "email": "member@example.com",
            "password": "StrongPass123!",
            "name": "John Member",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(User.objects.filter(email="member@example.com").exists())
        self.assertEqual(Church.objects.count(), 0)

    def test_me_requires_authentication(self):
        response = self.client.get(reverse("me"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_profile_update_persists_uploaded_avatar_and_profile_fields(self):
        user = User.objects.create_user(
            username="profile-member", email="profile@example.com", password="StrongPass123!",
        )
        church = Church.objects.create(name="Profile Church", slug="profile-church", owner=user)
        sermon = Sermon.objects.create(
            church=church, title="Profile sermon", speaker="Old Speaker",
            kind=Sermon.Kind.VIDEO, media_url="https://example.com/sermon.mp4",
        )
        short = SermonShort.objects.create(
            church=church, title="Profile short", speaker="Old Speaker",
            thumbnail_url="https://example.com/short.jpg", is_published=True,
        )
        self.client.force_authenticate(user)

        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            response = self.client.patch(reverse("me"), {
                "username": "updated-member",
                "first_name": "Updated",
                "last_name": "Member",
                "bio": "A new profile bio",
                "church_name_update": "Renamed Community",
                "avatar": SimpleUploadedFile("avatar.png", b"image data", content_type="image/png"),
            }, format="multipart")
            avatar_path = urlparse(response.data["avatar_url"]).path.removeprefix("/media/")
            with default_storage.open(avatar_path, "rb") as avatar:
                stored_avatar = avatar.read()

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertEqual(user.username, "updated-member")
        self.assertEqual(user.first_name, "Updated")
        self.assertEqual(user.last_name, "Member")
        self.assertEqual(user.bio, "A new profile bio")
        self.assertIn("/uploads/avatars/", user.avatar_url)
        self.assertEqual(response.data["avatar_url"], user.avatar_url)
        self.assertEqual(stored_avatar, b"image data")
        church.refresh_from_db()
        self.assertEqual(church.name, "Renamed Community")
        self.assertEqual(response.data["church_name"], "Renamed Community")
        sermon.refresh_from_db()
        short.refresh_from_db()
        self.assertEqual(sermon.speaker, "Updated Member")
        self.assertEqual(short.speaker, "Updated Member")

    def test_logout_blacklists_refresh_token(self):
        User.objects.create_user(username="member", email="logout@example.com", password="StrongPass123!")
        token = self.client.post(reverse("token"), {"email": "LOGOUT@example.com", "password": "StrongPass123!"}, format="json")

        logout = self.client.post(reverse("logout"), {"refresh": token.data["refresh"]}, format="json")
        reuse = self.client.post(reverse("token-refresh"), {"refresh": token.data["refresh"]}, format="json")

        self.assertEqual(logout.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(reuse.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_rotates_token_and_rejects_reuse(self):
        User.objects.create_user(username="refresh-member", email="refresh@example.com", password="StrongPass123!")
        token = self.client.post(reverse("token"), {
            "email": "refresh@example.com",
            "password": "StrongPass123!",
        }, format="json")
        original_refresh = token.data["refresh"]

        refreshed = self.client.post(reverse("token-refresh"), {"refresh": original_refresh}, format="json")
        reused = self.client.post(reverse("token-refresh"), {"refresh": original_refresh}, format="json")

        self.assertEqual(refreshed.status_code, status.HTTP_200_OK)
        self.assertIn("access", refreshed.data)
        self.assertNotEqual(refreshed.data["refresh"], original_refresh)
        self.assertEqual(reused.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_refresh_for_deleted_user_returns_unauthorized(self):
        user = User.objects.create_user(username="deleted-refresh", email="deleted-refresh@example.com", password="StrongPass123!")
        token = self.client.post(reverse("token"), {
            "email": "deleted-refresh@example.com",
            "password": "StrongPass123!",
        }, format="json")
        User.objects.filter(pk=user.pk).delete()

        response = self.client.post(reverse("token-refresh"), {"refresh": token.data["refresh"]}, format="json")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class VerificationTests(APITestCase):
    def test_signup_sends_email_verification_link(self):
        with override_settings(
            EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend",
            FRONTEND_URL="https://gospread.example",
        ):
            response = self.client.post(reverse("signup"), {
                "email": "verification@example.com",
                "password": "StrongPass123!",
                "name": "Verification User",
            }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["email_verification_sent"])
        self.assertFalse(response.data["user"]["email_verified"])
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn("email_verify_uid=", mail.outbox[0].body)
        self.assertIn("email_verify_token=", mail.outbox[0].body)

    def test_valid_email_verification_link_marks_email_verified(self):
        user = User.objects.create_user(
            username="verified-email", email="verified@example.com", password="StrongPass123!",
        )
        response = self.client.post(reverse("email-verification-confirm"), {
            "uid": urlsafe_base64_encode(force_bytes(user.pk)),
            "token": email_verification_token_generator.make_token(user),
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        user.refresh_from_db()
        self.assertIsNotNone(user.email_verified_at)

    def test_invalid_email_verification_link_is_rejected(self):
        user = User.objects.create_user(
            username="invalid-verification", email="invalid-verification@example.com", password="StrongPass123!",
        )
        response = self.client.post(reverse("email-verification-confirm"), {
            "uid": urlsafe_base64_encode(force_bytes(user.pk)),
            "token": default_token_generator.make_token(user),
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        user.refresh_from_db()
        self.assertIsNone(user.email_verified_at)

    def test_application_requires_verified_email_and_onboarding(self):
        user = User.objects.create_user(
            username="applicant", email="applicant@example.com", password="StrongPass123!",
        )
        self.client.force_authenticate(user)

        response = self.client.post(reverse("verification-application"), {
            "track": "creator",
            "official_profile_url": "https://example.com/creator",
            "authorization_confirmed": True,
            "privacy_notice_acknowledged": True,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(VerificationApplication.objects.exists())

    def test_onboarding_does_not_grant_badge_and_application_starts_pending(self):
        user = User.objects.create_user(
            username="new-artiste", email="artiste@example.com", password="StrongPass123!",
            role=User.Role.ARTISTE, email_verified_at=timezone.now(),
        )
        OnboardingProfile.objects.create(
            user=user,
            track=OnboardingProfile.Track.ARTISTE,
            answers={"stage_name": "New Voice"},
        )
        self.client.force_authenticate(user)

        response = self.client.post(reverse("verification-application"), {
            "track": "artiste",
            "official_profile_url": "https://example.com/new-voice",
            "evidence_urls": ["https://music.example.com/new-voice"],
            "authorization_confirmed": True,
            "privacy_notice_acknowledged": True,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], VerificationApplication.Status.PENDING)
        self.assertEqual(len(response.data["status_history"]), 1)
        directory = self.client.get("/api/v1/directory/?category=artistes")
        self.assertFalse(directory.data[0]["verified"])

    def test_rejected_application_can_be_resubmitted_after_corrections(self):
        user = User.objects.create_user(
            username="returning-applicant", email="returning@example.com", password="StrongPass123!",
            email_verified_at=timezone.now(),
        )
        OnboardingProfile.objects.create(user=user, track=OnboardingProfile.Track.CREATOR, answers={})
        application = VerificationApplication.objects.create(
            user=user,
            track=VerificationApplication.Track.CREATOR,
            status=VerificationApplication.Status.REJECTED,
            decision_reason="Provide an official creator channel.",
            authorization_confirmed=True,
        )
        VerificationStatusHistory.objects.create(
            application=application,
            status=VerificationApplication.Status.REJECTED,
            reason=application.decision_reason,
        )
        self.client.force_authenticate(user)

        response = self.client.post(reverse("verification-application"), {
            "track": "creator",
            "official_profile_url": "https://example.com/creator-channel",
            "authorization_confirmed": True,
            "privacy_notice_acknowledged": True,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], VerificationApplication.Status.PENDING)
        self.assertEqual(
            [item["status"] for item in response.data["status_history"]],
            [VerificationApplication.Status.REJECTED, VerificationApplication.Status.PENDING],
        )

    def test_rejected_application_can_be_appealed_with_new_evidence(self):
        user = User.objects.create_user(
            username="appealing-applicant", email="appealing@example.com", password="StrongPass123!",
            email_verified_at=timezone.now(),
        )
        OnboardingProfile.objects.create(user=user, track=OnboardingProfile.Track.CREATOR, answers={})
        application = VerificationApplication.objects.create(
            user=user,
            track=VerificationApplication.Track.CREATOR,
            status=VerificationApplication.Status.REJECTED,
            decision_reason="The submitted channel could not be confirmed.",
            authorization_confirmed=True,
            evidence_purged_at=timezone.now(),
        )
        VerificationStatusHistory.objects.create(
            application=application,
            status=VerificationApplication.Status.REJECTED,
            reason=application.decision_reason,
        )
        self.client.force_authenticate(user)

        missing_evidence = self.client.post(reverse("verification-appeal"), {
            "reason": "I have new channel evidence.",
        }, format="json")
        self.assertEqual(missing_evidence.status_code, status.HTTP_400_BAD_REQUEST)

        response = self.client.post(reverse("verification-appeal"), {
            "reason": "I have new channel evidence.",
            "evidence_urls": ["https://example.com/creator"],
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["status"], VerificationApplication.Status.PENDING)
        self.assertEqual(response.data["appeal_reason"], "I have new channel evidence.")
        self.assertEqual(response.data["appeal_evidence_urls"], ["https://example.com/creator"])
        self.assertEqual(response.data["status_history"][-1]["reason"], "I have new channel evidence.")

    def test_only_approved_application_adds_directory_badge(self):
        owner = User.objects.create_user(
            username="approved-artiste", email="approved@example.com", password="StrongPass123!",
            role=User.Role.ARTISTE, email_verified_at=timezone.now(),
        )
        OnboardingProfile.objects.create(
            user=owner,
            track=OnboardingProfile.Track.ARTISTE,
            answers={},
        )
        application = VerificationApplication.objects.create(
            user=owner,
            track=VerificationApplication.Track.ARTISTE,
            authorization_confirmed=True,
        )
        application.status = VerificationApplication.Status.VERIFIED
        application.save(update_fields=["status"])

        response = self.client.get("/api/v1/directory/?category=artistes")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data[0]["verified"])
        public_profile = self.client.get(f"/api/v1/profiles/{owner.username}/")
        self.assertTrue(public_profile.data["verified"])

    def test_staff_approval_records_reviewer_and_evidence_expiry(self):
        owner = User.objects.create_user(
            username="reviewed-artiste", email="reviewed@example.com", password="StrongPass123!",
            role=User.Role.ARTISTE, email_verified_at=timezone.now(),
        )
        OnboardingProfile.objects.create(user=owner, track=OnboardingProfile.Track.ARTISTE, answers={})
        reviewer = User.objects.create_user(
            username="reviewer", email="reviewer@example.com", password="StrongPass123!", is_staff=True,
        )
        application = VerificationApplication.objects.create(
            user=owner,
            track=VerificationApplication.Track.ARTISTE,
            authorization_confirmed=True,
        )
        VerificationStatusHistory.objects.create(
            application=application,
            status=VerificationApplication.Status.PENDING,
            changed_by=owner,
        )
        application.status = VerificationApplication.Status.VERIFIED
        application.decision_reason = "Official profile confirmed."
        request = RequestFactory().post("/admin/api/verificationapplication/")
        request.user = reviewer

        site._registry[VerificationApplication].save_model(request, application, None, change=True)
        application.refresh_from_db()

        self.assertEqual(application.reviewer, reviewer)
        self.assertIsNotNone(application.evidence_expires_at)
        self.assertEqual(application.status_history.count(), 2)

    def test_featured_church_is_not_automatically_verified(self):
        owner = User.objects.create_user(
            username="featured-owner", email="featured@example.com", password="StrongPass123!",
        )
        Church.objects.create(name="Featured Church", slug="featured-church", owner=owner, is_featured=True)

        response = self.client.get("/api/v1/directory/?category=churches")
        church_list = self.client.get("/api/v1/churches/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data[0]["verified"])
        self.assertFalse(church_list.data["results"][0]["verified"])

    @override_settings(VERIFICATION_EVIDENCE_RETENTION_DAYS=5)
    def test_retention_command_purges_evidence_but_keeps_decision(self):
        user = User.objects.create_user(
            username="evidence-retention", email="retention@example.com", password="StrongPass123!",
            email_verified_at=timezone.now(),
        )
        application = VerificationApplication.objects.create(
            user=user,
            track=VerificationApplication.Track.CREATOR,
            status=VerificationApplication.Status.REJECTED,
            official_profile_url="https://example.com/profile",
            evidence_urls=["https://example.com/evidence"],
            evidence_notes="Evidence notes",
            reviewer_notes="Reviewer notes",
            authorization_confirmed=True,
            evidence_expires_at=timezone.now() - timedelta(seconds=1),
        )

        call_command("purge_verification_evidence", stdout=StringIO())
        application.refresh_from_db()

        self.assertEqual(application.status, VerificationApplication.Status.REJECTED)
        self.assertEqual(application.official_profile_url, "")
        self.assertEqual(application.evidence_urls, [])
        self.assertEqual(application.evidence_notes, "")
        self.assertEqual(application.reviewer_notes, "")
        self.assertIsNotNone(application.evidence_purged_at)


class ScriptureTests(APITestCase):
    def test_random_scripture_is_public(self):
        response = self.client.get(reverse("random-scripture"))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(Scripture.objects.filter(reference=response.data["reference"]).exists())
        self.assertEqual(response.data["translation"], "KJV")

    def test_random_scripture_can_exclude_previous_login_verse(self):
        previous = Scripture.objects.first()
        response = self.client.get(reverse("random-scripture"), {"exclude": previous.reference})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotEqual(response.data["reference"], previous.reference)


class AudioSpaceCollaborationTests(APITestCase):
    def setUp(self):
        self.host = User.objects.create_user(username="space-host", email="host@example.com", password="StrongPass123!")
        self.member = User.objects.create_user(username="space-member", email="member@example.com", password="StrongPass123!")
        self.space = AudioSpace.objects.create(
            host=self.host,
            room_name="audio-space-test",
            title="Bible study",
            topic="Romans",
            ministry_name="Grace Church",
        )

    @override_settings(
        LIVEKIT_URL="wss://your-livekit-server.livekit.cloud",
        LIVEKIT_API_KEY="your_api_key_here",
        LIVEKIT_API_SECRET="your_api_secret_here",
    )
    def test_placeholder_livekit_credentials_are_rejected(self):
        self.client.force_authenticate(user=self.host)
        response = self.client.post(reverse("audio-space-token"), {
            "room_name": "new-livekit-room",
            "can_publish": True,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(response.data["code"], "livekit_credentials_missing")

    def test_listener_cannot_request_a_publishing_token(self):
        self.client.force_authenticate(user=self.member)

        response = self.client.post(reverse("audio-space-token"), {
            "room_name": self.space.room_name,
            "can_publish": True,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    @override_settings(
        LIVEKIT_URL="wss://livekit.example",
        LIVEKIT_API_KEY="test-key",
        LIVEKIT_API_SECRET="test-secret",
    )
    @patch("api.views.livekit_api.AccessToken")
    def test_guest_keeps_stable_identity_and_regains_approved_speaker_permission(self, access_token):
        identity = "guest-a1b2c3d4e5f6"
        AudioSpaceParticipant.objects.create(
            audio_space=self.space,
            identity=identity,
            display_name="Guest",
            role=AudioSpaceParticipant.Role.SPEAKER,
        )
        token = access_token.return_value
        token.with_identity.return_value = token
        token.with_name.return_value = token
        token.with_grants.return_value = token
        token.to_jwt.return_value = "guest-test-jwt"

        response = self.client.post(reverse("audio-space-token"), {
            "room_name": self.space.room_name,
            "guest_identity": identity,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["identity"], identity)
        self.assertEqual(response.data["role"], "speaker")
        token.with_identity.assert_called_once_with(identity)
        self.assertTrue(token.with_grants.call_args.args[0].can_publish)

    @patch("api.views._run_livekit_room_call")
    def test_only_host_can_end_a_space_and_delete_the_live_room(self, room_call):
        self.client.force_authenticate(user=self.member)
        forbidden = self.client.post(reverse("audio-space-end"), {
            "room_name": self.space.room_name,
        }, format="json")
        self.assertEqual(forbidden.status_code, status.HTTP_403_FORBIDDEN)
        room_call.assert_not_called()

        self.client.force_authenticate(user=self.host)
        ended = self.client.post(reverse("audio-space-end"), {
            "room_name": self.space.room_name,
        }, format="json")

        self.assertEqual(ended.status_code, status.HTTP_200_OK)
        self.assertTrue(ended.data["ended"])
        self.assertEqual(room_call.call_args.args[0], "delete_room")
        self.space.refresh_from_db()
        self.assertFalse(self.space.is_live)

    @patch("api.views._run_livekit_room_call", side_effect=RuntimeError("LiveKit unavailable"))
    def test_livekit_cleanup_failure_still_ends_the_space(self, room_call):
        self.client.force_authenticate(user=self.host)

        ended = self.client.post(reverse("audio-space-end"), {
            "room_name": self.space.room_name,
        }, format="json")

        self.assertEqual(ended.status_code, status.HTTP_200_OK)
        self.assertTrue(ended.data["ended"])
        self.assertFalse(ended.data["livekit_closed"])
        self.space.refresh_from_db()
        self.assertFalse(self.space.is_live)
        self.assertIsNotNone(self.space.ended_at)

    @patch("api.views._run_livekit_room_call")
    def test_cohost_cannot_end_a_space(self, room_call):
        AudioSpaceParticipant.objects.create(
            audio_space=self.space,
            identity=f"user-{self.member.id}",
            display_name=self.member.username,
            role=AudioSpaceParticipant.Role.COHOST,
        )
        self.client.force_authenticate(user=self.member)

        response = self.client.post(reverse("audio-space-end"), {
            "room_name": self.space.room_name,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        room_call.assert_not_called()
        self.space.refresh_from_db()
        self.assertTrue(self.space.is_live)

    @override_settings(
        LIVEKIT_URL="wss://livekit.example",
        LIVEKIT_API_KEY="test-key",
        LIVEKIT_API_SECRET="test-secret",
    )
    @patch("api.views.livekit_api.AccessToken")
    def test_approved_speaker_gets_publishing_token(self, access_token):
        AudioSpaceParticipant.objects.create(
            audio_space=self.space,
            identity=f"user-{self.member.id}",
            display_name=self.member.username,
            role=AudioSpaceParticipant.Role.SPEAKER,
        )
        token = access_token.return_value
        token.with_identity.return_value = token
        token.with_name.return_value = token
        token.with_grants.return_value = token
        token.to_jwt.return_value = "test-jwt"
        self.client.force_authenticate(user=self.member)

        response = self.client.post(reverse("audio-space-token"), {
            "room_name": self.space.room_name,
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], "speaker")
        grants = token.with_grants.call_args.args[0]
        self.assertTrue(grants.can_publish)
        self.assertTrue(grants.can_publish_data)
        self.assertIn(1, grants.can_publish_sources)
        self.assertIn(3, grants.can_publish_sources)
        self.assertIn(4, grants.can_publish_sources)

    @patch("api.views._run_livekit_room_call")
    def test_host_can_promote_a_room_participant_to_speaker(self, room_call):
        self.client.force_authenticate(user=self.host)

        response = self.client.post(reverse("audio-space-participants"), {
            "room_name": self.space.room_name,
            "identity": f"user-{self.member.id}",
            "display_name": self.member.username,
            "role": "speaker",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["role"], "speaker")
        self.assertTrue(AudioSpaceParticipant.objects.filter(
            audio_space=self.space,
            identity=f"user-{self.member.id}",
            role=AudioSpaceParticipant.Role.SPEAKER,
        ).exists())
        update_request = room_call.call_args.args[1]
        self.assertTrue(update_request.permission.can_publish)
        self.assertIn(3, update_request.permission.can_publish_sources)

    @patch("api.views._run_livekit_room_call")
    def test_only_authenticated_participants_can_become_cohosts(self, room_call):
        self.client.force_authenticate(user=self.host)

        invalid = self.client.post(reverse("audio-space-participants"), {
            "room_name": self.space.room_name,
            "identity": "guest-12345678",
            "role": "cohost",
        }, format="json")
        promoted = self.client.post(reverse("audio-space-participants"), {
            "room_name": self.space.room_name,
            "identity": f"user-{self.member.id}",
            "display_name": self.member.username,
            "role": "cohost",
        }, format="json")

        self.assertEqual(invalid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(promoted.status_code, status.HTTP_200_OK)
        self.assertEqual(room_call.call_count, 1)
        self.assertTrue(AudioSpaceParticipant.objects.filter(
            audio_space=self.space,
            identity=f"user-{self.member.id}",
            role=AudioSpaceParticipant.Role.COHOST,
        ).exists())

    @patch("api.views._run_livekit_room_call")
    def test_non_moderator_cannot_change_participant_permissions(self, room_call):
        self.client.force_authenticate(user=self.member)

        response = self.client.post(reverse("audio-space-participants"), {
            "room_name": self.space.room_name,
            "identity": f"user-{self.host.id}",
            "role": "cohost",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        room_call.assert_not_called()
        self.assertFalse(AudioSpaceParticipant.objects.filter(audio_space=self.space).exists())

    @patch("api.views._run_livekit_room_call")
    def test_cohost_can_promote_speakers_but_cannot_appoint_cohosts(self, room_call):
        AudioSpaceParticipant.objects.create(
            audio_space=self.space,
            identity=f"user-{self.member.id}",
            display_name=self.member.username,
            role=AudioSpaceParticipant.Role.COHOST,
        )
        self.client.force_authenticate(user=self.member)

        promotion = self.client.post(reverse("audio-space-participants"), {
            "room_name": self.space.room_name,
            "identity": "guest-12345678",
            "display_name": "Guest",
            "role": "speaker",
        }, format="json")
        cohost_promotion = self.client.post(reverse("audio-space-participants"), {
            "room_name": self.space.room_name,
            "identity": "user-999",
            "role": "cohost",
        }, format="json")

        self.assertEqual(promotion.status_code, status.HTTP_200_OK)
        self.assertEqual(cohost_promotion.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(room_call.call_count, 1)


class SermonShortTests(APITestCase):
    def test_published_shorts_are_public(self):
        pastor = User.objects.create_user(username="shorts-pastor", email="shorts@example.com", password="StrongPass123!")
        pastor.avatar_url = "https://example.com/shorts-owner-avatar.jpg"
        pastor.save(update_fields=["avatar_url"])
        church = Church.objects.create(name="Shorts Church", slug="shorts-church", owner=pastor)
        short = SermonShort.objects.create(
            church=church,
            title="Grace for today",
            speaker="Pastor Mary",
            caption="There is fresh grace for today.",
            thumbnail_url="https://example.com/short.jpg",
            duration_seconds=45,
            is_published=True,
        )

        response = self.client.get("/api/v1/shorts/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["title"], "Grace for today")
        self.assertEqual(response.data["results"][0]["channel_avatar"], pastor.avatar_url)
        self.assertEqual(response.data["results"][0]["thumbnail_url"], short.thumbnail_url)

    def test_pastor_can_upload_a_sermon_file_directly(self):
        pastor = User.objects.create_user(username="upload-pastor", email="upload@example.com", password="StrongPass123!")
        church = Church.objects.create(name="Upload Church", slug="upload-church", owner=pastor)
        token = self.client.post(reverse("token"), {"email": "upload@example.com", "password": "StrongPass123!"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")

        file_upload = SimpleUploadedFile("sermon.mp4", b"video-bytes", content_type="video/mp4")
        response = self.client.post("/api/v1/sermons/", {
            "church": church.id,
            "title": "Uploaded sermon",
            "speaker": "Pastor Upload",
            "kind": "video",
            "media_file": file_upload,
            "is_published": True,
        }, format="multipart")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(response.data["media_url"].startswith("http"))
        self.assertTrue(Sermon.objects.get(id=response.data["id"]).media_url)

    def test_sermon_speaker_uses_uploader_full_name(self):
        pastor = User.objects.create_user(
            username="named-pastor",
            email="named-pastor@example.com",
            password="StrongPass123!",
            first_name="Mary",
            last_name="Kamau",
        )
        church = Church.objects.create(name="Named Upload Church", slug="named-upload-church", owner=pastor)
        self.client.force_authenticate(user=pastor)

        file_upload = SimpleUploadedFile("sermon.mp4", b"video-bytes", content_type="video/mp4")
        response = self.client.post("/api/v1/sermons/", {
            "church": church.id,
            "title": "Full-name sermon",
            "speaker": "named-pastor",
            "kind": "video",
            "media_file": file_upload,
            "is_published": True,
        }, format="multipart")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["speaker"], "Mary Kamau")

    def test_sermon_speaker_does_not_fall_back_to_email(self):
        pastor = User.objects.create_user(
            username="unnamed-pastor@example.com",
            email="unnamed-pastor@example.com",
            password="StrongPass123!",
        )
        church = Church.objects.create(name="Unnamed Upload Church", slug="unnamed-upload-church", owner=pastor)
        self.client.force_authenticate(user=pastor)

        file_upload = SimpleUploadedFile("sermon.mp4", b"video-bytes", content_type="video/mp4")
        response = self.client.post("/api/v1/sermons/", {
            "church": church.id,
            "title": "Unnamed sermon",
            "speaker": "unnamed-pastor@example.com",
            "kind": "video",
            "media_file": file_upload,
            "is_published": True,
        }, format="multipart")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["speaker"], "Gospread Member")

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=False)
    def test_audio_upload_is_listed_in_public_audio_catalog_only(self):
        pastor = User.objects.create_user(username="audio-pastor", email="audio@example.com", password="StrongPass123!")
        church = Church.objects.create(name="Audio Church", slug="audio-church", owner=pastor)
        token = self.client.post(reverse("token"), {"email": "audio@example.com", "password": "StrongPass123!"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")

        audio_upload = SimpleUploadedFile("sermon.mp3", b"audio-bytes", content_type="audio/mpeg")
        response = self.client.post("/api/v1/sermons/", {
            "church": church.id,
            "title": "Uploaded audio sermon",
            "speaker": "Pastor Audio",
            "kind": "audio",
            "category": "24/7 Gospel Radio",
            "media_file": audio_upload,
            "thumbnail_file": SimpleUploadedFile("cover.jpg", b"cover-bytes", content_type="image/jpeg"),
            "is_published": True,
        }, format="multipart")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["kind"], "audio")
        self.assertEqual(response.data["category"], "24/7 Gospel Radio")
        self.assertTrue(response.data["media_url"])
        self.assertTrue(response.data["thumbnail_url"])
        draft = Sermon.objects.create(
            church=church,
            title="Private audio draft",
            speaker="Pastor Audio",
            kind="audio",
            visibility="private",
        )
        audio_catalog = self.client.get("/api/v1/sermons/?kind=audio&public_only=true")
        self.assertEqual(audio_catalog.status_code, status.HTTP_200_OK)
        catalog_ids = {item["id"] for item in audio_catalog.data["results"]}
        self.assertIn(response.data["id"], catalog_ids)
        self.assertNotIn(draft.id, catalog_ids)
        radio_catalog = self.client.get("/api/v1/sermons/", {
            "kind": "audio",
            "public_only": "true",
            "category": "24/7 Gospel Radio",
        })
        self.assertEqual(radio_catalog.status_code, status.HTTP_200_OK)
        radio_track = next(
            item for item in radio_catalog.data["results"] if item["id"] == response.data["id"]
        )
        self.assertEqual(radio_track["media_url"], response.data["media_url"])
        self.assertEqual(radio_track["thumbnail_url"], response.data["thumbnail_url"])
        video_discovery = self.client.get("/api/v1/sermons/discover/?surface=sermons")
        self.assertNotIn(response.data["id"], {item["id"] for item in video_discovery.data["results"]})


class LiveStreamAvatarTests(APITestCase):
    def test_live_stream_channel_avatar_comes_from_host_profile(self):
        host = User.objects.create_user(
            username="live-avatar-host",
            email="live-avatar@example.com",
            password="StrongPass123!",
            avatar_url="https://example.com/live-host-avatar.jpg",
        )
        church = Church.objects.create(name="Live Avatar Church", slug="live-avatar-church", owner=host)
        LiveStream.objects.create(
            church=church,
            created_by=host,
            title="Live avatar test",
            thumbnail_url="https://example.com/live-thumbnail.jpg",
            scheduled_for=timezone.now(),
        )

        response = self.client.get("/api/v1/streams/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["results"][0]["channel_avatar"], host.avatar_url)
        self.assertEqual(response.data["results"][0]["thumbnail_url"], "https://example.com/live-thumbnail.jpg")


class GospelNuggetCreateTests(APITestCase):
    def setUp(self):
        media_dir = tempfile.TemporaryDirectory()
        media_settings = override_settings(MEDIA_ROOT=media_dir.name)
        media_settings.enable()
        self.addCleanup(media_settings.disable)
        self.addCleanup(media_dir.cleanup)
        self.user = User.objects.create_user(
            username="nugget-pastor", email="nugget@example.com", password="StrongPass123!",
            first_name="Mary", last_name="Kamau",
        )

    def post_short(self, **overrides):
        data = {
            "title": "Grace today",
            "caption": "Fresh grace.",
            "duration_seconds": 45,
            "is_published": True,
            "video_file": SimpleUploadedFile("nugget.mp4", b"video-bytes", content_type="video/mp4"),
            "thumbnail_file": SimpleUploadedFile("thumb.jpg", b"img-bytes", content_type="image/jpeg"),
        }
        data.update(overrides)
        data = {key: value for key, value in data.items() if value is not None}
        return self.client.post("/api/v1/shorts/", data, format="multipart")

    def test_requires_authentication(self):
        response = self.post_short()

        self.assertIn(response.status_code, (status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN))
        self.assertEqual(SermonShort.objects.count(), 0)

    def test_creates_short_with_default_church_and_speaker(self):
        church = Church.objects.create(name="Nugget Church", slug="nugget-church", owner=self.user)
        self.client.force_authenticate(user=self.user)

        response = self.post_short()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        short = SermonShort.objects.get(id=response.data["id"])
        self.assertEqual(short.church_id, church.id)
        self.assertEqual(short.speaker, "Mary Kamau")
        self.assertEqual(short.caption, "Fresh grace.")
        self.assertTrue(short.video_url.startswith("http"))
        self.assertTrue(short.thumbnail_url.startswith("http"))
        self.assertTrue(short.is_published)

    def test_short_speaker_is_overridden_from_username_by_full_name(self):
        Church.objects.create(name="Nugget Church", slug="nugget-church", owner=self.user)
        self.client.force_authenticate(user=self.user)

        response = self.post_short(speaker="nugget-pastor")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        short = SermonShort.objects.get(id=response.data["id"])
        self.assertEqual(short.speaker, "Mary Kamau")

    def test_short_speaker_does_not_fall_back_to_email(self):
        pastor = User.objects.create_user(
            username="unnamed-nugget@example.com",
            email="unnamed-nugget@example.com",
            password="StrongPass123!",
        )
        Church.objects.create(name="Unnamed Nugget Church", slug="unnamed-nugget-church", owner=pastor)
        self.client.force_authenticate(user=pastor)

        response = self.post_short(speaker="unnamed-nugget@example.com")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(response.data["speaker"], "Gospread Member")

    def test_creates_channel_when_user_owns_no_church(self):
        self.client.force_authenticate(user=self.user)

        response = self.post_short()

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(Church.objects.filter(owner=self.user).count(), 1)

    def test_accepts_exactly_sixty_seconds(self):
        self.client.force_authenticate(user=self.user)

        response = self.post_short(duration_seconds=60)

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)

    def test_rejects_over_sixty_seconds(self):
        self.client.force_authenticate(user=self.user)

        response = self.post_short(duration_seconds=61)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("duration_seconds", response.data)
        self.assertEqual(SermonShort.objects.count(), 0)

    def test_stores_crop_focal_point_and_rejects_out_of_range(self):
        self.client.force_authenticate(user=self.user)

        response = self.post_short(crop_x="0.25", crop_y="0.5")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        short = SermonShort.objects.get(id=response.data["id"])
        self.assertEqual((short.crop_x, short.crop_y), (0.25, 0.5))

        response = self.post_short(crop_x="1.5")
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("crop_x", response.data)

    def test_requires_video_file(self):
        self.client.force_authenticate(user=self.user)

        response = self.post_short(video_file=None)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("video_file", response.data)

    def test_cannot_post_to_another_users_church(self):
        other = User.objects.create_user(username="other", email="other@example.com", password="StrongPass123!")
        church = Church.objects.create(name="Other Church", slug="other-church", owner=other)
        self.client.force_authenticate(user=self.user)

        response = self.post_short(church=church.id)

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(SermonShort.objects.count(), 0)

    def test_rejects_sermon_from_a_different_church(self):
        Church.objects.create(name="Mine", slug="mine", owner=self.user)
        other = User.objects.create_user(username="other2", email="other2@example.com", password="StrongPass123!")
        other_church = Church.objects.create(name="Theirs", slug="theirs", owner=other)
        sermon = Sermon.objects.create(church=other_church, title="Their sermon", speaker="X")
        self.client.force_authenticate(user=self.user)

        response = self.post_short(sermon=sermon.id)

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)


class UploadedMediaDeletionTests(APITestCase):
    def test_deleting_sermon_removes_r2_media_and_thumbnail(self):
        user = User.objects.create_user(
            username="delete-media", email="delete-media@example.com", password="StrongPass123!"
        )
        church = Church.objects.create(name="Delete Media Church", slug="delete-media", owner=user)
        self.client.force_authenticate(user=user)
        domain = "pub-test.r2.dev"

        with tempfile.TemporaryDirectory() as media_root, override_settings(
            MEDIA_ROOT=media_root,
            MEDIA_URL="/media/",
            AWS_S3_CUSTOM_DOMAIN=domain,
        ):
            media_name = default_storage.save(
                "uploads/sermons/video.mp4",
                SimpleUploadedFile("video.mp4", b"video-bytes"),
            )
            thumbnail_name = default_storage.save(
                "uploads/thumbnails/thumb.jpg",
                SimpleUploadedFile("thumb.jpg", b"image-bytes"),
            )
            sermon = Sermon.objects.create(
                church=church,
                title="Delete sermon",
                speaker="Pastor",
                media_url=f"https://{domain}/{media_name}",
                thumbnail_url=f"https://{domain}/{thumbnail_name}",
            )

            with self.captureOnCommitCallbacks(execute=True):
                response = self.client.delete(f"/api/v1/sermons/{sermon.id}/")

            self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
            self.assertFalse(default_storage.exists(media_name))
            self.assertFalse(default_storage.exists(thumbnail_name))

    def test_deletes_upload_referenced_by_r2_public_domain_url(self):
        domain = "pub-test.r2.dev"
        with tempfile.TemporaryDirectory() as media_root, override_settings(
            MEDIA_ROOT=media_root,
            MEDIA_URL="/media/",
            AWS_S3_CUSTOM_DOMAIN=domain,
        ):
            name = "uploads/sermons/video.mp4"
            for url in (f"https://{domain}/{name}", f"https://https//{domain}/{name}"):
                default_storage.save(name, SimpleUploadedFile("video.mp4", b"video-bytes"))

                _delete_uploaded_files(url)

                self.assertFalse(default_storage.exists(name))

    def test_does_not_delete_upload_referenced_by_an_external_url(self):
        domain = "pub-test.r2.dev"
        with tempfile.TemporaryDirectory() as media_root, override_settings(
            MEDIA_ROOT=media_root,
            MEDIA_URL="/media/",
            AWS_S3_CUSTOM_DOMAIN=domain,
        ):
            name = default_storage.save(
                "uploads/sermons/video.mp4",
                SimpleUploadedFile("video.mp4", b"video-bytes"),
            )

            _delete_uploaded_files(f"https://external.example/{name}")

            self.assertTrue(default_storage.exists(name))


class SermonUploadSessionTests(APITestCase):
    def setUp(self):
        self.media_dir = tempfile.TemporaryDirectory()
        media_settings = override_settings(MEDIA_ROOT=self.media_dir.name)
        media_settings.enable()
        self.addCleanup(media_settings.disable)
        self.addCleanup(self.media_dir.cleanup)
        self.user = User.objects.create_user(
            username="chunk-upload", email="chunk-upload@example.com", password="StrongPass123!"
        )
        self.church = Church.objects.create(name="Chunk Upload Church", slug="chunk-upload-church", owner=self.user)
        self.client.force_authenticate(user=self.user)

    def start_upload(self, file_bytes=b"video-bytes", metadata=None):
        upload_id = uuid4()
        metadata = metadata or {
            "title": "Sunday service",
            "speaker": "Pastor Grace",
            "is_published": True,
            "tags": ["worship", "sunday"],
            "scripture_reference": "Psalm 100:1",
            "key_takeaways": ["Give thanks"],
            "visibility": "public",
            "audience": "all_ages",
        }
        response = self.client.post("/api/v1/sermons/uploads/", {
            "upload_id": str(upload_id),
            "file_name": "service.mp4",
            "file_size": len(file_bytes),
            "metadata": metadata,
        }, format="json")
        return upload_id, response, file_bytes, metadata

    def put_chunk(self, upload_id, offset, data):
        return self.client.generic(
            "PUT",
            f"/api/v1/sermons/uploads/{upload_id}/chunks/",
            data=data,
            content_type="application/octet-stream",
            HTTP_UPLOAD_OFFSET=str(offset),
        )

    def test_upload_resumes_at_acknowledged_offset_and_finalizes(self):
        upload_id, started, file_bytes, metadata = self.start_upload()
        self.assertEqual(started.status_code, status.HTTP_200_OK)
        self.assertEqual(started.data["offset"], 0)

        first_chunk = file_bytes[:5]
        accepted = self.put_chunk(upload_id, 0, first_chunk)
        self.assertEqual(accepted.status_code, status.HTTP_200_OK)
        self.assertEqual(accepted.data["offset"], len(first_chunk))

        stale_offset = self.put_chunk(upload_id, 0, b"duplicate")
        self.assertEqual(stale_offset.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(int(stale_offset.data["offset"]), len(first_chunk))

        resumed = self.client.post("/api/v1/sermons/uploads/", {
            "upload_id": str(upload_id),
            "file_name": "service.mp4",
            "file_size": len(file_bytes),
            "metadata": metadata,
        }, format="json")
        self.assertEqual(resumed.status_code, status.HTTP_200_OK)
        self.assertEqual(resumed.data["offset"], len(first_chunk))

        remainder = self.put_chunk(upload_id, len(first_chunk), file_bytes[len(first_chunk):])
        self.assertEqual(remainder.status_code, status.HTTP_200_OK)
        completed = self.client.post(f"/api/v1/sermons/uploads/{upload_id}/complete/")
        self.assertEqual(completed.status_code, status.HTTP_201_CREATED, completed.data)
        self.assertIn("id", completed.data, completed.data)
        sermon = Sermon.objects.get(id=completed.data["id"])
        self.assertTrue(sermon.media_url)
        self.assertEqual(sermon.tags, ["worship", "sunday"])
        self.assertEqual(sermon.scripture_reference, "Psalm 100:1")
        self.assertEqual(sermon.key_takeaways, ["Give thanks"])
        self.assertTrue(sermon.is_published)

        repeated_complete = self.client.post(f"/api/v1/sermons/uploads/{upload_id}/complete/")
        self.assertEqual(repeated_complete.status_code, status.HTTP_200_OK)
        self.assertEqual(repeated_complete.data["id"], sermon.id)

    def test_upload_resume_accepts_updated_metadata_and_keeps_offset(self):
        upload_id, started, file_bytes, _metadata = self.start_upload()
        self.assertEqual(started.status_code, status.HTTP_200_OK)
        first_chunk = file_bytes[:5]
        self.assertEqual(self.put_chunk(upload_id, 0, first_chunk).status_code, status.HTTP_200_OK)

        updated_metadata = {
            "title": "Updated Sunday service",
            "speaker": "Pastor Grace",
            "is_published": True,
            "tags": ["worship"],
        }
        resumed = self.client.post("/api/v1/sermons/uploads/", {
            "upload_id": str(upload_id),
            "file_name": "service.mp4",
            "file_size": len(file_bytes),
            "metadata": updated_metadata,
        }, format="json")

        self.assertEqual(resumed.status_code, status.HTTP_200_OK, resumed.data)
        self.assertEqual(resumed.data["offset"], len(first_chunk))
        self.assertEqual(SermonUploadSession.objects.get(upload_id=upload_id).metadata, updated_metadata)

    def test_upload_resume_rejects_different_file_details(self):
        upload_id, started, file_bytes, metadata = self.start_upload()
        self.assertEqual(started.status_code, status.HTTP_200_OK)

        resumed = self.client.post("/api/v1/sermons/uploads/", {
            "upload_id": str(upload_id),
            "file_name": "different.mp4",
            "file_size": len(file_bytes),
            "metadata": metadata,
        }, format="json")

        self.assertEqual(resumed.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("already associated", str(resumed.data))

    def test_upload_with_generated_thumbnail_data_uri_completes(self):
        pixel = (
            "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="
        )
        upload_id, started, file_bytes, _metadata = self.start_upload(metadata={
            "title": "With thumbnail",
            "speaker": "Pastor Grace",
            "is_published": True,
            "thumbnail_url": pixel,
        })
        self.assertEqual(started.status_code, status.HTTP_200_OK, started.data)
        self.assertEqual(self.put_chunk(upload_id, 0, file_bytes).status_code, status.HTTP_200_OK)

        completed = self.client.post(f"/api/v1/sermons/uploads/{upload_id}/complete/")

        self.assertEqual(completed.status_code, status.HTTP_201_CREATED, completed.data)
        self.assertTrue(Sermon.objects.get(id=completed.data["id"]).thumbnail_url.startswith("http"))

    def test_creator_without_church_can_complete_upload(self):
        self.church.delete()
        upload_id, started, file_bytes, _metadata = self.start_upload()
        self.assertEqual(started.status_code, status.HTTP_200_OK)
        self.assertEqual(self.put_chunk(upload_id, 0, file_bytes).status_code, status.HTTP_200_OK)

        completed = self.client.post(f"/api/v1/sermons/uploads/{upload_id}/complete/")

        self.assertEqual(completed.status_code, status.HTTP_201_CREATED, completed.data)
        self.assertTrue(Church.objects.filter(owner=self.user).exists())

    def test_upload_sessions_are_private_to_their_owner(self):
        upload_id, started, file_bytes, _metadata = self.start_upload()
        self.assertEqual(started.status_code, status.HTTP_200_OK)
        other_user = User.objects.create_user(
            username="other-upload", email="other-upload@example.com", password="StrongPass123!"
        )
        self.client.force_authenticate(user=other_user)

        response = self.put_chunk(upload_id, 0, file_bytes)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_pending_upload_list_and_discard_free_a_slot(self):
        sessions = []
        for _ in range(3):
            upload_id, started, _file_bytes, _metadata = self.start_upload()
            self.assertEqual(started.status_code, status.HTTP_200_OK)
            sessions.append(upload_id)
        file_bytes = b"video"
        self.assertEqual(self.put_chunk(sessions[0], 0, file_bytes).status_code, status.HTTP_200_OK)
        blocked_id, blocked, _file_bytes, _metadata = self.start_upload()
        self.assertEqual(blocked.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Finish or retry an existing upload", str(blocked.data))

        pending = self.client.get("/api/v1/sermons/uploads/")
        self.assertEqual(pending.status_code, status.HTTP_200_OK)
        self.assertEqual(
            {item["upload_id"] for item in pending.data},
            {str(upload_id) for upload_id in sessions},
        )
        self.assertNotIn("metadata", pending.data[0])

        discarded = self.client.delete(f"/api/v1/sermons/uploads/{sessions[0]}/")
        self.assertEqual(discarded.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(SermonUploadSession.objects.filter(upload_id=sessions[0]).exists())
        partial_path = Path(self.media_dir.name) / "resumable_uploads" / f"{sessions[0]}.part"
        self.assertFalse(partial_path.exists())

        retried = self.client.post("/api/v1/sermons/uploads/", {
            "upload_id": str(blocked_id),
            "file_name": "service.mp4",
            "file_size": len(b"video-bytes"),
            "metadata": {
                "title": "Sunday service",
                "speaker": "Pastor Grace",
                "is_published": True,
            },
        }, format="json")
        self.assertEqual(retried.status_code, status.HTTP_200_OK, retried.data)

    def test_only_owner_can_discard_pending_upload(self):
        upload_id, started, file_bytes, _metadata = self.start_upload()
        self.assertEqual(started.status_code, status.HTTP_200_OK)
        self.assertEqual(self.put_chunk(upload_id, 0, file_bytes).status_code, status.HTTP_200_OK)

        other_user = User.objects.create_user(
            username="discard-other", email="discard-other@example.com", password="StrongPass123!"
        )
        self.client.force_authenticate(user=other_user)
        pending = self.client.get("/api/v1/sermons/uploads/")
        response = self.client.delete(f"/api/v1/sermons/uploads/{upload_id}/")

        self.assertEqual(pending.status_code, status.HTTP_200_OK)
        self.assertEqual(pending.data, [])
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(SermonUploadSession.objects.filter(upload_id=upload_id).exists())


class CreatorDraftPublicationTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="audio-draft-host",
            email="audio-draft@example.com",
            password="StrongPass123!",
        )
        self.church = Church.objects.create(
            name="Audio Draft Church",
            slug="audio-draft-church",
            owner=self.user,
        )
        self.client.force_authenticate(user=self.user)

    def test_owner_can_save_audio_recording_as_private_draft(self):
        audio_file = SimpleUploadedFile("audio-space.webm", b"audio-bytes", content_type="audio/webm")

        response = self.client.post(
            "/api/v1/sermons/",
            {
                "title": "Audio Space recording",
                "speaker": "Pastor Grace",
                "kind": "audio",
                "media_file": audio_file,
                "is_published": "false",
                "visibility": "private",
                "tags": '["live-audio-space"]',
                "key_takeaways": "[]",
                "audience": "all_ages",
            },
            format="multipart",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        draft = Sermon.objects.get(id=response.data["id"])
        self.assertEqual(draft.kind, Sermon.Kind.AUDIO)
        self.assertFalse(draft.is_published)
        self.assertEqual(draft.visibility, "private")

    def test_owner_can_publish_audio_draft_and_publication_time_is_recorded(self):
        draft = Sermon.objects.create(
            church=self.church,
            speaker="Pastor Grace",
            title="Audio Space recording",
            kind=Sermon.Kind.AUDIO,
            media_url="https://media.example.com/audio-space.webm",
            visibility="private",
            is_published=False,
        )

        response = self.client.patch(
            f"/api/v1/sermons/{draft.id}/",
            {"is_published": True, "visibility": "public"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        draft.refresh_from_db()
        self.assertTrue(draft.is_published)
        self.assertEqual(draft.visibility, "public")
        self.assertIsNotNone(draft.published_at)


class SermonSchedulingTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="schedule-creator", email="schedule@example.com", password="StrongPass123!"
        )
        self.client.force_authenticate(user=self.user)

        self.church = Church.objects.create(name="Schedule Church", slug="schedule-church", owner=self.user)

    def test_scheduled_sermon_is_published_when_feed_is_loaded_after_due_time(self):
        scheduled_for = timezone.now() + timedelta(days=1)
        response = self.client.post("/api/v1/sermons/", {
            "title": "Scheduled worship",
            "speaker": "Pastor Grace",
            "is_published": False,
            "scheduled_for": scheduled_for.isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        sermon = Sermon.objects.get(id=response.data["id"])
        self.assertFalse(sermon.is_published)
        self.assertEqual(sermon.scheduled_for, scheduled_for)

        Sermon.objects.filter(pk=sermon.pk).update(scheduled_for=timezone.now() - timedelta(minutes=1))
        self.client.force_authenticate(user=None)
        feed = self.client.get("/api/v1/sermons/")

        self.assertEqual(feed.status_code, status.HTTP_200_OK)
        self.assertEqual(feed.data["count"], 1)
        sermon.refresh_from_db()
        self.assertTrue(sermon.is_published)
        self.assertIsNotNone(sermon.published_at)

    def test_partial_update_cannot_publish_a_scheduled_sermon_early(self):
        response = self.client.post("/api/v1/sermons/", {
            "title": "Scheduled worship",
            "speaker": "Pastor Grace",
            "is_published": False,
            "scheduled_for": (timezone.now() + timedelta(days=1)).isoformat(),
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        update = self.client.patch(
            f"/api/v1/sermons/{response.data['id']}/",
            {"is_published": True},
            format="json",
        )

        self.assertEqual(update.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("is_published", update.data)
        self.assertFalse(Sermon.objects.get(id=response.data["id"]).is_published)

    def test_private_published_sermons_are_not_listed_publicly(self):
        response = self.client.post("/api/v1/sermons/", {
            "title": "Private upload",
            "speaker": "Pastor Grace",
            "is_published": True,
            "visibility": "private",
        }, format="json")
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        self.client.force_authenticate(user=None)
        feed = self.client.get("/api/v1/sermons/")
        detail = self.client.get(f"/api/v1/sermons/{response.data['id']}/")
        self.assertEqual(feed.data["count"], 0)
        self.assertEqual(detail.status_code, status.HTTP_404_NOT_FOUND)

    def test_scheduled_publishing_command_publishes_only_due_sermons(self):
        due_time = timezone.now() - timedelta(minutes=3)
        due_sermon = Sermon.objects.create(
            church=self.church,
            title="Due sermon",
            speaker="Pastor Grace",
            scheduled_for=due_time,
            is_published=False,
        )
        future_sermon = Sermon.objects.create(
            church=self.church,
            title="Future sermon",
            speaker="Pastor Grace",
            scheduled_for=timezone.now() + timedelta(days=1),
            is_published=False,
        )
        output = StringIO()

        call_command("publish_scheduled_sermons", stdout=output)

        due_sermon.refresh_from_db()
        future_sermon.refresh_from_db()
        self.assertTrue(due_sermon.is_published)
        self.assertEqual(due_sermon.published_at, due_time)
        self.assertFalse(future_sermon.is_published)
        self.assertIn("Published 1 scheduled sermon(s).", output.getvalue())


class CreatorAnalyticsTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username="analytics-owner", email="analytics-owner@example.com", password="StrongPass123!"
        )
        self.viewer = User.objects.create_user(
            username="analytics-viewer", email="analytics-viewer@example.com", password="StrongPass123!"
        )
        self.other_owner = User.objects.create_user(
            username="analytics-other", email="analytics-other@example.com", password="StrongPass123!"
        )
        self.church = Church.objects.create(name="Analytics Church", slug="analytics-church", owner=self.owner)
        self.other_church = Church.objects.create(
            name="Other Analytics Church", slug="other-analytics-church", owner=self.other_owner
        )
        self.client.force_authenticate(user=self.owner)

    @override_settings(PLAYBACK_ANALYTICS_ENABLED=True)
    def test_analytics_are_scoped_to_creator_and_aggregate_real_activity(self):
        sermon = Sermon.objects.create(
            church=self.church,
            title="Tracked sermon",
            speaker="Pastor Analytics",
            is_published=True,
            visibility="public",
        )
        other_sermon = Sermon.objects.create(
            church=self.other_church,
            title="Another creator's sermon",
            speaker="Another pastor",
            is_published=True,
            visibility="public",
        )
        session = PlaybackSession.objects.create(
            user=self.viewer,
            sermon=sermon,
            session_id=uuid4(),
            qualified_watch_seconds=120,
            is_qualified=True,
        )
        PlaybackEvent.objects.create(
            session=session,
            event_id=uuid4(),
            position_seconds=120,
            accepted_watch_seconds=120,
        )
        other_session = PlaybackSession.objects.create(
            user=self.viewer,
            sermon=other_sermon,
            session_id=uuid4(),
            qualified_watch_seconds=600,
            is_qualified=True,
        )
        PlaybackEvent.objects.create(
            session=other_session,
            event_id=uuid4(),
            position_seconds=600,
            accepted_watch_seconds=600,
        )
        fund = GivingFund.objects.create(church=self.church, name="Missions")
        other_fund = GivingFund.objects.create(church=self.other_church, name="Other gifts")
        Donation.objects.create(
            church=self.church,
            fund=fund,
            donor=self.viewer,
            amount="125.00",
            currency="UGX",
            status=Donation.Status.COMPLETED,
        )
        Donation.objects.create(
            church=self.church,
            fund=fund,
            donor=self.viewer,
            amount="99.00",
            currency="USD",
            status=Donation.Status.PENDING,
        )
        Donation.objects.create(
            church=self.other_church,
            fund=other_fund,
            donor=self.viewer,
            amount="500.00",
            currency="UGX",
            status=Donation.Status.COMPLETED,
        )

        response = self.client.get("/api/v1/analytics/?range=28d")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["content"]["published_content_count"], 1)
        self.assertEqual(response.data["content"]["lifetime_playback_sessions"], 1)
        self.assertEqual(response.data["content"]["playback_sessions"], 1)
        self.assertEqual(response.data["content"]["unique_viewers"], 1)
        self.assertEqual(response.data["content"]["watch_seconds"], 120)
        self.assertEqual(response.data["content"]["watch_hours"], 0.03)
        self.assertEqual(response.data["content"]["top_content"][0]["title"], "Tracked sermon")
        self.assertEqual(response.data["giving"]["completed_donations"], 1)
        self.assertEqual(response.data["giving"]["totals_by_currency"], [
            {"currency": "UGX", "amount": "125.00", "donations": 1},
        ])

    @override_settings(PLAYBACK_ANALYTICS_ENABLED=False, DISCOVERY_EVENTS_ENABLED=False)
    def test_analytics_indicates_when_watch_time_tracking_is_disabled(self):
        response = self.client.get("/api/v1/analytics/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertFalse(response.data["playback_tracking_enabled"])
        self.assertIsNone(response.data["content"]["watch_hours"])
        self.assertIsNone(response.data["content"]["watch_seconds"])

    def test_analytics_requires_authentication_and_valid_range(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get("/api/v1/analytics/").status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=self.owner)
        invalid_range = self.client.get("/api/v1/analytics/?range=30d")
        self.assertEqual(invalid_range.status_code, status.HTTP_400_BAD_REQUEST)


class DiscoveryAlgorithmTests(APITestCase):
    def setUp(self):
        self.owner = User.objects.create_user(username="discovery-owner", email="discovery@example.com", password="StrongPass123!")
        self.viewer = User.objects.create_user(username="discovery-viewer", email="viewer@example.com", password="StrongPass123!")
        self.church = Church.objects.create(name="Discovery Church", slug="discovery-church", owner=self.owner)
        self.client.force_authenticate(user=self.viewer)

    def create_sermon(self, title, *, category="Sermon", published_at=None, visibility="public"):
        return Sermon.objects.create(
            church=self.church,
            speaker="Pastor Grace",
            title=title,
            category=category,
            thumbnail_url="https://example.com/thumb.jpg",
            duration_seconds=120,
            visibility=visibility,
            is_published=True,
            published_at=published_at or timezone.now(),
        )

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=False)
    def test_discovery_uses_owner_avatar_separately_from_video_thumbnail(self):
        self.owner.avatar_url = "https://example.com/profile-avatar.jpg"
        self.owner.save(update_fields=["avatar_url"])
        sermon = self.create_sermon("Avatar mapping sermon")

        response = self.client.get("/api/v1/sermons/discover/?surface=home")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        item = next(entry for entry in response.data["results"] if entry["id"] == sermon.id)
        self.assertEqual(item["channel_avatar"], self.owner.avatar_url)
        self.assertEqual(item["thumbnail_url"], sermon.thumbnail_url)

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=False)
    def test_discovery_endpoint_preserves_chronological_behavior_when_flag_is_disabled(self):
        older = self.create_sermon("Older sermon", published_at=timezone.now() - timedelta(days=2))
        newer = self.create_sermon("Newer sermon")
        prayer_altar = self.create_sermon("Prayer Altar", category="Prayer Altar")

        response = self.client.get("/api/v1/sermons/discover/?surface=home")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [prayer_altar.id, newer.id, older.id],
        )
        self.assertEqual(DiscoveryImpression.objects.count(), 0)

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=True, DISCOVERY_EVENTS_ENABLED=True)
    def test_discovery_config_exposes_only_public_pilot_flags(self):
        response = self.client.get("/api/v1/discovery/config/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["config_version"], "2.2-pilot-1")
        self.assertTrue(response.data["algorithm_enabled"])
        self.assertTrue(response.data["events_enabled"])
        self.assertTrue(response.data["playback_analytics_enabled"])

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=True, DISCOVERY_EVENTS_ENABLED=True)
    def test_ranked_feed_records_served_impressions_for_private_aggregate_report(self):
        sermons = [self.create_sermon(f"Pilot sermon {index}") for index in range(10)]

        feed = self.client.get("/api/v1/sermons/discover/?surface=home")

        self.assertEqual(feed.status_code, status.HTTP_200_OK)
        self.assertEqual(DiscoveryImpression.objects.count(), len(sermons))
        self.assertTrue(
            DiscoveryImpression.objects.filter(
                viewer=self.viewer,
                config_version="2.2-pilot-1",
                is_fairness_slot=True,
                is_fairness_filled=True,
            ).exists()
        )

        self.client.force_authenticate(user=self.owner)
        self.assertEqual(
            self.client.get("/api/v1/discovery/fairness-report/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        admin = User.objects.create_user(
            username="discovery-admin",
            email="admin@example.com",
            password="StrongPass123!",
            is_staff=True,
        )
        self.client.force_authenticate(user=admin)
        report = self.client.get("/api/v1/discovery/fairness-report/")

        self.assertEqual(report.status_code, status.HTTP_200_OK)
        self.assertEqual(report.data["current"]["eligible_algorithmic_impressions"], len(sermons))
        self.assertEqual(report.data["current"]["fairness_slots"], 1)
        self.assertEqual(report.data["current"]["filled_fairness_slots"], 1)
        self.assertEqual(report.data["current"]["fairness_slot_fill_rate"], 1)
        self.assertEqual(report.data["current"]["repeat_exposure_rate"], 0.9)
        self.assertTrue(any("Repeat exposure" in alert for alert in report.data["alerts"]))
        self.assertNotIn("viewer_id", str(report.data))

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=True, DISCOVERY_EVENTS_ENABLED=True)
    @patch("api.discovery.GROWING_MAX_FOLLOWERS", -1)
    def test_report_counts_unfilled_reserved_slots(self):
        for index in range(10):
            self.create_sermon(f"Large account sermon {index}")

        feed = self.client.get("/api/v1/sermons/discover/?surface=home")

        self.assertEqual(feed.status_code, status.HTTP_200_OK)
        reserved_slot = DiscoveryImpression.objects.get(is_fairness_slot=True)
        self.assertFalse(reserved_slot.is_fairness_filled)

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=True, DISCOVERY_EVENTS_ENABLED=True)
    def test_discovery_ranks_eligible_new_content_and_excludes_prayer_altar(self):
        old_sermon = self.create_sermon("Older sermon", published_at=timezone.now() - timedelta(days=45))
        new_sermon = self.create_sermon("New sermon")
        self.create_sermon("Prayer Altar", category="Prayer Altar")
        self.create_sermon("Private sermon", visibility="private")

        response = self.client.get("/api/v1/sermons/discover/?surface=home")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        ids = [item["id"] for item in response.data["results"]]
        self.assertEqual(ids, [new_sermon.id, old_sermon.id])

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=True, DISCOVERY_EVENTS_ENABLED=False)
    def test_ranked_discovery_requires_event_collection(self):
        response = self.client.get("/api/v1/sermons/discover/?surface=home")

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertIn("event ingestion", response.data["detail"])

    @override_settings(DISCOVERY_ALGORITHM_ENABLED=True)
    def test_following_surface_is_chronological_and_limited_to_followed_churches(self):
        followed = self.create_sermon("Followed sermon", published_at=timezone.now() - timedelta(days=2))
        self.church.followers.add(self.viewer)
        other_owner = User.objects.create_user(username="other-owner", email="other@example.com", password="StrongPass123!")
        other_church = Church.objects.create(name="Other Church", slug="other-church", owner=other_owner)
        other = Sermon.objects.create(
            church=other_church,
            speaker="Another pastor",
            title="Not followed",
            is_published=True,
            published_at=timezone.now(),
        )

        response = self.client.get("/api/v1/sermons/discover/?surface=following")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([item["id"] for item in response.data["results"]], [followed.id])
        self.assertNotIn(other.id, [item["id"] for item in response.data["results"]])

    @override_settings(PLAYBACK_ANALYTICS_ENABLED=True)
    def test_playback_heartbeat_is_authenticated_idempotent_and_conservative(self):
        sermon = self.create_sermon("Heartbeat sermon")
        session_id = uuid4()
        first_event_id = uuid4()
        first = self.client.post(
            f"/api/v1/sermons/{sermon.id}/heartbeat/",
            {"session_id": str(session_id), "event_id": str(first_event_id), "position_seconds": 10},
            format="json",
        )
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(first.data["qualified_watch_seconds"], 0)

        playback_session = PlaybackSession.objects.get(user=self.viewer, sermon=sermon, session_id=session_id)
        PlaybackSession.objects.filter(pk=playback_session.pk).update(
            last_heartbeat_at=timezone.now() - timedelta(seconds=15),
            last_position_seconds=10,
        )
        second_event_id = uuid4()
        second = self.client.post(
            f"/api/v1/sermons/{sermon.id}/heartbeat/",
            {"session_id": str(session_id), "event_id": str(second_event_id), "position_seconds": 25},
            format="json",
        )
        self.assertEqual(second.status_code, status.HTTP_200_OK)
        self.assertEqual(second.data["qualified_watch_seconds"], 15)
        self.assertFalse(second.data["qualified_view"])

        duplicate = self.client.post(
            f"/api/v1/sermons/{sermon.id}/heartbeat/",
            {"session_id": str(session_id), "event_id": str(second_event_id), "position_seconds": 25},
            format="json",
        )
        self.assertEqual(duplicate.status_code, status.HTTP_200_OK)
        self.assertTrue(duplicate.data["duplicate"])
        self.assertEqual(PlaybackEvent.objects.filter(session=playback_session).count(), 2)

        playback_session.refresh_from_db()
        PlaybackSession.objects.filter(pk=playback_session.pk).update(
            last_heartbeat_at=timezone.now() - timedelta(seconds=15),
            last_position_seconds=25,
        )
        third = self.client.post(
            f"/api/v1/sermons/{sermon.id}/heartbeat/",
            {"session_id": str(session_id), "event_id": str(uuid4()), "position_seconds": 40},
            format="json",
        )
        self.assertEqual(third.status_code, status.HTTP_200_OK)
        self.assertEqual(third.data["qualified_watch_seconds"], 30)
        self.assertTrue(third.data["qualified_view"])

    @override_settings(PLAYBACK_ANALYTICS_ENABLED=True)
    def test_playback_heartbeat_rejects_unavailable_content_and_impossible_positions(self):
        private_sermon = self.create_sermon("Private sermon", visibility="private")
        private_response = self.client.post(
            f"/api/v1/sermons/{private_sermon.id}/heartbeat/",
            {"session_id": str(uuid4()), "event_id": str(uuid4()), "position_seconds": 10},
            format="json",
        )
        self.assertEqual(private_response.status_code, status.HTTP_404_NOT_FOUND)

        sermon = self.create_sermon("Position check")
        invalid_position = self.client.post(
            f"/api/v1/sermons/{sermon.id}/heartbeat/",
            {"session_id": str(uuid4()), "event_id": str(uuid4()), "position_seconds": 121},
            format="json",
        )
        self.assertEqual(invalid_position.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(PlaybackEvent.objects.count(), 0)

    @override_settings(PLAYBACK_ANALYTICS_ENABLED=False, DISCOVERY_EVENTS_ENABLED=False)
    def test_playback_heartbeat_is_disabled_by_default(self):
        sermon = self.create_sermon("Events disabled")

        response = self.client.post(
            f"/api/v1/sermons/{sermon.id}/heartbeat/",
            {"session_id": str(uuid4()), "event_id": str(uuid4()), "position_seconds": 10},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(PlaybackEvent.objects.count(), 0)

    def test_playback_heartbeat_requires_authentication(self):
        sermon = self.create_sermon("Auth required")
        self.client.force_authenticate(user=None)

        response = self.client.post(
            f"/api/v1/sermons/{sermon.id}/heartbeat/",
            {"session_id": str(uuid4()), "event_id": str(uuid4()), "position_seconds": 10},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)


class LiveStreamTests(APITestCase):
    def test_schedule_broadcast_accepts_notice_image(self):
        host = User.objects.create_user(username="schedule-image-host", email="schedule-image@example.com", password="StrongPass123!")
        self.client.force_authenticate(user=host)

        response = self.client.post("/api/v1/streams/schedule/", {
            "title": "Sunday notice",
            "description": "A scheduled notice",
            "scheduled_for": (timezone.now() + timedelta(days=2)).isoformat(),
            "schedule_type": LiveStream.ScheduleType.VIDEO,
            "speaker_name": "Pastor Grace",
            "scripture_reference": "Psalm 23",
            "schedule_timezone": "Africa/Kampala",
            "thumbnail_file": SimpleUploadedFile(
                "notice.jpg",
                b"jpeg-image-bytes",
                content_type="image/jpeg",
            ),
        }, format="multipart")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        stream = LiveStream.objects.get(id=response.data["id"])
        self.assertTrue(stream.thumbnail_url)
        self.assertTrue(response.data["thumbnail_url"])

    def test_schedule_broadcast_persists_owner_and_schedule_details(self):
        host = User.objects.create_user(username="schedule-host", email="schedule-host@example.com", password="StrongPass123!")
        self.client.force_authenticate(user=host)
        scheduled_for = timezone.now() + timedelta(days=2)

        response = self.client.post("/api/v1/streams/schedule/", {
            "title": "Midweek prayer",
            "description": "A community prayer service",
            "scheduled_for": scheduled_for.isoformat(),
            "schedule_type": LiveStream.ScheduleType.PRAYER_SUMMIT,
            "scripture_reference": "Romans 8:28",
            "schedule_timezone": "Africa/Kampala",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        stream = LiveStream.objects.get(id=response.data["id"])
        self.assertEqual(stream.created_by, host)
        self.assertEqual(stream.status, LiveStream.Status.SCHEDULED)
        self.assertEqual(stream.schedule_type, LiveStream.ScheduleType.PRAYER_SUMMIT)
        self.assertEqual(stream.scripture_reference, "Romans 8:28")
        self.assertEqual(stream.schedule_timezone, "Africa/Kampala")
        self.assertTrue(response.data["is_owner"])

    def test_schedule_broadcast_rejects_past_times_and_reschedules_future_times(self):
        host = User.objects.create_user(username="schedule-editor", email="schedule-editor@example.com", password="StrongPass123!")
        self.client.force_authenticate(user=host)

        past = self.client.post("/api/v1/streams/schedule/", {
            "title": "Past service",
            "scheduled_for": (timezone.now() - timedelta(minutes=1)).isoformat(),
        }, format="json")
        self.assertEqual(past.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("scheduled_for", past.data)

        invalid_timezone = self.client.post("/api/v1/streams/schedule/", {
            "title": "Invalid timezone service",
            "scheduled_for": (timezone.now() + timedelta(days=1)).isoformat(),
            "schedule_timezone": "Mars/Olympus",
        }, format="json")
        self.assertEqual(invalid_timezone.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("schedule_timezone", invalid_timezone.data)

        scheduled = self.client.post("/api/v1/streams/schedule/", {
            "title": "Upcoming service",
            "scheduled_for": (timezone.now() + timedelta(days=1)).isoformat(),
        }, format="json")
        self.assertEqual(scheduled.status_code, status.HTTP_201_CREATED)

        past_update = self.client.patch(
            f"/api/v1/streams/{scheduled.data['id']}/reschedule/",
            {"scheduled_for": (timezone.now() - timedelta(minutes=1)).isoformat()},
            format="json",
        )
        self.assertEqual(past_update.status_code, status.HTTP_400_BAD_REQUEST)

        updated_time = timezone.now() + timedelta(days=3)
        updated = self.client.patch(
            f"/api/v1/streams/{scheduled.data['id']}/reschedule/",
            {"title": "Updated service", "scheduled_for": updated_time.isoformat()},
            format="json",
        )

        self.assertEqual(updated.status_code, status.HTTP_200_OK)
        self.assertEqual(updated.data["title"], "Updated service")
        self.assertEqual(LiveStream.objects.get(id=scheduled.data["id"]).scheduled_for, updated_time)

    def test_only_owner_can_reschedule_broadcast(self):
        host = User.objects.create_user(username="schedule-owner", email="schedule-owner@example.com", password="StrongPass123!")
        other_user = User.objects.create_user(username="schedule-other", email="schedule-other@example.com", password="StrongPass123!")
        stream = LiveStream.objects.create(
            created_by=host,
            title="Owned service",
            scheduled_for=timezone.now() + timedelta(days=1),
        )
        self.client.force_authenticate(user=other_user)

        response = self.client.patch(
            f"/api/v1/streams/{stream.id}/reschedule/",
            {"title": "Hijacked service"},
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        stream.refresh_from_db()
        self.assertEqual(stream.title, "Owned service")

    def test_member_can_create_churchless_live_visible_to_other_users(self):
        host = User.objects.create_user(username="live-host", email="host@example.com", password="StrongPass123!")
        viewer = User.objects.create_user(username="live-viewer", email="viewer@example.com", password="StrongPass123!")
        self.client.force_authenticate(user=host)
        started_at = timezone.now()

        created = self.client.post("/api/v1/streams/", {
            "title": "Community prayer live",
            "status": LiveStream.Status.LIVE,
            "scheduled_for": started_at.isoformat(),
            "started_at": started_at.isoformat(),
        }, format="json")

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        stream = LiveStream.objects.get(id=created.data["id"])
        self.assertIsNone(stream.church)
        self.assertEqual(stream.created_by, host)

        self.client.force_authenticate(user=viewer)
        listed = self.client.get("/api/v1/streams/", {"status": "live"})
        self.assertEqual(listed.status_code, status.HTTP_200_OK)
        self.assertEqual(listed.data["count"], 1)
        self.assertEqual(listed.data["results"][0]["host_name"], "live-host")

        denied_update = self.client.patch(f"/api/v1/streams/{stream.id}/", {"status": "ended"}, format="json")
        self.assertEqual(denied_update.status_code, status.HTTP_403_FORBIDDEN)

    @patch("api.views.boto3.client")
    def test_ivs_start_reports_safe_error_code_and_stage(self, ivs_client_factory):
        host = User.objects.create_user(username="ivs-denied", email="ivs-denied@example.com", password="StrongPass123!")
        ivs_client_factory.return_value.create_channel.side_effect = ClientError(
            {"Error": {"Code": "AccessDeniedException", "Message": "Sensitive AWS response detail"}},
            "CreateChannel",
        )
        self.client.force_authenticate(user=host)

        response = self.client.post("/api/v1/streams/start/", {
            "title": "Denied broadcast",
            "scheduled_for": timezone.now().isoformat(),
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(response.data["code"], "AccessDeniedException")
        self.assertEqual(response.data["stage"], "create_channel")
        self.assertNotIn("Sensitive AWS response detail", response.data["detail"])
        self.assertFalse(LiveStream.objects.filter(title="Denied broadcast").exists())

    @patch("api.views.boto3.client")
    def test_ivs_broadcast_credentials_are_private_to_host(self, ivs_client_factory):
        host = User.objects.create_user(username="ivs-host", email="ivs-host@example.com", password="StrongPass123!")
        viewer = User.objects.create_user(username="ivs-viewer", email="ivs-viewer@example.com", password="StrongPass123!")
        ivs_client = ivs_client_factory.return_value
        ivs_client.create_channel.return_value = {
            "channel": {
                "arn": "arn:aws:ivs:us-east-1:123456789012:channel/test",
                "ingestEndpoint": "abcd.global-contribute.live-video.net",
                "playbackUrl": "https://abcd.us-east-1.playback.live-video.net/api/video/v1/us-east-1.123456789012.channel.test.m3u8",
            },
            "streamKey": {"arn": "arn:aws:ivs:us-east-1:123456789012:stream-key/test", "value": "private-key"},
        }
        self.client.force_authenticate(user=host)

        created = self.client.post("/api/v1/streams/start/", {
            "title": "Gospread community live",
            "description": "Live from Gospread",
            "scheduled_for": timezone.now().isoformat(),
        }, format="json")

        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        self.assertEqual(created.data["stream_key"], "private-key")
        self.assertEqual(created.data["playback_url"], ivs_client.create_channel.return_value["channel"]["playbackUrl"])
        ivs_client.create_stream_key.assert_not_called()
        stream = LiveStream.objects.get(id=created.data["id"])
        self.assertEqual(stream.created_by, host)
        self.assertEqual(stream.status, LiveStream.Status.SCHEDULED)
        self.assertIsNone(stream.started_at)

        ivs_client.get_stream.return_value = {"stream": {"state": "LIVE"}}
        synced = self.client.post(f"/api/v1/streams/{stream.id}/sync/", {}, format="json")
        self.assertEqual(synced.status_code, status.HTTP_200_OK)
        self.assertTrue(synced.data["active"])
        self.assertEqual(synced.data["status"], LiveStream.Status.LIVE)
        stream.refresh_from_db()
        self.assertIsNotNone(stream.started_at)
        ivs_client.get_stream.return_value = {"stream": {"state": "LIVE"}}

        self.client.force_authenticate(user=viewer)
        listed = self.client.get("/api/v1/streams/", {"status": "live"})
        self.assertEqual(listed.status_code, status.HTTP_200_OK)
        self.assertEqual(listed.data["results"][0]["playback_url"], stream.playback_url)
        self.assertNotIn("stream_key", listed.data["results"][0])
        self.assertNotIn("ivs_channel_arn", listed.data["results"][0])
        self.assertNotIn("ivs_stream_key_arn", listed.data["results"][0])
        denied_end = self.client.post(f"/api/v1/streams/{stream.id}/end/", {}, format="json")
        self.assertEqual(denied_end.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=host)
        ended = self.client.post(f"/api/v1/streams/{stream.id}/end/", {}, format="json")
        self.assertEqual(ended.status_code, status.HTTP_200_OK)
        self.assertEqual(ended.data["status"], LiveStream.Status.ENDED)
        ivs_client.stop_stream.assert_called_once_with(channelArn=stream.ivs_channel_arn)
        ivs_client.delete_stream_key.assert_called_once_with(arn=stream.ivs_stream_key_arn)

    @patch("api.views.boto3.client")
    def test_idle_ivs_channel_stays_out_of_live_feed(self, ivs_client_factory):
        host = User.objects.create_user(username="ivs-idle", email="ivs-idle@example.com", password="StrongPass123!")
        ivs_client = ivs_client_factory.return_value
        ivs_client.create_channel.return_value = {
            "channel": {
                "arn": "arn:aws:ivs:us-east-1:123456789012:channel/idle",
                "ingestEndpoint": "idle.global-contribute.live-video.net",
                "playbackUrl": "https://idle.us-east-1.playback.live-video.net/channel.m3u8",
            },
            "streamKey": {"arn": "arn:aws:ivs:us-east-1:123456789012:stream-key/idle", "value": "private-key"},
        }
        ivs_client.get_stream.side_effect = ClientError(
            {"Error": {"Code": "ResourceNotFoundException", "Message": "Channel is not broadcasting"}},
            "GetStream",
        )
        self.client.force_authenticate(user=host)

        created = self.client.post("/api/v1/streams/start/", {
            "title": "Not broadcasting yet",
            "scheduled_for": timezone.now().isoformat(),
        }, format="json")
        self.assertEqual(created.status_code, status.HTTP_201_CREATED)
        ivs_client.create_stream_key.assert_not_called()
        stream_id = created.data["id"]

        synced = self.client.post(f"/api/v1/streams/{stream_id}/sync/", {}, format="json")
        self.assertEqual(synced.status_code, status.HTTP_200_OK)
        self.assertFalse(synced.data["active"])
        self.assertEqual(synced.data["status"], LiveStream.Status.SCHEDULED)

        self.client.force_authenticate(user=None)
        listed = self.client.get("/api/v1/streams/", {"status": "live"})
        self.assertEqual(listed.status_code, status.HTTP_200_OK)
        self.assertEqual(listed.data["count"], 0)

        self.client.force_authenticate(user=host)
        ended = self.client.post(f"/api/v1/streams/{stream_id}/end/", {}, format="json")
        self.assertEqual(ended.status_code, status.HTTP_200_OK)
        self.assertEqual(ended.data["status"], LiveStream.Status.ENDED)
        ivs_client.stop_stream.assert_not_called()
        ivs_client.delete_stream_key.assert_called_once_with(
            arn="arn:aws:ivs:us-east-1:123456789012:stream-key/idle"
        )

    @patch("api.management.commands.check_ivs.boto3.client")
    def test_check_ivs_command_creates_and_cleans_temporary_resources(self, ivs_client_factory):
        ivs_client = ivs_client_factory.return_value
        ivs_client.create_channel.return_value = {
            "channel": {"arn": "arn:aws:ivs:us-east-1:123456789012:channel/check"},
            "streamKey": {"arn": "arn:aws:ivs:us-east-1:123456789012:stream-key/check"},
        }
        ivs_client.get_stream.side_effect = ClientError(
            {"Error": {"Code": "ChannelNotBroadcasting", "Message": "Channel is not broadcasting"}},
            "GetStream",
        )
        ivs_client.stop_stream.side_effect = ClientError(
            {"Error": {"Code": "ChannelNotBroadcasting", "Message": "Channel is not broadcasting"}},
            "StopStream",
        )
        output = StringIO()

        call_command("check_ivs", stdout=output)

        ivs_client.create_stream_key.assert_not_called()
        ivs_client.delete_stream_key.assert_called_once_with(
            arn="arn:aws:ivs:us-east-1:123456789012:stream-key/check"
        )
        ivs_client.delete_channel.assert_called_once_with(
            arn="arn:aws:ivs:us-east-1:123456789012:channel/check"
        )
        ivs_client.get_stream.assert_called_once_with(
            channelArn="arn:aws:ivs:us-east-1:123456789012:channel/check"
        )
        ivs_client.stop_stream.assert_called_once_with(
            channelArn="arn:aws:ivs:us-east-1:123456789012:channel/check"
        )
        self.assertIn("create/read/stop/delete permissions", output.getvalue())
        self.assertIn("temporary resources were removed", output.getvalue())

    @patch("api.management.commands.check_ivs.boto3.client")
    def test_check_ivs_command_cleans_resources_when_stream_check_fails(self, ivs_client_factory):
        ivs_client = ivs_client_factory.return_value
        ivs_client.create_channel.return_value = {
            "channel": {"arn": "arn:aws:ivs:us-east-1:123456789012:channel/check"},
            "streamKey": {"arn": "arn:aws:ivs:us-east-1:123456789012:stream-key/check"},
        }
        ivs_client.get_stream.side_effect = ClientError(
            {"Error": {"Code": "AccessDeniedException", "Message": "Sensitive AWS response detail"}},
            "GetStream",
        )

        with self.assertRaisesMessage(CommandError, "get_stream in us-east-1 (AccessDeniedException)"):
            call_command("check_ivs", stdout=StringIO())

        ivs_client.delete_stream_key.assert_called_once_with(
            arn="arn:aws:ivs:us-east-1:123456789012:stream-key/check"
        )
        ivs_client.delete_channel.assert_called_once_with(
            arn="arn:aws:ivs:us-east-1:123456789012:channel/check"
        )


class LiveStreamInteractionTests(APITestCase):
    def test_host_can_post_and_list_live_chat_messages(self):
        host = User.objects.create_user(username="chat-host", email="chat-host@example.com", password="StrongPass123!")
        church = Church.objects.create(name="Chat Church", slug="chat-church", owner=host)
        stream = LiveStream.objects.create(
            church=church,
            created_by=host,
            title="Prayer service",
            status=LiveStream.Status.LIVE,
            scheduled_for=timezone.now(),
            started_at=timezone.now(),
        )
        self.client.force_authenticate(user=host)

        post_response = self.client.post(f"/api/v1/streams/{stream.id}/chat/", {"message": "Amen!"}, format="json")
        self.assertEqual(post_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(post_response.data["message"], "Amen!")

        list_response = self.client.get(f"/api/v1/streams/{stream.id}/chat/")
        self.assertEqual(list_response.status_code, status.HTTP_200_OK)
        self.assertEqual(list_response.data["count"], 1)
        self.assertEqual(list_response.data["results"][0]["message"], "Amen!")

    def test_viewer_join_increments_stream_count_and_leave_reduces_it(self):
        host = User.objects.create_user(username="viewer-host", email="viewer-host@example.com", password="StrongPass123!")
        viewer = User.objects.create_user(username="viewer-user", email="viewer-user@example.com", password="StrongPass123!")
        church = Church.objects.create(name="Viewer Church", slug="viewer-church", owner=host)
        stream = LiveStream.objects.create(
            church=church,
            created_by=host,
            title="Worship live",
            status=LiveStream.Status.LIVE,
            scheduled_for=timezone.now(),
            started_at=timezone.now(),
            viewer_count=0,
        )

        self.client.force_authenticate(user=viewer)
        join_response = self.client.post(f"/api/v1/streams/{stream.id}/join/", {"session_id": "sess-1"}, format="json")
        self.assertEqual(join_response.status_code, status.HTTP_200_OK)
        stream.refresh_from_db()
        self.assertEqual(stream.viewer_count, 1)

        leave_response = self.client.post(f"/api/v1/streams/{stream.id}/leave/", {"session_id": "sess-1"}, format="json")
        self.assertEqual(leave_response.status_code, status.HTTP_200_OK)
        stream.refresh_from_db()
        self.assertEqual(stream.viewer_count, 0)


class ChurchEntryTests(APITestCase):
    def test_church_detail_includes_pastor_stars_media_and_schedule(self):
        pastor = User.objects.create_user(
            username="entry-pastor",
            email="entry@example.com",
            password="StrongPass123!",
            first_name="Mary",
            last_name="Kamau",
        )
        church = Church.objects.create(
            name="Entry Church",
            slug="entry-church",
            owner=pastor,
            description="A church for the city.",
        )
        Sermon.objects.create(
            church=church,
            title="Hope for the city",
            speaker="Pastor Mary",
            media_url="https://example.com/hope.mp4",
            thumbnail_url="https://example.com/hope.jpg",
            is_published=True,
            is_featured=True,
            published_at=timezone.now(),
        )
        SermonShort.objects.create(
            church=church,
            title="One minute of hope",
            speaker="Worship Leader Jane",
            thumbnail_url="https://example.com/short.jpg",
            is_published=True,
        )
        stream = LiveStream.objects.create(
            church=church,
            title="Sunday service",
            status=LiveStream.Status.SCHEDULED,
            scheduled_for=timezone.now() + timedelta(days=1),
        )
        ChurchEvent.objects.create(
            church=church,
            stream=stream,
            title="Sunday worship",
            event_type=ChurchEvent.EventType.SERVICE,
            starts_at=timezone.now() + timedelta(days=1),
            location="Main sanctuary",
            is_featured=True,
        )

        response = self.client.get("/api/v1/churches/entry-church/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["head_pastor"]["name"], "Mary Kamau")
        self.assertEqual(response.data["head_pastor"]["title"], "Head Pastor")
        self.assertGreaterEqual(len(response.data["top_stars"]), 2)
        self.assertEqual(response.data["media"][0]["title"], "One minute of hope")
        self.assertEqual(response.data["schedule"][0]["title"], "Sunday worship")
        self.assertEqual(response.data["schedule"][0]["stream_status"], LiveStream.Status.SCHEDULED)

    def test_media_posts_create_a_church_and_shorts_require_video(self):
        pastor = User.objects.create_user(
            username="churchless-pastor",
            email="churchless@example.com",
            password="StrongPass123!",
        )
        token = self.client.post(reverse("token"), {"email": "churchless@example.com", "password": "StrongPass123!"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")

        sermon = self.client.post("/api/v1/sermons/", {
            "title": "Churchless media",
            "speaker": "Pastor Without Church",
            "kind": "video",
            "is_published": True,
        }, format="json")
        short = self.client.post("/api/v1/shorts/", {
            "title": "Churchless short",
            "speaker": "Pastor Without Church",
            "thumbnail_url": "https://example.com/churchless.jpg",
            "is_published": True,
        }, format="json")

        self.assertEqual(sermon.status_code, status.HTTP_201_CREATED)
        self.assertTrue(Church.objects.filter(owner=pastor).exists())
        self.assertEqual(short.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("video_file", short.data)


class MinistryFeatureTests(APITestCase):
    def test_donation_checkout_requires_authentication(self):
        self.client.credentials()
        response = self.client.post("/api/v1/donations/checkout/", {
            "amount": "50.00",
            "currency": "usd",
            "frequency": "one_time",
            "donor_name": "Jane Donor",
            "donor_email": "jane@example.com",
            "fund_name": "Missions",
            "provider": "stripe",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_authenticated_user_can_create_church_without_slug(self):
        pastor = User.objects.create_user(
            username="create-church-pastor",
            email="createchurch@example.com",
            password="StrongPass123!",
        )
        token = self.client.post(reverse("token"), {"email": "createchurch@example.com", "password": "StrongPass123!"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")

        response = self.client.post("/api/v1/churches/", {
            "name": "New Gospel Center",
            "description": "A welcoming church for the city.",
            "location": "Nairobi",
            "ministry_focus": "Youth and worship",
            "email": "hello@newgospel.org",
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["name"], "New Gospel Center")
        self.assertEqual(response.data["slug"], "new-gospel-center")
        self.assertEqual(response.data["owner"], pastor.id)

    def setUp(self):
        self.pastor = User.objects.create_user(
            username="feature-pastor",
            email="features@example.com",
            password="StrongPass123!",
        )
        self.church = Church.objects.create(name="Feature Church", slug="feature-church", owner=self.pastor)
        token = self.client.post(reverse("token"), {"email": "features@example.com", "password": "StrongPass123!"}, format="json")
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token.data['access']}")

    def test_pastor_can_create_worship_song_with_slides(self):
        response = self.client.post("/api/v1/worship-songs/", {
            "church": self.church.id,
            "title": "Amazing Grace",
            "author": "John Newton",
            "key": "G",
            "slides": [
                {"order": 1, "text": "Amazing grace"},
                {"order": 2, "text": "Through many dangers"},
            ],
        }, format="json")

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data["title"], "Amazing Grace")
        self.assertEqual(len(response.data["slides"]), 2)

    def test_giving_funds_include_completed_donation_totals(self):
        fund = GivingFund.objects.create(church=self.church, name="Missions", goal_amount=1000)
        Donation.objects.create(
            church=self.church,
            fund=fund,
            donor=self.pastor,
            amount=25,
            status=Donation.Status.COMPLETED,
        )

        response = self.client.get("/api/v1/giving-funds/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["results"][0]["name"], "Missions")
        self.assertEqual(response.data["results"][0]["raised_amount"], "25.00")

    def test_donor_checkout_creates_pending_donation_and_can_confirm(self):
        fund = GivingFund.objects.create(church=self.church, name="Tithes & Offerings", goal_amount=1000)

        checkout = self.client.post("/api/v1/donations/checkout/", {
            "fund": fund.id,
            "amount": "50.00",
            "currency": "usd",
            "frequency": "one_time",
            "donor_name": "Jane Donor",
            "donor_email": "jane@example.com",
        }, format="json")

        self.assertEqual(checkout.status_code, status.HTTP_201_CREATED)
        self.assertEqual(checkout.data["status"], PaymentGatewayCheckout.Status.PENDING)
        self.assertEqual(checkout.data["donation"]["status"], Donation.Status.PENDING)

        confirm = self.client.post("/api/v1/donations/confirm/", {
            "gateway_reference": checkout.data["gateway_reference"],
        }, format="json")

        self.assertEqual(confirm.status_code, status.HTTP_200_OK)
        self.assertEqual(confirm.data["status"], PaymentGatewayCheckout.Status.PAID)
        self.assertEqual(confirm.data["donation"]["status"], Donation.Status.COMPLETED)


class OnboardingTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(username="ob", email="ob@example.com", password="StrongPass123!")

    def test_questions_are_public_per_track(self):
        response = self.client.get(reverse("onboarding-questions"), {"track": "artiste"})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertTrue(response.data["questions"])
        self.assertEqual(self.client.get(reverse("onboarding-questions"), {"track": "x"}).status_code, 400)

    def test_submit_sets_role_and_marks_complete(self):
        self.client.force_authenticate(self.user)
        self.assertFalse(self.client.get(reverse("onboarding")).data["completed"])
        bad = self.client.post(reverse("onboarding"), {"track": "creator", "answers": {}}, format="json")
        self.assertEqual(bad.status_code, 400)
        answers = {
            "creator_name": "Faith Talks", "categories": ["Podcast"], "topics": ["Prayer"],
            "content_ownership": "Original", "full_name": "Jane Doe", "email": "Jane@Example.com",
            "social_links": ["https://youtube.com/@faith"],
        }
        invalid = self.client.post(reverse("onboarding"), {"track": "creator", "answers": {**answers, "social_links": ["nope"]}}, format="json")
        self.assertEqual(invalid.status_code, 400)
        ok = self.client.post(reverse("onboarding"), {"track": "creator", "answers": answers}, format="json")
        self.assertEqual(ok.status_code, 200)
        self.user.refresh_from_db()
        self.assertEqual(self.user.role, User.Role.CREATOR)
        self.assertTrue(ok.data["user"]["onboarding_completed"])
        self.assertEqual(ok.data["answers"]["email"], "jane@example.com")
