# Gospread User Interaction & Analysis Monitoring System

## Overview

The monitoring system provides comprehensive tracking and analytics of user interactions across the entire Gospread platform. It tracks user behavior, engagement patterns, and platform-wide metrics without disrupting core functionality.

## Key Components

### 1. User Interaction Tracker (`UserInteractionTracker`)

Low-level tracking of individual user actions:

```python
from api.monitoring import UserInteractionTracker

# Track video views
UserInteractionTracker.track_video_view(user, sermon, duration_watched=300)

# Track audio/podcast plays
UserInteractionTracker.track_audio_play(user, audio_track_data)

# Track discovery impressions (search/browse)
UserInteractionTracker.track_discovery_impression(
    user, 
    content_type='sermon',
    content_id=123,
    source='search',
    clicked=True
)

# Track sermon saves/bookmarks
UserInteractionTracker.track_save_sermon(user, sermon)

# Track donations
UserInteractionTracker.track_donation(user, Decimal('50.00'), giving_fund)

# Track community interactions
UserInteractionTracker.track_community_interaction(
    user,
    interaction_type='post_create',
    content_id=456
)

# Track Audio Space participation
UserInteractionTracker.track_audio_space_participation(
    user,
    audio_space,
    role='speaker',
    duration_minutes=45,
    left_early=False
)

# Track livestream engagement
UserInteractionTracker.track_livestream_engagement(
    user,
    livestream,
    watched_minutes=30,
    chat_messages=5
)
```

### 2. Analytics Engine (`AnalyticsEngine`)

Generates insights and metrics from tracked interactions:

```python
from api.monitoring import AnalyticsEngine

# Get user engagement summary
summary = AnalyticsEngine.get_user_engagement_summary(user)
# Returns: engagement_level, video_metrics, audio_metrics, 
#          giving_metrics, community_metrics, discovery_metrics

# Get platform-wide analytics
analytics = AnalyticsEngine.get_platform_analytics()
# Returns: active users, content volume, engagement, growth metrics

# Get top-performing content
top_content = AnalyticsEngine.get_top_content(limit=10)
# Returns: top sermons, churches, audio spaces, donors

# Get retention metrics
retention = AnalyticsEngine.get_retention_metrics(days=30)
# Returns: retention_rate, returning_users

# Get donation analytics
donations = AnalyticsEngine.get_donation_analytics()
# Returns: total_raised, by_fund, by_period
```

## REST API Endpoints

### User-Level Monitoring (Authenticated Users)

#### Get User Engagement Summary
```
GET /api/monitoring/user/engagement/
Authorization: Bearer <token>

Response:
{
    "user_id": 123,
    "username": "john_doe",
    "engagement_level": "high",
    "video_metrics": {
        "total_videos_started": 25,
        "completed_videos": 20,
        "completion_rate": 80.0,
        "total_watch_time_seconds": 45000,
        "avg_watch_time_seconds": 1800
    },
    "audio_metrics": {
        "audio_space_sessions": 5,
        "total_time_minutes": 240,
        "avg_session_duration": 48.0
    },
    "giving_metrics": {
        "total_donated": 250.0,
        "donation_count": 5,
        "avg_donation": 50.0
    },
    "community_metrics": {
        "posts_created": 3,
        "comments_created": 8,
        "total_interactions": 11
    },
    "discovery_metrics": {
        "total_impressions": 100,
        "clicks": 25,
        "click_through_rate": 25.0
    },
    "saves": 12,
    "last_active": "2026-12-30T14:30:00Z"
}
```

#### Get User Viewing History
```
GET /api/monitoring/user/viewing-history/
Authorization: Bearer <token>

Response:
{
    "count": 25,
    "viewing_history": [
        {
            "sermon_id": 123,
            "sermon_title": "Faith in Action",
            "church": "First Baptist Church",
            "watched_duration": 1800,
            "total_duration": 3600,
            "is_completed": false,
            "completion_percentage": 50.0,
            "last_watched": "2026-12-30T14:00:00Z"
        },
        ...
    ]
}
```

#### Get User Giving History
```
GET /api/monitoring/user/giving-history/
Authorization: Bearer <token>

Response:
{
    "count": 5,
    "total_given": 250.0,
    "average_donation": 50.0,
    "giving_history": [
        {
            "donation_id": 456,
            "amount": 50.0,
            "fund_name": "Building Fund",
            "fund_id": 1,
            "date": "2026-12-29T10:00:00Z"
        },
        ...
    ]
}
```

#### Get User Community Activity
```
GET /api/monitoring/user/community-activity/
Authorization: Bearer <token>

Response:
{
    "community_posts": 3,
    "recent_activity": [
        {
            "type": "post",
            "post_id": 789,
            "title": "Great sermon today!",
            "created_at": "2026-12-30T12:00:00Z"
        },
        ...
    ]
}
```

#### Get User Audio Space History
```
GET /api/monitoring/user/audio-spaces/
Authorization: Bearer <token>

Response:
{
    "count": 5,
    "audio_space_history": [
        {
            "space_id": 101,
            "title": "Sunday Prayer Circle",
            "role": "speaker",
            "duration_minutes": 45,
            "joined_at": "2026-12-29T19:00:00Z",
            "left_early": false
        },
        ...
    ]
}
```

