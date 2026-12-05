# LiveKit 401 Resolution Plan

## Current Status

✅ **Backend Implementation Complete:**
- 8/8 bug condition tests PASS
- 17/17 preservation tests PASS
- 8/8 integration tests PASS
- **33/33 total tests PASS**

🔴 **Runtime Issue:**
- Frontend receiving 401 from LiveKit: "HTTP Authentication failed; no valid credentials available"
- This indicates the token being sent to LiveKit is not valid for that server

## Root Cause Analysis

The 401 error from LiveKit typically occurs when:

### 1. **API Secret Mismatch** (Most Likely)
The token is signed with one API secret, but LiveKit is trying to verify it with a different secret.
- Backend signs token with LIVEKIT_API_SECRET
- LiveKit server uses its own API secret to verify
- If they don't match → 401 error

### 2. **API Key Mismatch** (Possible)
The token's `iss` (issuer) claim must match the API key being used.
- Token has: `iss: "api-key-from-backend"`
- LiveKit expects: `iss: "api-key-from-server"`
- If they don't match → 401 error

### 3. **Token Structure Issue** (Unlikely - all tests pass)
The JWT structure could be wrong, but all tests pass so this is unlikely.

### 4. **Server Clock Skew** (Less Likely - fixed)
If backend server time is way off, token could be expired.
- Fixed: Changed from `datetime.utcnow()` to `time.time()` for accurate timestamps

## Verification Steps

### Step 1: Verify Environment Configuration

```bash
# SSH into production backend
# Check the .env file has real credentials (not placeholders)
cat backend/.env | grep LIVEKIT_
```

**Expected output:**
```
LIVEKIT_URL=wss://gospread-renewwd-glvaaeqh.livekit.cloud
LIVEKIT_API_KEY=ACTUAL_KEY_NOT_PLACEHOLDER
LIVEKIT_API_SECRET=ACTUAL_SECRET_NOT_PLACEHOLDER
```

### Step 2: Get Token from API and Inspect

```bash
# Generate a token through the API
curl -X POST http://localhost:8000/api/v1/audio-spaces/token/ \
  -H "Content-Type: application/json" \
  -d '{
    "room_name": "debug-room",
    "title": "Debug",
    "topic": "Testing",
    "ministry_name": "Test",
    "can_publish": true
  }'
```

Save the `participant_token` from the response.

### Step 3: Decode and Inspect Token Claims

```python
import jwt
import json

token = "PASTE_TOKEN_HERE"
decoded = jwt.decode(token, options={"verify_signature": False})
print(json.dumps(decoded, indent=2))
```

**Critical checks:**
- ✓ Is `iss` exactly equal to LIVEKIT_API_KEY?
- ✓ Is `identity` present?
- ✓ Is `grants.room_join` = true?
- ✓ Is `exp` time in the future?

### Step 4: Verify Signature

```python
# This will fail if the API_SECRET is wrong
try:
    jwt.decode(token, "LIVEKIT_API_SECRET_HERE", algorithms=['HS256'])
    print("✓ Signature is VALID")
except jwt.InvalidSignatureError as e:
    print(f"✗ Signature is INVALID: {e}")
    print("   This means LIVEKIT_API_SECRET is wrong!")
```

### Step 5: Test With LiveKit API (if available)

```bash
curl -X GET \
  "https://gospread-renewwd-glvaaeqh.livekit.cloud/api/validate" \
  -H "Authorization: Bearer API_KEY:API_SECRET" \
  -d "access_token=YOUR_TOKEN_HERE"
```

## Fix Strategy

### Immediate Actions:
1. ✅ Deploy the timestamp fix (time.time() instead of datetime.utcnow())
2. Verify LIVEKIT_API_KEY matches what's configured in LiveKit Cloud dashboard
3. Verify LIVEKIT_API_SECRET is correct (not modified, not truncated)

### If Issue Persists:
1. Contact LiveKit support with:
   - The token claims (from jwt.decode step)
   - Exact error message from LiveKit
   - Confirmation that API key/secret are correct
   
2. Check LiveKit server logs for more detailed error message

## Implementation Changes Made

### File: `backend/api/views.py`
**Change:** Use `time.time()` instead of `datetime.utcnow()`
```python
# Before (deprecated, could cause timing issues)
iat_time = int(datetime.utcnow().timestamp())

# After (accurate UTC timestamp)
iat_time = int(time.time())
```

### File: `backend/api/tests_audio_space_token.py`
**Change:** Consistent timestamp usage in tests
```python
# Before
before_time = datetime.utcnow().timestamp()

# After
before_time = time.time()
```

## Test Results After Fix

✅ All tests pass with accurate timestamps:
- Bug condition tests: 8/8 PASS
- Preservation tests: 17/17 PASS
- Integration tests: 8/8 PASS

## Deployment Checklist

- [ ] Deploy backend with timestamp fix
- [ ] Verify LIVEKIT_API_KEY in production environment
- [ ] Verify LIVEKIT_API_SECRET in production environment
- [ ] Restart backend service
- [ ] Test frontend Audio Space creation
- [ ] Monitor browser console for 401 errors
- [ ] If 401 persists, follow verification steps above

## Next Steps

1. Deploy the timestamp fix to production
2. Test the Audio Space flow end-to-end
3. If 401 persists, follow the verification steps to identify the root cause
4. Update Task 4.2 with results
5. If successful, proceed to mark all tasks as complete
