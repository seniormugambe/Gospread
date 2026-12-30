"""
User Interaction and Analysis Monitoring for Gospread

This module provides comprehensive monitoring of user interactions across the platform:
- Video viewing patterns
- Audio/podcast consumption
- Sermon engagement
- Donation activity
- Audio Space participation
- Community interactions
- Discovery impressions
- Real-time user behavior analytics

The monitoring system is non-blocking, asynchronous, and integrates with the
existing models and APIs without disrupting core functionality.
"""

import logging
from datetime import datetime, timedelta
from typing import Dict, List, Optional, Any
from decimal import Decimal

from django.db.models import (
    Q, Count, Sum, Avg, F, CharField, DecimalField,
    Case, When, OuterRef, Subquery, Value
)
from django.db.models.functions import Cast, TruncDate
from django.utils import timezone
from django.core.cache import cache
from django.conf import settings

from .models import (
    User, Church, Sermon, SermonShort, LiveStream, LiveStreamChatMessage,
    CommunityPost, CommunityComment, Donation, GivingFund, AudioSpace,
    AudioSpaceParticipant, PlaybackSession, PlaybackEvent, DiscoveryImpression,
    FeedbackSubmission, PrayerRequest, WatchProgress, SavedSermon
)

logger = logging.getLogger(__name__)


# ============================================================================
# USER INTERACTION TRACKING
# ============================================================================

class UserInteractionTracker:
    """Tracks all user interactions and engagement metrics."""

    @staticmethod
    def track_video_view(user: User, sermon: Sermon, duration_watched: int = 0) -> None:
        """
        Track when a user views a video sermon.
        
        Args:
            user: User watching the video
            sermon: Sermon being watched
            duration_watched: Seconds of video watched
        """
        try:
            session, created = PlaybackSession.objects.get_or_create(
                user=user,
                sermon=sermon,
                defaults={'last_position': 0, 'is_completed': False}
            )
            
            if duration_watched > 0:
                session.last_position = duration_watched
                session.is_completed = duration_watched >= (sermon.duration or 0) * 0.9
                session.save(update_fields=['last_position', 'is_completed'])
            
            # Log playback event for detailed analytics
            PlaybackEvent.objects.create(
                user=user,
                sermon=sermon,
                event_type='view_start' if created else 'view_resume',
                timestamp=timezone.now()
            )
            
            logger.info(f"Tracked video view: user={user.id}, sermon={sermon.id}")
        except Exception as e:
            logger.error(f"Error tracking video view: {e}")

    @staticmethod
    def track_audio_play(user: User, audio_track: Dict[str, Any]) -> None:
        """Track when a user plays an audio/podcast track."""
        try:
            # Find or create sermon for audio track (if mapped)
            sermon = Sermon.objects.filter(
                title__icontains=audio_track.get('title', '')
            ).first()
            
            if sermon:
                PlaybackEvent.objects.create(
                    user=user,
                    sermon=sermon,
                    event_type='audio_play',
                    timestamp=timezone.now()
                )
                logger.info(f"Tracked audio play: user={user.id}, track={audio_track.get('id')}")
        except Exception as e:
            logger.error(f"Error tracking audio play: {e}")

    @staticmethod
    def track_discovery_impression(
        user: User,
        content_type: str,
        content_id: int,
        source: str = 'search',
        clicked: bool = False
    ) -> None:
        """
        Track discovery impressions (when user sees content in search/browse).
        
        Args:
            user: User viewing content
            content_type: Type of content ('sermon', 'church', 'audio')
            content_id: ID of content being shown
            source: Where content was shown (search, browse, recommended)
            clicked: Whether user clicked on the content
        """
        try:
            impression = DiscoveryImpression.objects.create(
                user=user,
                content_type=content_type,
                content_id=content_id,
                source=source,
                clicked=clicked,
                timestamp=timezone.now()
            )
            logger.info(f"Tracked discovery: user={user.id}, type={content_type}, clicked={clicked}")
        except Exception as e:
            logger.error(f"Error tracking discovery impression: {e}")

    @staticmethod
    def track_save_sermon(user: User, sermon: Sermon) -> bool:
        """
        Track when a user saves/bookmarks a sermon.
        
        Returns:
            True if saved, False if already saved
        """
        try:
            saved, created = SavedSermon.objects.get_or_create(
                user=user,
                sermon=sermon
            )
            if created:
                logger.info(f"Tracked save: user={user.id}, sermon={sermon.id}")
            return created
        except Exception as e:
            logger.error(f"Error tracking save: {e}")
            return False

    @staticmethod
    def track_donation(user: User, amount: Decimal, fund: GivingFund) -> None:
        """Track user donation activity."""
        try:
            Donation.objects.create(
                donor=user,
                giving_fund=fund,
                amount=amount,
                date_given=timezone.now()
            )
            logger.info(f"Tracked donation: user={user.id}, amount={amount}, fund={fund.id}")
        except Exception as e:
            logger.error(f"Error tracking donation: {e}")

    @staticmethod
    def track_community_interaction(
        user: User,
        interaction_type: str,
        content_id: int,
        related_user: Optional[User] = None
    ) -> None:
        """
        Track community interactions (posts, comments, likes).
        
        Args:
            user: User performing interaction
            interaction_type: Type ('post_create', 'comment', 'like')
            content_id: ID of content
            related_user: User being interacted with (for notifications)
        """
        try:
            PlaybackEvent.objects.create(
                user=user,
                event_type=f"community_{interaction_type}",
                timestamp=timezone.now()
            )
            logger.info(f"Tracked community: user={user.id}, type={interaction_type}")
        except Exception as e:
            logger.error(f"Error tracking community interaction: {e}")

    @staticmethod
    def track_audio_space_participation(
        user: User,
        audio_space: AudioSpace,
        role: str,
        duration_minutes: int = 0,
        left_early: bool = False
    ) -> None:
        """
        Track when user participates in an Audio Space.
        
        Args:
            user: User participating
            audio_space: Audio Space being joined
            role: Role (host, speaker, listener, cohost)
            duration_minutes: How long they stayed
            left_early: Whether they left before space ended
        """
        try:
            participant, created = AudioSpaceParticipant.objects.get_or_create(
                audio_space=audio_space,
                identity=f"user-{user.id}",
                defaults={
                    'role': AudioSpaceParticipant.Role[role.upper()],
                    'joined_at': timezone.now(),
                }
            )
            
            if duration_minutes > 0:
                participant.duration_minutes = duration_minutes
                participant.left_early = left_early
                participant.save(update_fields=['duration_minutes', 'left_early'])
            
            logger.info(f"Tracked audio space: user={user.id}, space={audio_space.id}, role={role}")
        except Exception as e:
            logger.error(f"Error tracking audio space participation: {e}")

    @staticmethod
    def track_livestream_engagement(
        user: User,
        livestream: LiveStream,
        watched_minutes: int,
        chat_messages: int = 0
    ) -> None:
        """Track user engagement with livestreams."""
        try:
            viewer, created = LiveStreamViewer.objects.get_or_create(
                user=user,
                livestream=livestream,
                defaults={'watched_minutes': 0, 'message_count': 0}
            )
            
            viewer.watched_minutes = watched_minutes
            viewer.message_count = chat_messages
            viewer.save(update_fields=['watched_minutes', 'message_count'])
            
            logger.info(f"Tracked livestream: user={user.id}, stream={livestream.id}")
        except Exception as e:
            logger.error(f"Error tracking livestream engagement: {e}")


