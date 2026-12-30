# Gospread Monitoring Dashboard Guide

## Overview

This guide helps you build a monitoring dashboard to visualize user interactions, engagement metrics, and platform-wide analytics across Gospread.

## Dashboard Architecture

The monitoring system supports multiple dashboard types:

1. **User Dashboard** - Personal engagement metrics for authenticated users
2. **Admin Analytics Dashboard** - Platform-wide metrics for administrators
3. **Creator Dashboard** - Content performance and audience metrics
4. **Real-time Monitor** - Live activity feed and streaming data

## User Dashboard

### Components

#### Engagement Summary Widget
Shows overall engagement level and key metrics at a glance.

```
┌─────────────────────────────────────────┐
│ Your Engagement Summary                │
├─────────────────────────────────────────┤
│ Level: HIGH (72/100)                   │
│                                         │
│ 📺 Videos: 25 watched, 20 completed   │
│ 🎙️  Audio: 5 sessions, 240 min        │
│ 💰 Giving: $250 total, 5 donations    │
│ 👥 Community: 11 interactions         │
│ 🔍 Discovery: 25% click-through       │
│ 📌 Saved: 12 sermons                  │
│                                         │
│ Last Active: Today at 2:30 PM         │
└─────────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/user/engagement/`

**Display Logic**:
```javascript
function getEngagementBadgeColor(level) {
    switch(level) {
        case 'very_high': return '#10b981'; // green
        case 'high': return '#3b82f6';      // blue
        case 'medium': return '#f59e0b';    // amber
        case 'low': return '#ef4444';       // red
    }
}

function calculateEngagementScore(engagement) {
    let score = 0;
    score += Math.min(10, engagement.video_metrics.completed_videos);
    score += Math.min(10, engagement.audio_metrics.audio_space_sessions * 2);
    score += Math.min(15, Math.floor(engagement.giving_metrics.total_donated / 10));
    score += Math.min(10, Math.floor(engagement.community_metrics.total_interactions / 5));
    score += Math.min(10, engagement.discovery_metrics.click_through_rate / 10);
    return score;
}
```

#### Video Watching Trends
Shows video consumption patterns over time.

```
Video Watch Time (Last 30 days)
┌────────────────────────────────────────┐
│                                        │
│        ╱╲      ╱╲                     │  2000 min
│       ╱  ╲    ╱  ╲    ╱╲             │
│      ╱    ╲  ╱    ╲  ╱  ╲ ╱╲        │  1000 min
│     ╱      ╲╱      ╲╱    ╲╱  ╲      │
│────────────────────────────────────   │  0 min
│    W  Th  F  Sa  Su  M  Tu  ...     │
└────────────────────────────────────────┘

Top Watched Sermons:
1. "Faith in Action" - 1800s (50% complete)
2. "Grace and Mercy" - 1500s (42% complete)
3. "Living Hope" - 2100s (58% complete)
```

**Data Source**: `GET /api/monitoring/user/viewing-history/`

#### Giving Impact
Visualize personal giving impact and contributions.

```
Your Impact
┌─────────────────────────────────────┐
│                                     │
│ Total Contributions:                │
│ ████████░░ $250 / $1000            │
│                                     │
│ By Fund:                            │
│ General Fund:    ███░░░░░ $120     │
│ Building Fund:   ████░░░░░ $100    │
│ Missions:        ██░░░░░░░ $30     │
│                                     │
│ Giving Streak: 5 consecutive months │
│ Next Level: 10 donations (3 to go)  │
│                                     │
└─────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/user/giving-history/`

#### Community Activity Feed
Recent community interactions.

```
Community Contributions
┌──────────────────────────────────┐
│ Your 11 Total Interactions:      │
│                                  │
│ 📝 "Great sermon today!"         │
│    Posted 2 hours ago • 5 likes  │
│                                  │
│ 💬 "Amen! So powerful"           │
│    Replied 1 hour ago • 2 likes  │
│                                  │
│ 📝 "Worship was amazing"         │
│    Posted yesterday • 12 likes   │
│                                  │
└──────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/user/community-activity/`

