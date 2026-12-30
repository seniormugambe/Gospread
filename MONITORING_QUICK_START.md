# Monitoring System - Quick Start Guide

## Installation & Setup

### Step 1: Review the Monitoring System Files

Three main files have been created:

1. **`backend/api/monitoring.py`** - Core tracking and analytics engine
   - `UserInteractionTracker` - Tracks individual user actions
   - `AnalyticsEngine` - Generates aggregated metrics and insights

2. **`backend/api/monitoring_views.py`** - REST API endpoints
   - User-level endpoints (authenticated users)
   - Admin-level endpoints (platform analytics)
   - Event tracking endpoints

3. **URL Configuration** - Already integrated into `backend/api/urls.py`
   - Endpoints are live at `/api/monitoring/*`

### Step 2: Database Migrations

No new models are required! The system uses existing models:
- `PlaybackSession` - Tracks video views
- `PlaybackEvent` - Logs playback events
- `DiscoveryImpression` - Tracks search/browse impressions
- `SavedSermon` - Bookmarks
- `AudioSpaceParticipant` - Audio Space participation
- `Donation` - Giving activity
- `CommunityPost/CommunityComment` - Community activity

**Recommended**: Create database indexes for performance:

```bash
python manage.py shell
```

```python
from django.db import connection

cursor = connection.cursor()

# Create indexes for faster queries
indexes = [
    "CREATE INDEX IF NOT EXISTS idx_playback_session_user_updated ON api_playbacksession(user_id, updated_at)",
    "CREATE INDEX IF NOT EXISTS idx_donation_donor_date ON api_donation(donor_id, date_given)",
    "CREATE INDEX IF NOT EXISTS idx_discovery_user_content ON api_discoveryimpression(user_id, content_type, timestamp)",
    "CREATE INDEX IF NOT EXISTS idx_audiospace_participant_joined ON api_audiospaceparticipant(audio_space_id, joined_at)",
    "CREATE INDEX IF NOT EXISTS idx_community_post_author_date ON api_communitypost(author_id, created_at)",
]

for index in indexes:
    cursor.execute(index)

connection.commit()
```

### Step 3: Enable Cache (Recommended)

Monitoring uses Django cache for performance. Update `backend/settings.py`:

```python
# If using Redis (recommended for production)
CACHES = {
    'default': {
        'BACKEND': 'django_redis.cache.RedisCache',
        'LOCATION': 'redis://127.0.0.1:6379/1',
        'OPTIONS': {
            'CLIENT_CLASS': 'django_redis.client.DefaultClient',
        }
    }
}

# If using local memory cache (development only)
CACHES = {
    'default': {
        'BACKEND': 'django.core.cache.backends.locmem.LocMemCache',
        'LOCATION': 'unique-snowflake',
    }
}
```

### Step 4: Configure Logging (Optional but Recommended)

Add to `backend/settings.py` to monitor tracking activities:

```python
LOGGING = {
    'version': 1,
    'disable_existing_loggers': False,
    'handlers': {
        'monitoring': {
            'level': 'INFO',
            'class': 'logging.handlers.RotatingFileHandler',
            'filename': 'logs/monitoring.log',
            'maxBytes': 1024 * 1024 * 10,  # 10MB
            'backupCount': 5,
            'formatter': 'verbose',
        },
    },
    'loggers': {
        'api.monitoring': {
            'handlers': ['monitoring'],
            'level': 'INFO',
            'propagate': False,
        },
    },
    'formatters': {
        'verbose': {
            'format': '{levelname} {asctime} {module} {process:d} {thread:d} {message}',
            'style': '{',
        },
    },
}
```

## Usage Examples

### For Backend Developers

#### Track User Actions in Views

```python
# In your view, after a user performs an action:
from api.monitoring import UserInteractionTracker

class SermonDetailView(generics.RetrieveAPIView):
    def get(self, request, sermon_id):
        sermon = Sermon.objects.get(id=sermon_id)
        
        # Track the view
        UserInteractionTracker.track_video_view(request.user, sermon)
        
        # Return response as normal
        serializer = self.get_serializer(sermon)
        return Response(serializer.data)

class DonationCreateView(generics.CreateAPIView):
    def perform_create(self, serializer):
        donation = serializer.save()
        
        # Track the donation
        UserInteractionTracker.track_donation(
            self.request.user,
            donation.amount,
            donation.giving_fund
        )

class AudioSpaceTokenView(generics.GenericAPIView):
    def post(self, request):
        # ... existing code ...
        
        # Track Audio Space participation
        if space:
            UserInteractionTracker.track_audio_space_participation(
                request.user,
                space,
                role="host" if is_host else "listener"
            )
        
        return Response({...})
```

#### Get Analytics in Admin Views

