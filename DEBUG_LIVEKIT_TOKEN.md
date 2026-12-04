# LiveKit Token Debug Guide

## Issue: 401 Unauthorized from LiveKit Server

Browser Error:
```
WebSocket connection to 'wss://gospread-renewwd-glvaaeqh.livekit.cloud/rtc/v1?access_token=...' failed: 
HTTP Authentication failed; no valid credentials available
```

## Diagnosis Steps

### 1. Verify LiveKit Credentials Configuration

Check that your backend environment has correct credentials:

```bash
cd backend
python manage.py shell
```

```python
from django.conf import settings
print("LIVEKIT_URL:", settings.LIVEKIT_URL)
print("LIVEKIT_API_KEY:", settings.LIVEKIT_API_KEY)
print("LIVEKIT_API_SECRET length:", len(settings.LIVEKIT_API_SECRET) if settings.LIVEKIT_API_SECRET else "NOT SET")
```

**Expected:**
- LIVEKIT_URL should be a valid wss:// or https:// URL for your LiveKit server
- LIVEKIT_API_KEY should not be empty or placeholder text
- LIVEKIT_API_SECRET should be a valid string (usually 20+ characters)

**Common Issues:**
- ❌ Using placeholder values like "your_api_key_here"
- ❌ Empty strings or None values
- ❌ Whitespace or special characters in credentials

### 2. Generate Test Token and Inspect

```python
from api.views import _fix_livekit_jwt_payload
from livekit import api as livekit_api
import jwt
import json

# Your actual credentials from settings
api_key = settings.LIVEKIT_API_KEY
api_secret = settings.LIVEKIT_API_SECRET

# Create a test token
token = livekit_api.AccessToken(api_key, api_secret).with_identity(
    "test-user"
).with_name(
    "Test User"
).with_ttl(timedelta(hours=24)).with_grants(
    livekit_api.VideoGrants(
        room_join=True,
        room="test-room",
        can_publish=True,
        can_subscribe=True,
    )
)

sdk_token = token.to_jwt()
fixed_token = _fix_livekit_jwt_payload(sdk_token, api_secret, api_key)

# Decode and inspect
decoded = jwt.decode(fixed_token, options={"verify_signature": False})
print("Token claims:")
print(json.dumps(decoded, indent=2))

# Verify signature
try:
    verified = jwt.decode(fixed_token, api_secret, algorithms=['HS256'])
    print("✓ Token signature is VALID")
except jwt.InvalidSignatureError:
    print("✗ Token signature is INVALID - API_SECRET mismatch!")
```

### 3. Check Token Claims

After running the diagnostic, verify these claims are present:

```json
{
  "identity": "test-user",           // Must match the identity used in room.connect()
  "name": "Test User",
  "grants": {
    "room_join": true,
    "room": "test-room",             // Must match the room name being joined
    "can_publish": true,
    "can_subscribe": true,
    "can_publish_data": true
  },
  "iat": 1796379561,                 // Issued-at time (should be close to current time)
  "exp": 1796465961,                 // Expiration (should be ~24 hours in future)
  "iss": "your_api_key_here",        // Issuer - MUST match LIVEKIT_API_KEY
  "sub": "test-user"                 // Subject - should match identity
}
```

**Critical Issue Check:**
- Is `iss` claim exactly equal to your LIVEKIT_API_KEY? If not, LiveKit will reject the token.

### 4. Verify Time Synchronization

```python
import time
from datetime import datetime, timezone

now = time.time()
decoded_iat = decoded.get('iat')
time_diff = abs(now - decoded_iat)

print(f"Current server time: {now}")
print(f"Token issued at: {decoded_iat}")
print(f"Time difference: {time_diff} seconds")

if time_diff > 60:
    print("⚠️  WARNING: Server clock may be out of sync!")
    print("   LiveKit may reject tokens with timestamps > 60 seconds in future")
```

### 5. Test Token with LiveKit API (Optional)

If you have access to LiveKit API, test token validation:

```bash
curl -X GET \
  "https://your-livekit-server.livekit.cloud/api/validate?access_token=YOUR_TOKEN_HERE" \
  -H "Authorization: Bearer YOUR_API_KEY:YOUR_API_SECRET"
```

Replace YOUR_TOKEN_HERE with the token from step 2.

Expected response: 200 OK with token claims
Error: 401 means token is not valid for this LiveKit server

### 6. Frontend Check

Verify the frontend is using the token correctly:

In `src/components/AudioSpaceStudio.tsx`:

```typescript
// Before calling room.connect():
console.log("Token data:", tokenData);
console.log("Server URL:", tokenData.server_url);
console.log("Room name:", tokenData.room_name);
console.log("Identity:", tokenData.identity);
```

**Expected values:**
- `server_url`: Should be wss://your-livekit-server.livekit.cloud (note: wss:// not https://)
- `room_name`: Should be a valid room identifier
- `identity`: Should match the identity in the JWT token
- `participant_token`: Should be a valid JWT (3 parts separated by dots)

## Common Fixes

| Issue | Fix |
|-------|-----|
| ❌ Placeholder credentials | Update `.env` with real LiveKit credentials from https://cloud.livekit.io |
| ❌ 401 from LiveKit | Verify API key in `iss` claim matches LIVEKIT_API_KEY |
| ❌ Token signature invalid | Check LIVEKIT_API_SECRET is correctly set and hasn't been modified |
| ❌ Time-based rejection | Verify server clock is synchronized with LiveKit server (NTP) |
| ❌ Expired token | Ensure backend server time is not in the past |

## Next Steps

1. Run diagnostic from step 2-3 above
2. Check if `iss` claim matches your LIVEKIT_API_KEY exactly
3. If signature is invalid, verify LIVEKIT_API_SECRET is correct
4. If claims are correct, check LiveKit server logs for more details
5. Contact LiveKit support with the token claims and error details
