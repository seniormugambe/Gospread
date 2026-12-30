"""
API Views for User Interaction Monitoring and Analytics

Exposes monitoring data and analytics through REST endpoints with
appropriate permissions and caching.
"""

import logging
from datetime import datetime, timedelta

from django.utils import timezone
from django.core.cache import cache
from rest_framework import status, generics
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, IsAdminUser, AllowAny
from rest_framework.decorators import api_view, permission_classes
from rest_framework.views import APIView

from .models import (
    User, Sermon, Church, AudioSpace, AudioSpaceParticipant,
    PlaybackSession, Donation, CommunityPost, LiveStream
)
from .monitoring import UserInteractionTracker, AnalyticsEngine
from .serializers import UserSerializer

logger = logging.getLogger(__name__)


# ============================================================================
# USER ENGAGEMENT VIEWS
# ============================================================================

class UserEngagementSummaryView(generics.RetrieveAPIView):
    """
    Get comprehensive engagement metrics for the current user.
    
    GET /api/monitoring/user/engagement/
    
    Returns:
    {
        "user_id": 123,
        "engagement_level": "high",
        "video_metrics": {...},
        "audio_metrics": {...},
        "giving_metrics": {...},
        "community_metrics": {...},
        "discovery_metrics": {...}
    }
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        summary = AnalyticsEngine.get_user_engagement_summary(request.user)
        return Response(summary)


class UserViewingHistoryView(generics.ListAPIView):
    """
    Get user's video viewing history with timestamps and progress.
    
    GET /api/monitoring/user/viewing-history/
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        sessions = PlaybackSession.objects.filter(
            user=request.user
        ).select_related('sermon').order_by('-updated_at')[:50]
        
        history = [
            {
                'sermon_id': s.sermon.id,
                'sermon_title': s.sermon.title,
                'church': s.sermon.church.name if s.sermon.church else 'Unknown',
                'watched_duration': s.last_position,
                'total_duration': s.sermon.duration,
                'is_completed': s.is_completed,
                'completion_percentage': (s.last_position / s.sermon.duration * 100) if s.sermon.duration else 0,
                'last_watched': s.updated_at.isoformat() if s.updated_at else None,
            }
            for s in sessions
        ]
        
        return Response({
            'count': len(history),
            'viewing_history': history,
        })


class UserGivingHistoryView(generics.ListAPIView):
    """
    Get user's donation history with details.
    
    GET /api/monitoring/user/giving-history/
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        donations = Donation.objects.filter(
            donor=request.user
        ).select_related('giving_fund').order_by('-date_given')[:50]
        
        history = [
            {
                'donation_id': d.id,
                'amount': float(d.amount),
                'fund_name': d.giving_fund.name,
                'fund_id': d.giving_fund.id,
                'date': d.date_given.isoformat() if d.date_given else None,
            }
            for d in donations
        ]
        
        total_given = sum(float(d.amount) for d in donations)
        
        return Response({
            'count': len(history),
            'total_given': total_given,
            'average_donation': total_given / len(history) if history else 0,
            'giving_history': history,
        })


class UserCommunityActivityView(generics.ListAPIView):
    """
    Get user's community engagement (posts, comments).
    
    GET /api/monitoring/user/community-activity/
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        posts = CommunityPost.objects.filter(
            author=request.user
        ).order_by('-created_at')[:20]
        
        activity = [
            {
                'type': 'post',
                'post_id': p.id,
                'title': p.title,
                'created_at': p.created_at.isoformat() if p.created_at else None,
            }
            for p in posts
        ]
        
        return Response({
            'community_posts': len(posts),
            'recent_activity': activity,
        })


class UserAudioSpaceHistoryView(generics.ListAPIView):
    """
    Get user's Audio Space participation history.
    
    GET /api/monitoring/user/audio-spaces/
    """
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        participations = AudioSpaceParticipant.objects.filter(
            identity=f"user-{request.user.id}"
        ).select_related('audio_space').order_by('-joined_at')[:20]
        
        spaces = [
            {
                'space_id': p.audio_space.id,
                'title': p.audio_space.title,
                'role': p.role,
                'duration_minutes': p.duration_minutes,
                'joined_at': p.joined_at.isoformat() if p.joined_at else None,
                'left_early': p.left_early,
            }
            for p in participations
        ]
        
        return Response({
            'count': len(spaces),
            'audio_space_history': spaces,
        })