### Platform Analytics (Admin Only)

#### Get Platform Analytics
```
GET /api/monitoring/platform/analytics/
Authorization: Bearer <admin_token>

Response:
{
    "timestamp": "2026-12-30T14:30:00Z",
    "users": {
        "total": 5000,
        "active_7_days": 1200,
        "active_30_days": 2500
    },
    "content": {
        "total_sermons": 500,
        "total_churches": 50,
        "active_livestreams": 3,
        "active_audio_spaces": 2
    },
    "engagement": {
        "total_video_views": 45000,
        "total_donations": 15000.0,
        "total_community_posts": 2000,
        "audio_space_participants": 1500
    },
    "growth": {
        "new_users_7d": 150,
        "new_users_30d": 350
    }
}
```

#### Get Top Content
```
GET /api/monitoring/analytics/top-content/?limit=10
Authorization: Bearer <admin_token>

Response:
{
    "top_sermons": [
        {
            "id": 123,
            "title": "Faith in Action",
            "church": "First Baptist Church",
            "views": 500
        },
        ...
    ],
    "top_churches": [
        {
            "id": 1,
            "name": "First Baptist Church",
            "followers": 1000
        },
        ...
    ],
    "top_audio_spaces": [
        {
            "id": 101,
            "title": "Prayer Circle",
            "participants": 150
        },
        ...
    ],
    "top_donors": [
        {
            "user_id": 456,
            "name": "John Doe",
            "total_given": 5000.0,
            "donations": 20
        },
        ...
    ]
}
```

#### Get Retention Metrics
```
GET /api/monitoring/analytics/retention/?days=30
Authorization: Bearer <admin_token>

Response:
{
    "period_days": 30,
    "active_users": 2500,
    "returning_users": 1800,
    "retention_rate": 72.0
}
```

#### Get Donation Analytics
```
GET /api/monitoring/analytics/donations/
Authorization: Bearer <admin_token>

Response:
{
    "total_raised": 50000.0,
    "donation_count": 1000,
    "average_donation": 50.0,
    "by_fund": [
        {
            "fund_name": "General Fund",
            "total": 30000.0,
            "count": 600
        },
        {
            "fund_name": "Building Fund",
            "total": 20000.0,
            "count": 400
        }
    ],
    "by_period": {
        "today": 500.0,
        "this_week": 3500.0,
        "this_month": 15000.0
    }
}
```

#### Get Content Performance
```
GET /api/monitoring/analytics/content-performance/?type=sermon&days=30
Authorization: Bearer <admin_token>

Supported types: sermon, church, audio_space, livestream

Response:
{
    "content_type": "sermon",
    "period_days": 30,
    "count": 20,
    "data": [
        {
            "id": 123,
            "title": "Faith in Action",
            "church": "First Baptist Church",
            "views": 500,
            "completion_rate": 75.0,
            "saves": 100,
            "created_at": "2026-12-01T00:00:00Z"
        },
        ...
    ]
}
```

#### Get Live Activity
```
GET /api/monitoring/live-activity/
Authorization: Bearer <admin_token>

Response:
{
    "timestamp": "2026-12-30T14:30:00Z",
    "active_content": {
        "livestreams": 3,
        "audio_spaces": 2
    },
    "last_hour": {
        "video_views": 125,
        "donations": 8,
        "community_posts": 15
    },
    "last_24_hours": {
        "total_views": 3500
    }
}
```

### Event Tracking (Authenticated Users)

#### Track User Interactions
```
POST /api/monitoring/track/
Authorization: Bearer <token>
Content-Type: application/json

Body:
{
    "event_type": "video_view",
    "data": {
        "sermon_id": 123,
        "duration_watched": 1800
    }
}

Supported event types:
- video_view: { sermon_id, duration_watched }
- audio_play: { track: { id, title, ... } }
- save_sermon: { sermon_id }
- discovery_view: { content_type, content_id, source }
- discovery_click: { content_type, content_id, source }

Response:
{
    "status": "tracked"
}
```

## Integration Examples

### In Views - Track Video View
```python
from rest_framework import status
from rest_framework.response import Response
from api.monitoring import UserInteractionTracker

class SermonDetailView(generics.RetrieveAPIView):
    def get(self, request, sermon_id):
        sermon = Sermon.objects.get(id=sermon_id)
        
        # Track the view
        if request.user.is_authenticated:
            UserInteractionTracker.track_video_view(request.user, sermon)
        
        serializer = self.get_serializer(sermon)
        return Response(serializer.data)
```

### In Audio Space - Track Participation
```python
from api.monitoring import UserInteractionTracker

class AudioSpaceTokenView(generics.GenericAPIView):
    def post(self, request):
        # ... existing token generation code ...
        
        # Track participation
        if space:
            UserInteractionTracker.track_audio_space_participation(
                request.user,
                space,
                role="host" if is_host else "listener",
                duration_minutes=0  # Will update when they leave
            )
        
        return Response({...})
```