#### Audio Space Sessions
Track Audio Space participation.

```
Audio Space Sessions (Last 30 days)
┌────────────────────────────────────────┐
│                                        │
│ 5 Sessions | 240 minutes | Avg: 48m  │
│                                        │
│ 🎤 "Sunday Prayer Circle"             │
│    Speaker • Dec 29 • 45 minutes      │
│    Host: Pastor John                  │
│                                        │
│ 🎤 "Worship Discussion"               │
│    Listener • Dec 22 • 60 minutes     │
│    Host: Sarah                        │
│                                        │
│ Show More →                            │
│                                        │
└────────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/user/audio-spaces/`

## Admin Analytics Dashboard

### Components

#### Real-Time Platform Status
Live snapshot of platform activity.

```
Real-Time Status
┌──────────────────────────────────────┐
│ ✅ System Operational                │
│                                      │
│ 👥 Active Users (now)                │
│    Last 1 hour: 245 users           │
│    Last 24 hours: 1,850 users       │
│                                      │
│ 📺 Active Content Streams            │
│    Livestreams: 3 (450 viewers)     │
│    Audio Spaces: 2 (120 speakers)   │
│                                      │
│ 🎙️  Audio Spaces Live                │
│    - "Evening Prayer" (45 min)       │
│    - "Worship Band Rehearsal" (90 m) │
│                                      │
│ Last Hour Activity:                  │
│    Views: 125 | Donations: $340 | Posts: 15
│                                      │
└──────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/live-activity/`
**Refresh Rate**: 30 seconds

#### Platform Metrics Overview
High-level platform statistics.

```
Platform Metrics (30-day view)
┌──────────────────────────────────────────┐
│                                          │
│ Total Users: 5,000                      │
│ Active (7d): 1,200    Active (30d): 2,500
│                                          │
│ New Users                               │
│ This Week: 150        This Month: 350  │
│                                          │
│ Content Library                         │
│ Sermons: 500          Churches: 50     │
│                                          │
│ Engagement                              │
│ Total Views: 45,000                    │
│ Total Donations: $15,000               │
│ Community Posts: 2,000                 │
│ Audio Participants: 1,500              │
│                                          │
│ Retention Rate (30d): 72%              │
│                                          │
└──────────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/platform/analytics/`

#### Top Content Performance
Identify most engaging content.

```
Top Sermons (This Month)
┌────────────────────────────────────────┐
│ Rank | Title              | Views | CR  │
├────────────────────────────────────────┤
│  1   | Faith in Action    |  500  | 75% │
│  2   | Grace and Mercy    |  450  | 72% │
│  3   | Living Hope        |  420  | 68% │
│  4   | Power of Prayer    |  380  | 70% │
│  5   | Trusting God       |  350  | 65% │
└────────────────────────────────────────┘

Top Donors (This Month)
┌──────────────────────────────────────────┐
│ Rank | Name          | Total   | Gifts │
├──────────────────────────────────────────┤
│  1   | John Smith    | $5,000  |  20   │
│  2   | Mary Johnson  | $3,500  |  14   │
│  3   | David Lee     | $2,800  |  11   │
│  4   | Sarah Brown   | $2,200  |   8   │
│  5   | Mike Davis    | $1,500  |   6   │
└──────────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/analytics/top-content/`

#### Giving Analytics
Donation trends and fund performance.

```
Donation Trends
┌────────────────────────────────────────┐
│ Total Raised: $50,000                 │
│ Avg Donation: $50                     │
│ Total Gifts: 1,000                    │
│                                        │
│ Donations by Period:                  │
│ Today:       $500                     │
│ This Week:   $3,500 ████              │
│ This Month:  $15,000 ███████████      │
│                                        │
│ Top Funds:                             │
│ General       $30,000 (60%)  ███████   │
│ Building      $15,000 (30%)  ███       │
│ Missions      $5,000  (10%)  █        │
│                                        │
└────────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/analytics/donations/`

#### Content Performance Details
Drill-down into specific content type performance.