# ============================================================================
# PLATFORM-WIDE ANALYTICS VIEWS
# ============================================================================

class PlatformAnalyticsView(generics.RetrieveAPIView):
    """
    Get overall platform analytics (admin only).
    
    GET /api/monitoring/platform/analytics/
    
    Returns metrics on:
    - Active users (7d, 30d)
    - Content volume
    - Engagement metrics
    - Growth metrics
    """
    permission_classes = [IsAdminUser]
    
    def get(self, request):
        analytics = AnalyticsEngine.get_platform_analytics()
        return Response(analytics)


class TopContentView(generics.ListAPIView):
    """
    Get top-performing content across the platform.
    
    GET /api/monitoring/analytics/top-content/
    
    Returns:
    - Top sermons by views
    - Top churches by followers
    - Top Audio Spaces by participants
    - Top donors by giving
    """
    permission_classes = [IsAdminUser]
    
    def get(self, request):
        limit = int(request.query_params.get('limit', 10))
        content = AnalyticsEngine.get_top_content(limit=limit)
        return Response(content)


class RetentionMetricsView(generics.RetrieveAPIView):
    """
    Get user retention metrics.
    
    GET /api/monitoring/analytics/retention/?days=30
    """
    permission_classes = [IsAdminUser]
    
    def get(self, request):
        days = int(request.query_params.get('days', 30))
        metrics = AnalyticsEngine.get_retention_metrics(days=days)
        return Response(metrics)


class DonationAnalyticsView(generics.RetrieveAPIView):
    """
    Get comprehensive donation analytics.
    
    GET /api/monitoring/analytics/donations/
    
    Returns:
    - Total raised
    - Average donation
    - Donations by fund
    - Donations by time period
    """
    permission_classes = [IsAdminUser]
    
    def get(self, request):
        analytics = AnalyticsEngine.get_donation_analytics()
        return Response(analytics)