### In Donation Flow - Track Giving
```python
from api.monitoring import UserInteractionTracker

class DonationCreateView(generics.CreateAPIView):
    def perform_create(self, serializer):
        donation = serializer.save()
        
        # Track the donation
        UserInteractionTracker.track_donation(
            self.request.user,
            donation.amount,
            donation.giving_fund
        )
```

## Frontend Integration

### Track User Interactions from JavaScript
```javascript
// Track video view
await djangoApi.post('monitoring/track/', {
    event_type: 'video_view',
    data: {
        sermon_id: 123,
        duration_watched: 1800
    }
});

// Track discovery impression
await djangoApi.post('monitoring/track/', {
    event_type: 'discovery_view',
    data: {
        content_type: 'sermon',
        content_id: 123,
        source: 'search'
    }
});

// Track discovery click
await djangoApi.post('monitoring/track/', {
    event_type: 'discovery_click',
    data: {
        content_type: 'sermon',
        content_id: 123,
        source: 'search'
    }
});

// Get user engagement
const engagement = await djangoApi.get('monitoring/user/engagement/');
console.log(`Your engagement level: ${engagement.engagement_level}`);
console.log(`Total watched: ${engagement.video_metrics.total_watch_time_seconds}s`);

// Get user viewing history
const history = await djangoApi.get('monitoring/user/viewing-history/');
history.viewing_history.forEach(session => {
    console.log(`${session.sermon_title}: ${session.completion_percentage}% complete`);
});
```

## Metrics Tracked

### User-Level Metrics
- **Video Engagement**: Views, completions, watch time, average duration
- **Audio Engagement**: Audio Space sessions, participant duration
- **Giving**: Total donated, donation count, average donation
- **Community**: Posts, comments, total interactions
- **Discovery**: Impressions, clicks, click-through rate
- **Saves**: Bookmarked sermons
- **Last Active**: Timestamp of last activity

### Platform-Level Metrics
- **Users**: Total, active (7d, 30d), new (7d, 30d)
- **Content**: Total sermons, churches, active livestreams, audio spaces
- **Engagement**: Video views, donations, community posts, audio participants
- **Growth**: New user metrics, retention rates
- **Performance**: Top content by views/engagement/participants/giving

## Performance Considerations

1. **Caching**: Analytics queries are cached for 5 minutes to reduce database load
2. **Non-blocking**: All tracking operations are wrapped in try-except to prevent disrupting core functionality
3. **Logging**: Detailed logging for debugging and monitoring
4. **Database Indexes**: Recommended indexes on `PlaybackSession`, `Donation`, `DiscoveryImpression`
5. **Batch Processing**: Consider batch analytics jobs for large-scale reporting

## Security & Privacy

1. **User Data Privacy**: Only authenticated users can access their own engagement data
2. **Admin-Only Platform Analytics**: Platform-level analytics restricted to admin users
3. **No PII Exposure**: Tracking uses user IDs, not personal information
4. **Rate Limiting**: Consider implementing rate limiting on tracking endpoints
5. **Data Retention**: Implement data retention policies for old tracking data

## Recommended Database Indexes

```python
# In models.py migrations
class Migration(migrations.Migration):
    operations = [
        migrations.RunSQL(
            "CREATE INDEX idx_playback_session_user_updated ON api_playbacksession(user_id, updated_at)",
        ),
        migrations.RunSQL(
            "CREATE INDEX idx_donation_donor_date ON api_donation(donor_id, date_given)",
        ),
        migrations.RunSQL(
            "CREATE INDEX idx_discovery_user_content ON api_discoveryimpression(user_id, content_type, timestamp)",
        ),
        migrations.RunSQL(
            "CREATE INDEX idx_audiospace_participant_joined ON api_audiospaceparticipant(audio_space_id, joined_at)",
        ),
    ]
```

## Future Enhancements

1. **Real-time Dashboard**: WebSocket-based live metrics dashboard
2. **ML-Based Recommendations**: Use engagement data for personalization
3. **Cohort Analysis**: Segment users by behavior patterns
4. **Predictive Analytics**: Churn prediction, lifetime value estimation
5. **A/B Testing Framework**: Track experiment variations and outcomes
6. **Custom Events**: Allow apps to define custom events
7. **Data Export**: CSV/JSON export of analytics data
8. **Report Scheduling**: Automated reports sent to admins/churches
9. **Alert System**: Notifications for anomalies or thresholds
10. **Attribution Tracking**: Multi-touch attribution for conversions

## Troubleshooting

### High Cache Miss Rate
- Check Redis/Memcached configuration
- Increase cache TTL if safe for your use case
- Monitor cache hit rate and optimize query patterns

### Database Performance Issues
- Verify recommended indexes are created
- Monitor query performance with Django Debug Toolbar
- Consider archiving old tracking data

### Memory Usage
- Monitor PlaybackEvent and DiscoveryImpression table sizes
- Implement data retention policies
- Consider read-only replicas for analytics queries