```
Sermon Performance Analysis (Last 30 days)
┌──────────────────────────────────────────┐
│                                          │
│ Total Sermons: 20                       │
│ Avg Views/Sermon: 450                   │
│ Avg Completion: 71%                     │
│ Avg Saves: 50/sermon                    │
│                                          │
│ Performance Distribution:                │
│ ⭐⭐⭐⭐⭐ 5 sermons (25%)  ████      │
│ ⭐⭐⭐⭐  8 sermons (40%)  ████████  │
│ ⭐⭐⭐    5 sermons (25%)  █████     │
│ ⭐⭐     2 sermons (10%)  ██        │
│                                          │
│ Content Type Performance:                │
│ Teaching: 85% completion                │
│ Worship:  65% completion                │
│ Prayer:   72% completion                │
│                                          │
└──────────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/analytics/content-performance/?type=sermon`

#### User Retention & Growth
Track user acquisition and retention.

```
User Growth & Retention
┌────────────────────────────────────────┐
│                                        │
│ Users Added (Daily, Last 30d)          │
│ ││││││││││                             │
│ 0  10  20  30  40  50 users/day      │
│                                        │
│ Retention Rates:                       │
│ Day 1 (Next Session): 68%              │
│ Day 7: 45%                             │
│ Day 30: 28%                            │
│                                        │
│ Cohort Analysis (Joined Last Month)   │
│ Week 1: 1000 users → 680 (68%)        │
│ Week 2: 850 users → 510 (60%)         │
│ Week 3: 920 users → 480 (52%)         │
│ Week 4: 750 users → 360 (48%)         │
│                                        │
└────────────────────────────────────────┘
```

**Data Source**: `GET /api/monitoring/analytics/retention/`

## Frontend Implementation Example

### React Component: Engagement Summary

```typescript
import React, { useState, useEffect } from 'react';
import { djangoApi } from '@/utils/djangoApi';

export const EngagementSummary: React.FC = () => {
  const [engagement, setEngagement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchEngagement = async () => {
      try {
        const data = await djangoApi.get('monitoring/user/engagement/');
        setEngagement(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    fetchEngagement();
    // Refresh every 5 minutes
    const interval = setInterval(fetchEngagement, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  if (loading) return <div>Loading...</div>;
  if (error) return <div>Error: {error}</div>;
  if (!engagement) return null;

  const getLevelColor = (level: string) => {
    const colors: Record<string, string> = {
      'very_high': 'bg-green-500',
      'high': 'bg-blue-500',
      'medium': 'bg-yellow-500',
      'low': 'bg-red-500',
    };
    return colors[level] || 'bg-gray-500';
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h2 className="text-2xl font-bold mb-4">Your Engagement Summary</h2>
      
      <div className={`${getLevelColor(engagement.engagement_level)} text-white p-4 rounded mb-4`}>
        <span className="text-sm uppercase tracking-wide">Engagement Level</span>
        <div className="text-3xl font-bold capitalize">{engagement.engagement_level}</div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-50 p-4 rounded">
          <h3 className="font-semibold text-sm text-gray-600">Video Metrics</h3>
          <div className="mt-2 space-y-1 text-sm">
            <div>Started: {engagement.video_metrics.total_videos_started}</div>
            <div>Completed: {engagement.video_metrics.completed_videos}</div>
            <div>Completion Rate: {engagement.video_metrics.completion_rate.toFixed(1)}%</div>
            <div>Total Watch: {Math.round(engagement.video_metrics.total_watch_time_seconds / 3600)}h</div>
          </div>
        </div>

        <div className="bg-gray-50 p-4 rounded">
          <h3 className="font-semibold text-sm text-gray-600">Audio Metrics</h3>
          <div className="mt-2 space-y-1 text-sm">
            <div>Sessions: {engagement.audio_metrics.audio_space_sessions}</div>
            <div>Total Time: {engagement.audio_metrics.total_time_minutes}m</div>
            <div>Avg Duration: {engagement.audio_metrics.avg_session_duration.toFixed(0)}m</div>
          </div>
        </div>

        <div className="bg-gray-50 p-4 rounded">
          <h3 className="font-semibold text-sm text-gray-600">Giving</h3>
          <div className="mt-2 space-y-1 text-sm">
            <div>Total Donated: ${engagement.giving_metrics.total_donated.toFixed(2)}</div>
            <div>Donations: {engagement.giving_metrics.donation_count}</div>
            <div>Avg: ${engagement.giving_metrics.avg_donation.toFixed(2)}</div>
          </div>
        </div>

        <div className="bg-gray-50 p-4 rounded">
          <h3 className="font-semibold text-sm text-gray-600">Community</h3>
          <div className="mt-2 space-y-1 text-sm">
            <div>Posts: {engagement.community_metrics.posts_created}</div>
            <div>Comments: {engagement.community_metrics.comments_created}</div>
            <div>Total: {engagement.community_metrics.total_interactions}</div>
          </div>
        </div>
      </div>

      <div className="mt-4 text-sm text-gray-600">
        Last Active: {new Date(engagement.last_active).toLocaleString()}
      </div>
    </div>
  );
};
```