```python
from api.monitoring import AnalyticsEngine

class AdminDashboard(View):
    def get(self, request):
        if not request.user.is_staff:
            return HttpForbidden()
        
        # Get platform metrics
        analytics = AnalyticsEngine.get_platform_analytics()
        top_content = AnalyticsEngine.get_top_content(limit=10)
        donations = AnalyticsEngine.get_donation_analytics()
        
        context = {
            'analytics': analytics,
            'top_content': top_content,
            'donations': donations,
        }
        
        return render(request, 'admin/dashboard.html', context)
```

### For Frontend Developers

#### Track User Interactions from JavaScript

```javascript
import { djangoApi } from '@/utils/djangoApi';

// Track video view
async function trackVideoView(sermonId, durationWatched) {
    await djangoApi.post('monitoring/track/', {
        event_type: 'video_view',
        data: {
            sermon_id: sermonId,
            duration_watched: durationWatched
        }
    });
}

// Track discovery impression
async function trackDiscoveryImpression(contentType, contentId, source, clicked) {
    await djangoApi.post('monitoring/track/', {
        event_type: clicked ? 'discovery_click' : 'discovery_view',
        data: {
            content_type: contentType,
            content_id: contentId,
            source: source
        }
    });
}

// Track save
async function trackSaveSermon(sermonId) {
    await djangoApi.post('monitoring/track/', {
        event_type: 'save_sermon',
        data: {
            sermon_id: sermonId
        }
    });
}
```

#### Fetch User Engagement Data

```javascript
import { djangoApi } from '@/utils/djangoApi';

async function displayUserEngagement() {
    // Get engagement summary
    const engagement = await djangoApi.get('monitoring/user/engagement/');
    
    console.log(`Engagement Level: ${engagement.engagement_level}`);
    console.log(`Videos Completed: ${engagement.video_metrics.completed_videos}`);
    console.log(`Total Donated: $${engagement.giving_metrics.total_donated}`);
    
    // Get viewing history
    const history = await djangoApi.get('monitoring/user/viewing-history/');
    
    history.viewing_history.forEach(session => {
        console.log(`${session.sermon_title}: ${session.completion_percentage}% watched`);
    });
    
    // Get giving history
    const giving = await djangoApi.get('monitoring/user/giving-history/');
    
    giving.giving_history.forEach(donation => {
        console.log(`$${donation.amount} to ${donation.fund_name}`);
    });
}
```

#### Display Admin Dashboard

```javascript
import { djangoApi } from '@/utils/djangoApi';

async function displayAdminDashboard() {
    // Get platform analytics
    const analytics = await djangoApi.get('monitoring/platform/analytics/');
    
    console.log(`Total Users: ${analytics.users.total}`);
    console.log(`Active (7d): ${analytics.users.active_7_days}`);
    console.log(`Active (30d): ${analytics.users.active_30_days}`);
    
    // Get top content
    const topContent = await djangoApi.get('monitoring/analytics/top-content/');
    
    console.log('Top Sermons:');
    topContent.top_sermons.forEach((sermon, idx) => {
        console.log(`  ${idx + 1}. ${sermon.title} (${sermon.views} views)`);
    });
    
    // Get real-time activity
    const activity = await djangoApi.get('monitoring/live-activity/');
    
    console.log(`Active Livestreams: ${activity.active_content.livestreams}`);
    console.log(`Active Audio Spaces: ${activity.active_content.audio_spaces}`);
    console.log(`Views in Last Hour: ${activity.last_hour.video_views}`);
    
    // Set up refresh interval
    setInterval(async () => {
        const freshActivity = await djangoApi.get('monitoring/live-activity/');
        updateDashboardActivity(freshActivity);
    }, 30000); // Refresh every 30 seconds
}
```

## API Endpoints Reference

### User Endpoints (Authenticated)

```
GET /api/monitoring/user/engagement/
  - Get user's overall engagement metrics

GET /api/monitoring/user/viewing-history/
  - Get user's video viewing history (last 50)

GET /api/monitoring/user/giving-history/
  - Get user's donation history (last 50)

GET /api/monitoring/user/community-activity/
  - Get user's community interactions (last 20)

GET /api/monitoring/user/audio-spaces/
  - Get user's Audio Space participation (last 20)

POST /api/monitoring/track/
  - Track user interaction event
```

### Admin Endpoints (Admin Only)

```
GET /api/monitoring/platform/analytics/
  - Get overall platform metrics

GET /api/monitoring/analytics/top-content/?limit=10
  - Get top-performing content

GET /api/monitoring/analytics/retention/?days=30
  - Get user retention metrics

GET /api/monitoring/analytics/donations/
  - Get donation analytics

GET /api/monitoring/analytics/content-performance/?type=sermon&days=30
  - Get content performance metrics
  - Types: sermon, church, audio_space, livestream

GET /api/monitoring/live-activity/
  - Get real-time platform activity
```

