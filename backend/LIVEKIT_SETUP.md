# LiveKit Setup Guide for Gospread Audio Spaces

## What is LiveKit?

LiveKit is a real-time WebRTC infrastructure used to power **Audio Spaces** in Gospread. It handles:
- Real-time audio streaming between host and listeners
- Video/screen sharing for presentations
- Data channels for chat and reactions
- Participant management and permissions

## Current Issue

If you're seeing this error:
```
{"detail":"Could not create the live Audio Space."}
Status: 502 Bad Gateway
```

It means **LiveKit credentials are not configured** in your backend environment.

## Quick Setup (5 minutes)

### Step 1: Get LiveKit Cloud Credentials (Free)

1. Go to **[https://cloud.livekit.io](https://cloud.livekit.io)**
2. Sign up with GitHub/Google or email
3. Create a new project (e.g., "Gospread Dev")
4. Click on **Settings** → **Keys**
5. Copy the following values:
   - **WebSocket URL** (looks like `wss://your-project.livekit.cloud`)
   - **API Key** (looks like `APIxxxxxxxxxxxxxxx`)
   - **API Secret** (looks like long random string)

### Step 2: Update Backend Environment

Edit `backend/.env` and replace the placeholder values:

```bash
# BEFORE (Placeholders) ❌
LIVEKIT_URL=wss://your-livekit-server.livekit.cloud
LIVEKIT_API_KEY=your_api_key_here
LIVEKIT_API_SECRET=your_api_secret_here

# AFTER (Real credentials) ✅
LIVEKIT_URL=wss://gospread-dev-abc123.livekit.cloud
LIVEKIT_API_KEY=APIxxxxxxxxxxxxxxx
LIVEKIT_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### Step 3: Verify Configuration

Run the test script:

```bash
cd backend
python test_livekit_config.py
```

You should see:
```
✅ LIVEKIT_URL: wss://gospread-dev-abc123.livekit.cloud
✅ LIVEKIT_API_KEY: APIxxxxx...
✅ LIVEKIT_API_SECRET: xxxxxxxx...

✅ LiveKit credentials look valid!
```

### Step 4: Restart Backend Server

```bash
# Stop your Django dev server (Ctrl+C) and restart:
cd backend
python manage.py runserver
```

### Step 5: Test Audio Space Creation

1. Open Gospread frontend
2. Navigate to Podcasts → Start Audio Space
3. Fill in title and topic
4. Click "Go Live"
5. You should now successfully connect! 🎉

## Production Deployment

### For Render.com (or similar PaaS)

1. Go to your backend service **Environment** settings
2. Add these environment variables:
   ```
   LIVEKIT_URL=wss://gospread-prod.livekit.cloud
   LIVEKIT_API_KEY=APIxxxxxxxxxxxxxxx
   LIVEKIT_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```
3. Redeploy your backend

### Security Notes

- ⚠️ **NEVER commit** `.env` files with real credentials to git
- ✅ Use environment variables for production deployment
- ✅ Create separate LiveKit projects for dev/staging/production
- ✅ Rotate credentials if accidentally exposed

## Troubleshooting

### "LiveKit is not configured correctly on the backend"

**Cause**: Placeholder values still in `.env`

**Fix**: Follow Step 2 above to add real credentials

### "Could not create the live Audio Space" (502)

**Cause**: LiveKit server unreachable or invalid credentials

**Fix**: 
1. Check your credentials are correct (copy/paste from LiveKit dashboard)
2. Verify the URL starts with `wss://` (not `https://`)
3. Check your server has internet access to reach LiveKit Cloud

### Room creation works but no audio

**Cause**: Browser permissions or firewall blocking WebRTC

**Fix**:
1. Grant microphone permissions in browser
2. Try different network (some corporate firewalls block WebRTC)
3. Check browser console for LiveKit connection errors

## Alternative: Self-Hosted LiveKit

If you prefer to run your own LiveKit server:

1. Follow [LiveKit deployment guide](https://docs.livekit.io/realtime/self-hosting/deployment/)
2. Deploy to your infrastructure (DigitalOcean, AWS, etc.)
3. Generate API credentials using `livekit-cli`
4. Update `LIVEKIT_URL` to point to your server

## LiveKit Free Tier Limits

LiveKit Cloud free tier includes:
- **50 GB** data transfer/month
- **10 concurrent rooms**
- **100 participants** per room max
- **No time limits** on sessions

Perfect for development and small-scale production use!

## Support

- **LiveKit Docs**: https://docs.livekit.io
- **LiveKit Cloud Dashboard**: https://cloud.livekit.io
- **LiveKit Discord**: https://livekit.io/discord