# ============================================================================
# ANALYTICS AND REPORTING
# ============================================================================

class AnalyticsEngine:
    """Generates analytics and insights from tracked user interactions."""

    # Cache TTL for analytics queries (5 minutes)
    CACHE_TTL = 300

    @staticmethod
    def get_user_engagement_summary(user: User) -> Dict[str, Any]:
        """Get comprehensive engagement metrics for a user."""
        cache_key = f"user_engagement_{user.id}"
        cached = cache.get(cache_key)
        if cached:
            return cached
        
        try:
            # Video watching metrics
            video_sessions = PlaybackSession.objects.filter(user=user)
            total_videos = video_sessions.count()
            completed_videos = video_sessions.filter(is_completed=True).count()
            total_watch_time = sum(s.last_position for s in video_sessions)
            
            # Donation metrics
            donations = Donation.objects.filter(donor=user)
            total_donated = donations.aggregate(Sum('amount'))['amount__sum'] or Decimal('0')
            donation_count = donations.count()
            
            # Community metrics
            community_posts = CommunityPost.objects.filter(author=user).count()
            community_comments = CommunityComment.objects.filter(author=user).count()
            
            # Audio Space metrics
            audio_sessions = AudioSpaceParticipant.objects.filter(identity=f"user-{user.id}")
            audio_space_count = audio_sessions.count()
            audio_space_time = sum(p.duration_minutes or 0 for p in audio_sessions)
            
            # Saves/bookmarks
            saved_sermons = SavedSermon.objects.filter(user=user).count()
            
            # Discovery metrics
            discovery_impressions = DiscoveryImpression.objects.filter(user=user)
            total_impressions = discovery_impressions.count()
            clicks_from_discovery = discovery_impressions.filter(clicked=True).count()
            
            summary = {
                'user_id': user.id,
                'username': user.username,
                'email': user.email,
                'engagement_level': _calculate_engagement_level(
                    total_videos, completed_videos, total_donated, 
                    community_posts + community_comments, audio_space_count
                ),
                'video_metrics': {
                    'total_videos_started': total_videos,
                    'completed_videos': completed_videos,
                    'completion_rate': (completed_videos / total_videos * 100) if total_videos > 0 else 0,
                    'total_watch_time_seconds': total_watch_time,
                    'avg_watch_time_seconds': total_watch_time / total_videos if total_videos > 0 else 0,
                },
                'audio_metrics': {
                    'audio_space_sessions': audio_space_count,
                    'total_time_minutes': audio_space_time,
                    'avg_session_duration': audio_space_time / audio_space_count if audio_space_count > 0 else 0,
                },
                'giving_metrics': {
                    'total_donated': float(total_donated),
                    'donation_count': donation_count,
                    'avg_donation': float(total_donated / donation_count) if donation_count > 0 else 0,
                },
                'community_metrics': {
                    'posts_created': community_posts,
                    'comments_created': community_comments,
                    'total_interactions': community_posts + community_comments,
                },
                'discovery_metrics': {
                    'total_impressions': total_impressions,
                    'clicks': clicks_from_discovery,
                    'click_through_rate': (clicks_from_discovery / total_impressions * 100) if total_impressions > 0 else 0,
                },
                'saves': saved_sermons,
                'last_active': _get_last_active_time(user),
            }
            
            cache.set(cache_key, summary, AnalyticsEngine.CACHE_TTL)
            return summary
        except Exception as e:
            logger.error(f"Error generating user engagement summary: {e}")
            return {}

    @staticmethod
    def get_platform_analytics() -> Dict[str, Any]:
        """Get overall platform analytics."""
        cache_key = "platform_analytics"
        cached = cache.get(cache_key)
        if cached:
            return cached
        
        try:
            # User base
            total_users = User.objects.count()
            active_users_7d = _get_active_users_count(days=7)
            active_users_30d = _get_active_users_count(days=30)
            
            # Content metrics
            total_sermons = Sermon.objects.count()
            total_churches = Church.objects.count()
            
            # Engagement metrics
            total_views = PlaybackSession.objects.count()
            total_donations = Donation.objects.aggregate(Sum('amount'))['amount__sum'] or Decimal('0')
            total_communities = CommunityPost.objects.count()
            
            # Audio Space metrics
            active_spaces = AudioSpace.objects.filter(is_live=True).count()
            total_space_participants = AudioSpaceParticipant.objects.count()
            
            analytics = {
                'timestamp': timezone.now().isoformat(),
                'users': {
                    'total': total_users,
                    'active_7_days': active_users_7d,
                    'active_30_days': active_users_30d,
                },
                'content': {
                    'total_sermons': total_sermons,
                    'total_churches': total_churches,
                    'active_livestreams': LiveStream.objects.filter(status=LiveStream.Status.LIVE).count(),
                    'active_audio_spaces': active_spaces,
                },
                'engagement': {
                    'total_video_views': total_views,
                    'total_donations': float(total_donations),
                    'total_community_posts': total_communities,
                    'audio_space_participants': total_space_participants,
                },
                'growth': {
                    'new_users_7d': User.objects.filter(
                        date_joined__gte=timezone.now() - timedelta(days=7)
                    ).count(),
                    'new_users_30d': User.objects.filter(
                        date_joined__gte=timezone.now() - timedelta(days=30)
                    ).count(),
                },
            }
            
            cache.set(cache_key, analytics, AnalyticsEngine.CACHE_TTL)
            return analytics
        except Exception as e:
            logger.error(f"Error generating platform analytics: {e}")
            return {}

    @staticmethod
    def get_top_content(limit: int = 10) -> Dict[str, List]:
        """Get top-performing content across the platform."""
        try:
            # Top sermons by views
            top_sermons = Sermon.objects.annotate(
                view_count=Count('playbacksession')
            ).order_by('-view_count')[:limit]
            
            # Top churches by followers
            top_churches = Church.objects.annotate(
                follower_count=Count('followpreference')
            ).order_by('-follower_count')[:limit]
            
            # Top audio spaces by participants
            top_spaces = AudioSpace.objects.annotate(
                participant_count=Count('audiospaceparticipant')
            ).order_by('-participant_count')[:limit]
            
            # Top givers
            top_donors = User.objects.annotate(
                total_given=Sum('donation__amount'),
                donation_count=Count('donation')
            ).filter(total_given__isnull=False).order_by('-total_given')[:limit]
            
            return {
                'top_sermons': [
                    {
                        'id': s.id,
                        'title': s.title,
                        'church': s.church.name if s.church else 'Unknown',
                        'views': s.view_count,
                    }
                    for s in top_sermons
                ],
                'top_churches': [
                    {
                        'id': c.id,
                        'name': c.name,
                        'followers': c.follower_count,
                    }
                    for c in top_churches
                ],
                'top_audio_spaces': [
                    {
                        'id': a.id,
                        'title': a.title,
                        'participants': a.participant_count,
                    }
                    for a in top_spaces
                ],
                'top_donors': [
                    {
                        'user_id': u.id,
                        'name': u.get_full_name() or u.username,
                        'total_given': float(u.total_given) if u.total_given else 0,
                        'donations': u.donation_count,
                    }
                    for u in top_donors
                ],
            }
        except Exception as e:
            logger.error(f"Error generating top content: {e}")
            return {}

    @staticmethod
    def get_retention_metrics(days: int = 30) -> Dict[str, Any]:
        """Get user retention metrics."""
        try:
            start_date = timezone.now() - timedelta(days=days)
            
            # Get users who were active in the period
            active_users = User.objects.filter(
                last_login__gte=start_date
            ).count()
            
            # Users active on day 1 and also active later
            returning_users = User.objects.filter(
                date_joined__gte=start_date,
                last_login__gte=start_date
            ).count()
            
            return {
                'period_days': days,
                'active_users': active_users,
                'returning_users': returning_users,
                'retention_rate': (returning_users / active_users * 100) if active_users > 0 else 0,
            }
        except Exception as e:
            logger.error(f"Error generating retention metrics: {e}")
            return {}

    @staticmethod
    def get_donation_analytics() -> Dict[str, Any]:
        """Get comprehensive donation analytics."""
        try:
            donations = Donation.objects.all()
            
            total_raised = donations.aggregate(Sum('amount'))['amount__sum'] or Decimal('0')
            avg_donation = donations.aggregate(Avg('amount'))['amount__avg'] or Decimal('0')
            donation_count = donations.count()
            
            # By fund
            by_fund = Donation.objects.values('giving_fund__name').annotate(
                total=Sum('amount'),
                count=Count('id')
            ).order_by('-total')
            
            # By time period
            today = timezone.now().date()
            by_period = {
                'today': donations.filter(date_given__date=today).aggregate(Sum('amount'))['amount__sum'] or Decimal('0'),
                'this_week': donations.filter(
                    date_given__gte=timezone.now() - timedelta(days=7)
                ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0'),
                'this_month': donations.filter(
                    date_given__gte=timezone.now() - timedelta(days=30)
                ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0'),
            }
            
            return {
                'total_raised': float(total_raised),
                'donation_count': donation_count,
                'average_donation': float(avg_donation),
                'by_fund': [
                    {
                        'fund_name': item['giving_fund__name'],
                        'total': float(item['total']),
                        'count': item['count'],
                    }
                    for item in by_fund
                ],
                'by_period': {k: float(v) for k, v in by_period.items()},
            }
        except Exception as e:
            logger.error(f"Error generating donation analytics: {e}")
            return {}


# ============================================================================
# HELPER FUNCTIONS
# ============================================================================

def _calculate_engagement_level(
    video_count: int,
    completed_count: int,
    total_given: Decimal,
    community_interactions: int,
    audio_sessions: int
) -> str:
    """Calculate overall engagement level (low, medium, high, very_high)."""
    score = 0
    
    # Weight different engagement factors
    if video_count > 0:
        score += min(10, video_count // 2)  # Up to 10 points for videos
    
    if completed_count > 0:
        score += min(10, completed_count // 2)  # Up to 10 points for completions
    
    if total_given > 0:
        score += min(15, int(total_given / 10))  # Up to 15 points for giving
    
    if community_interactions > 0:
        score += min(10, community_interactions // 5)  # Up to 10 points for community
    
    if audio_sessions > 0:
        score += min(10, audio_sessions * 2)  # Up to 10 points for audio
    
    if score >= 40:
        return 'very_high'
    elif score >= 25:
        return 'high'
    elif score >= 10:
        return 'medium'
    else:
        return 'low'


def _get_active_users_count(days: int = 7) -> int:
    """Get count of users active in the last N days."""
    try:
        cutoff = timezone.now() - timedelta(days=days)
        return User.objects.filter(last_login__gte=cutoff).count()
    except Exception as e:
        logger.error(f"Error getting active users count: {e}")
        return 0


def _get_last_active_time(user: User) -> Optional[str]:
    """Get the last time a user was active."""
    try:
        # Check last login
        if user.last_login:
            return user.last_login.isoformat()
        
        # Check last video view
        last_session = PlaybackSession.objects.filter(user=user).order_by('-updated_at').first()
        if last_session:
            return last_session.updated_at.isoformat() if last_session.updated_at else None
        
        # Check last community activity
        last_post = CommunityPost.objects.filter(author=user).order_by('-created_at').first()
        if last_post:
            return last_post.created_at.isoformat() if last_post.created_at else None
        
        return None
    except Exception as e:
        logger.error(f"Error getting last active time: {e}")
        return None