## Testing the System

### Manual Testing with curl

```bash
# Get user engagement (requires auth token)
curl -H "Authorization: Bearer YOUR_TOKEN" \
  http://localhost:8000/api/monitoring/user/engagement/

# Track a video view
curl -X POST \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"event_type":"video_view","data":{"sermon_id":123,"duration_watched":1800}}' \
  http://localhost:8000/api/monitoring/track/

# Get platform analytics (admin only)
curl -H "Authorization: Bearer ADMIN_TOKEN" \
  http://localhost:8000/api/monitoring/platform/analytics/
```

### Python Testing

```python
from rest_framework.test import APIClient
from django.contrib.auth.models import User

client = APIClient()

# Create test user
user = User.objects.create_user(username='test', password='test')
token = Token.objects.create(user=user)

# Authenticate
client.credentials(HTTP_AUTHORIZATION=f'Token {token.key}')

# Test tracking
response = client.post('/api/monitoring/track/', {
    'event_type': 'video_view',
    'data': {'sermon_id': 1, 'duration_watched': 1800}
})
assert response.status_code == 200

# Test engagement retrieval
response = client.get('/api/monitoring/user/engagement/')
assert response.status_code == 200
assert 'engagement_level' in response.json()
```

## Performance Tuning

### Query Optimization

The monitoring system uses database query caching via Django's ORM:

1. **Select Related** - Already used for foreign keys
2. **Prefetch Related** - Consider for many-to-many queries
3. **Aggregation** - Uses efficient COUNT/SUM/AVG queries
4. **Caching** - 5-minute TTL on expensive analytics queries

### Database Indexing

If you haven't already, create these indexes:

```sql
-- PostgreSQL
CREATE INDEX idx_playback_session_user_updated ON api_playbacksession(user_id, updated_at);
CREATE INDEX idx_donation_donor_date ON api_donation(donor_id, date_given);
CREATE INDEX idx_discovery_user_content ON api_discoveryimpression(user_id, content_type, timestamp);
CREATE INDEX idx_audiospace_participant_joined ON api_audiospaceparticipant(audio_space_id, joined_at);
CREATE INDEX idx_community_post_author_date ON api_communitypost(author_id, created_at);
```

### Scaling for Large User Base

For 10,000+ users:

1. **Use Redis** for caching (not local memory)
2. **Archive old data** - Move PlaybackEvent data older than 90 days to separate table
3. **Read replicas** - Use separate DB for analytics queries
4. **Batch processing** - Run expensive aggregations during off-peak hours
5. **Pagination** - Limit history queries to 50 items max

## Troubleshooting

### No tracking data appears

**Check:**
1. User is authenticated (`request.user.is_authenticated`)
2. Tracking endpoint is being called
3. Django logs show no errors
4. Database cache is configured

**Solution:**
```python
# Enable debug logging
import logging
logging.getLogger('api.monitoring').setLevel(logging.DEBUG)
```

### High database query time

**Check:**
1. Database indexes are created
2. Redis cache is working
3. No N+1 queries in analytics

**Solution:**
```python
# Profile queries
from django.test.utils import CaptureQueriesContext
from django.db import connection

with CaptureQueriesContext(connection) as context:
    engagement = AnalyticsEngine.get_user_engagement_summary(user)
    print(f"Queries executed: {len(context)}")
    for query in context:
        print(query['sql'])
```

### Cache not working

**Check:**
```python
from django.core.cache import cache

# Test cache
cache.set('test_key', 'test_value', 300)
assert cache.get('test_key') == 'test_value'

# Check cache backend
from django.conf import settings
print(settings.CACHES['default'])
```

## Next Steps

1. **Review Full Documentation** - See `MONITORING_SYSTEM_GUIDE.md`
2. **Build Dashboard** - See `MONITORING_DASHBOARD_GUIDE.md`
3. **Test Integration** - Try the curl examples above
4. **Monitor Performance** - Set up logging and performance tracking
5. **Scale as Needed** - Implement caching, indexing, and archival

## Support

For issues or questions:
1. Check the logs at `logs/monitoring.log`
2. Review error responses from API endpoints
3. Test with simple cases first (single user, one endpoint)
4. Use Django debug toolbar to inspect queries
5. Check GitHub issues for similar problems

## Related Documentation

- `MONITORING_SYSTEM_GUIDE.md` - Detailed API documentation
- `MONITORING_DASHBOARD_GUIDE.md` - Frontend dashboard examples
- `AGENTS.md` - Workspace guidance on media providers
- `backend/api/monitoring.py` - Source code
- `backend/api/monitoring_views.py` - API views
