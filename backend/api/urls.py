from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    ChangePasswordView, ChurchEventViewSet, ChurchViewSet, CommunityPostViewSet, DonationViewSet, EmailVerificationConfirmView,
    EmailVerificationRequestView, FeedbackSubmissionView, GivingFundViewSet,
    AudioSpaceEndView, AudioSpaceListView, AudioSpaceParticipantsView, AudioSpaceTokenView, GospreadTokenRefreshView, GospreadTokenView, DirectoryView, HealthCheckView, LiveStreamViewSet, LogoutView, MeView,
    NotificationListView, NotificationPreferenceView, NotificationReadView, NotificationStreamView,
    PasswordResetConfirmView, PayoutAccountViewSet, PasswordResetRequestView, PublicUserProfileView,
    PrayerRequestViewSet, RandomScriptureView, SavedSermonViewSet, SermonShortViewSet,
    CreatorAnalyticsView, DiscoveryConfigView, DiscoveryFairnessReportView, SermonHeartbeatView, SermonUploadChunkView, SermonUploadCompleteView, SermonUploadSessionDiscardView, SermonUploadSessionView, SermonViewSet,
    OnboardingQuestionsView, OnboardingView, SignupView, StreakCheckinView, VerificationApplicationView,
    VerificationAppealView, WatchProgressViewSet, WorshipSongViewSet,
)

router = DefaultRouter()
router.register("churches", ChurchViewSet, basename="church")
router.register("community/posts", CommunityPostViewSet, basename="community-post")
router.register("sermons", SermonViewSet, basename="sermon")
router.register("shorts", SermonShortViewSet, basename="short")
router.register("streams", LiveStreamViewSet, basename="stream")
router.register("events", ChurchEventViewSet, basename="event")
router.register("prayers", PrayerRequestViewSet, basename="prayer")
router.register("giving-funds", GivingFundViewSet, basename="giving-fund")
router.register("payout-accounts", PayoutAccountViewSet, basename="payout-account")
router.register("donations", DonationViewSet, basename="donation")
router.register("worship-songs", WorshipSongViewSet, basename="worship-song")
router.register("saved", SavedSermonViewSet, basename="saved")
router.register("progress", WatchProgressViewSet, basename="progress")

urlpatterns = [
    path("feedback/", FeedbackSubmissionView.as_view(), name="feedback"),
    path("notifications/", NotificationListView.as_view(), name="notifications"),
    path("notifications/preferences/", NotificationPreferenceView.as_view(), name="notification-preferences"),
    path("notifications/stream/", NotificationStreamView.as_view(), name="notification-stream"),
    path("notifications/read-all/", NotificationReadView.as_view(), name="notifications-read-all"),
    path("notifications/<int:notification_id>/read/", NotificationReadView.as_view(), name="notification-read"),
    path("directory/", DirectoryView.as_view(), name="directory"),
    path("health/", HealthCheckView.as_view(), name="health"),
    path("profiles/<str:username>/", PublicUserProfileView.as_view(), name="public-user-profile"),
    path("discovery/config/", DiscoveryConfigView.as_view(), name="discovery-config"),
    path("discovery/fairness-report/", DiscoveryFairnessReportView.as_view(), name="discovery-fairness-report"),
    path("analytics/", CreatorAnalyticsView.as_view(), name="creator-analytics"),
    path("audio-spaces/token/", AudioSpaceTokenView.as_view(), name="audio-space-token"),
    path("audio-spaces/", AudioSpaceListView.as_view(), name="audio-space-list"),
    path("audio-spaces/end/", AudioSpaceEndView.as_view(), name="audio-space-end"),
    path("audio-spaces/participants/", AudioSpaceParticipantsView.as_view(), name="audio-space-participants"),

    # Primary auth endpoints (canonical)
    path("auth/signup/", SignupView.as_view(), name="signup"),
    path("auth/token/", GospreadTokenView.as_view(), name="token"),
    path("auth/token/refresh/", GospreadTokenRefreshView.as_view(), name="token-refresh"),
    path("auth/logout/", LogoutView.as_view(), name="logout"),
    path("auth/change-password/", ChangePasswordView.as_view(), name="change-password"),
    path("auth/password-reset/", PasswordResetRequestView.as_view(), name="password-reset"),
    path("auth/password-reset/confirm/", PasswordResetConfirmView.as_view(), name="password-reset-confirm"),
    path("auth/email/verification/", EmailVerificationRequestView.as_view(), name="email-verification-request"),
    path("auth/email/verify/", EmailVerificationConfirmView.as_view(), name="email-verification-confirm"),
    path("auth/me/", MeView.as_view(), name="me"),
    path("onboarding/questions/", OnboardingQuestionsView.as_view(), name="onboarding-questions"),
    path("onboarding/", OnboardingView.as_view(), name="onboarding"),
    path("verification/application/", VerificationApplicationView.as_view(), name="verification-application"),
    path("verification/application/appeal/", VerificationAppealView.as_view(), name="verification-appeal"),
    path("auth/streak/checkin/", StreakCheckinView.as_view(), name="streak-checkin"),

    # Alias endpoints to match frontend djangoApi.ts expectations
    path("auth/login/", GospreadTokenView.as_view(), name="login"),
    path("auth/register/", SignupView.as_view(), name="register"),

    path("scriptures/random/", RandomScriptureView.as_view(), name="random-scripture"),
    path("sermons/uploads/", SermonUploadSessionView.as_view(), name="sermon-upload-session"),
    path("sermons/uploads/<uuid:upload_id>/", SermonUploadSessionDiscardView.as_view(), name="sermon-upload-session-discard"),
    path("sermons/uploads/<uuid:upload_id>/chunks/", SermonUploadChunkView.as_view(), name="sermon-upload-chunk"),
    path("sermons/uploads/<uuid:upload_id>/complete/", SermonUploadCompleteView.as_view(), name="sermon-upload-complete"),
    path("sermons/<int:sermon_id>/heartbeat/", SermonHeartbeatView.as_view(), name="sermon-heartbeat"),
    path("", include(router.urls)),
]