## Recommended Chart Libraries

For visualizations, consider:

1. **Chart.js** - Simple, responsive charts
2. **Recharts** - React-native SVG charts
3. **ApexCharts** - Interactive, feature-rich charts
4. **Victory** - React charting library
5. **Plotly.js** - Advanced analytical charts

## Real-Time Updates

### WebSocket-Based Updates
```javascript
// Listen for real-time activity
const ws = new WebSocket('wss://api.gospread.local/monitoring/stream/');

ws.onmessage = (event) => {
    const data = JSON.parse(event.data);
    console.log('Live activity:', data);
    // Update dashboard
    updateLiveActivity(data);
};

ws.onerror = (error) => {
    console.error('WebSocket error:', error);
};
```

### Polling Fallback
```javascript
// Fallback to polling if WebSocket unavailable
setInterval(async () => {
    const activity = await djangoApi.get('monitoring/live-activity/');
    updateLiveActivity(activity);
}, 30000); // Every 30 seconds
```

## Mobile Responsive Dashboard

```css
/* Mobile optimizations */
@media (max-width: 768px) {
    .dashboard-grid {
        grid-template-columns: 1fr;
    }
    
    .engagement-card {
        padding: 1rem;
    }
    
    .chart-container {
        height: auto;
        min-height: 300px;
    }
}
```

## Export & Reporting

### Generate PDF Report
```javascript
async function generateEngagementReport(userId) {
    const engagement = await djangoApi.get('monitoring/user/engagement/');
    const history = await djangoApi.get('monitoring/user/viewing-history/');
    const giving = await djangoApi.get('monitoring/user/giving-history/');
    
    const doc = new PDFDocument();
    
    doc.fontSize(20).text('Your Engagement Report', 100, 100);
    doc.fontSize(12).text(`Generated: ${new Date().toLocaleDateString()}`);
    
    // Add content...
    
    doc.pipe(fs.createWriteStream('engagement-report.pdf'));
    doc.end();
}
```

### Export to CSV
```javascript
async function exportMetricsToCSV() {
    const engagement = await djangoApi.get('monitoring/user/engagement/');
    
    const csv = [
        ['Metric', 'Value'],
        ['Engagement Level', engagement.engagement_level],
        ['Videos Started', engagement.video_metrics.total_videos_started],
        ['Videos Completed', engagement.video_metrics.completed_videos],
        // ...
    ].map(row => row.join(',')).join('\n');
    
    downloadCSV(csv, 'engagement-metrics.csv');
}
```

## Performance Optimization

1. **Lazy Load Tabs** - Only fetch data for active tabs
2. **Incremental Data** - Fetch only new data since last update
3. **Local Caching** - Cache engagement data for 5 minutes
4. **Pagination** - Limit history to 50 items, with "Load More"
5. **Chart Virtualization** - Only render visible data points

## Security Best Practices

1. ✅ Always use authenticated endpoints
2. ✅ Validate user owns requested data
3. ✅ Use HTTPS for all API calls
4. ✅ Store tokens securely
5. ✅ Rate limit monitoring endpoints
6. ✅ Audit access to analytics data