class ContentPerformanceView(generics.ListAPIView):
    """
    Get detailed performance metrics for specific content.
    
    GET /api/monitoring/analytics/content-performance/
    
    Query params:
    - type: 'sermon', 'church', 'audio_space', 'livestream'
    - days: number of days to analyze (default: 30)
    """
    permission_classes = [IsAdminUser]
    
    def get(self, request):
        content_type = request.query_params.get('type', 'sermon')
        days = int(request.query_params.get('days', 30))
        cutoff = timezone.now() - timedelta(days=days)
        
        try:
            if content_type == 'sermon':
                from django.db.models import Count, Avg
                sermons = Sermon.objects.filter(
                    created_at__gte=cutoff
                ).annotate(
                    view_count=Count('playbacksession'),
                    avg_completion=Avg('playbacksession__is_completed'),
                    save_count=Count('savedsermon')
                ).order_by('-view_count')[:20]
                
                data = [
                    {
                        'id': s.id,
                        'title': s.title,
                        'church': s.church.name if s.church else 'Unknown',
                        'views': s.view_count,
                        'completion_rate': float(s.avg_completion or 0) * 100,
                        'saves': s.save_count,
                        'created_at': s.created_at.isoformat() if s.created_at else None,
                    }
                    for s in sermons
                ]
            
            elif content_type == 'church':
                from django.db.models import Count
                churches = Church.objects.annotate(
                    follower_count=Count('followpreference'),
                    sermon_count=Count('sermon'),
                    total_views=Count('sermon__playbacksession')
                ).order_by('-follower_count')[:20]
                
                data = [
                    {
                        'id': c.id,
                        'name': c.name,
                        'followers': c.follower_count,
                        'sermons': c.sermon_count,
                        'total_views': c.total_views,
                    }
                    for c in churches
                ]
            
            elif content_type == 'audio_space':
                from django.db.models import Count, Avg
                spaces = AudioSpace.objects.filter(
                    created_at__gte=cutoff
                ).annotate(
                    participant_count=Count('audiospaceparticipant'),
                    avg_duration=Avg('audiospaceparticipant__duration_minutes')
                ).order_by('-participant_count')[:20]
                
                data = [
                    {
                        'id': a.id,
                        'title': a.title,
                        'topic': a.topic,
                        'participants': a.participant_count,
                        'avg_duration_minutes': float(a.avg_duration or 0),
                        'is_live': a.is_live,
                    }
                    for a in spaces
                ]
            
            else:
                return Response(
                    {'error': 'Invalid content type'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            return Response({
                'content_type': content_type,
                'period_days': days,
                'count': len(data),
                'data': data,
            })
        
        except Exception as e:
            logger.error(f"Error getting content performance: {e}")
            return Response(
                {'error': 'Failed to retrieve metrics'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


# ============================================================================
# REAL-TIME MONITORING VIEWS
# ============================================================================

class LiveActivityView(generics.RetrieveAPIView):
    """
    Get real-time platform activity snapshot.
    
    GET /api/monitoring/live-activity/
    """
    permission_classes = [IsAdminUser]
    
    def get(self, request):
        try:
            current_time = timezone.now()
            last_hour = current_time - timedelta(hours=1)
            last_day = current_time - timedelta(days=1)
            
            # Active streams
            active_livestreams = LiveStream.objects.filter(
                status=LiveStream.Status.LIVE
            ).count()
            
            # Active audio spaces
            active_spaces = AudioSpace.objects.filter(
                is_live=True
            ).count()
            
            # Recent activity
            recent_views = PlaybackSession.objects.filter(
                updated_at__gte=last_hour
            ).count()
            
            recent_donations = Donation.objects.filter(
                date_given__gte=last_hour
            ).count()
            
            recent_posts = CommunityPost.objects.filter(
                created_at__gte=last_hour
            ).count()
            
            # Peak hours analysis
            hourly_views = PlaybackSession.objects.filter(
                updated_at__gte=last_day
            ).count()
            
            activity = {
                'timestamp': current_time.isoformat(),
                'active_content': {
                    'livestreams': active_livestreams,
                    'audio_spaces': active_spaces,
                },
                'last_hour': {
                    'video_views': recent_views,
                    'donations': recent_donations,
                    'community_posts': recent_posts,
                },
                'last_24_hours': {
                    'total_views': hourly_views,
                },
            }
            
            return Response(activity)
        
        except Exception as e:
            logger.error(f"Error getting live activity: {e}")
            return Response(
                {'error': 'Failed to retrieve live activity'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class UserActivityTrackingView(APIView):
    """
    Track user interactions (called from frontend).
    
    POST /api/monitoring/track/
    
    Body:
    {
        "event_type": "video_view|audio_play|save_sermon|donation|community_post",
        "data": {...}
    }
    """
    permission_classes = [IsAuthenticated]
    
    def post(self, request):
        event_type = request.data.get('event_type')
        data = request.data.get('data', {})
        
        try:
            if event_type == 'video_view':
                sermon_id = data.get('sermon_id')
                duration = data.get('duration_watched', 0)
                sermon = Sermon.objects.get(id=sermon_id)
                UserInteractionTracker.track_video_view(request.user, sermon, duration)
            
            elif event_type == 'audio_play':
                track_data = data.get('track')
                UserInteractionTracker.track_audio_play(request.user, track_data)
            
            elif event_type == 'save_sermon':
                sermon_id = data.get('sermon_id')
                sermon = Sermon.objects.get(id=sermon_id)
                UserInteractionTracker.track_save_sermon(request.user, sermon)
            
            elif event_type == 'discovery_view':
                UserInteractionTracker.track_discovery_impression(
                    request.user,
                    data.get('content_type'),
                    data.get('content_id'),
                    data.get('source', 'search'),
                    False
                )
            
            elif event_type == 'discovery_click':
                UserInteractionTracker.track_discovery_impression(
                    request.user,
                    data.get('content_type'),
                    data.get('content_id'),
                    data.get('source', 'search'),
                    True
                )
            
            else:
                return Response(
                    {'error': 'Unknown event type'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            return Response({'status': 'tracked'})
        
        except Sermon.DoesNotExist:
            return Response(
                {'error': 'Sermon not found'},
                status=status.HTTP_404_NOT_FOUND
            )
        except Exception as e:
            logger.error(f"Error tracking event: {e}")
            return Response(
                {'error': 'Failed to track event'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
