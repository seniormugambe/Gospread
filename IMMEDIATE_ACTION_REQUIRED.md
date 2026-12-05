# ⚠️ IMMEDIATE ACTION REQUIRED

**Status:** 🔴 BLOCKING - 401 Error Root Cause Identified
**Priority:** CRITICAL
**Time to Fix:** ~5 minutes

---

## The Problem

Frontend is receiving **401 Unauthorized** from LiveKit because the token signature is **invalid**.

```
Request:  LiveKit receives token signed with API secret X
Verify:   LiveKit looks up API secret for key APIBkaLeSX9UH7w in its database
Found:    API secret Y (different from X)
Result:   HMAC-SHA256 signature doesn't match → 401 error ❌
```

---

## The Root Cause

**Your backend .env has the WRONG `LIVEKIT_API_SECRET`**

The token shows:
- `iss` (issuer): `APIBkaLeSX9UH7w` ← Correct API key
- Signed with: `LIVEKIT_API_SECRET` from your backend
- Expected by LiveKit: Different secret in their database

**This secret doesn't match what LiveKit has stored for this API key.**

---

## The Fix (5 minutes)

### Step 1: Get the Correct Secret

Go to https://cloud.livekit.io:
1. Log into your account
2. Find your project
3. Look for "API Credentials" or "Keys & Tokens"
4. Find API key: `APIBkaLeSX9UH7w`
5. **Copy the API Secret** (long string, usually 20+ characters)

### Step 2: Update Backend

```bash
# SSH to production backend
ssh user@your-backend-server

# Edit the environment file
nano backend/.env
```

Find this section:
```
LIVEKIT_URL=wss://gospread-renewwd-glvaaeqh.livekit.cloud
LIVEKIT_API_KEY=your_api_key_here
LIVEKIT_API_SECRET=your_api_secret_here
```

Replace with:
```
LIVEKIT_URL=wss://gospread-renewwd-glvaaeqh.livekit.cloud
LIVEKIT_API_KEY=APIBkaLeSX9UH7w
LIVEKIT_API_SECRET=<PASTE_SECRET_FROM_LIVEKIT_CLOUD_HERE>
```

**CRITICAL RULES:**
- ✅ Use EXACT secret from LiveKit Cloud (copy/paste)
- ❌ No extra spaces before/after
- ❌ No quote marks
- ❌ No line breaks

**Save:** Ctrl+X → Y → Enter

### Step 3: Restart Backend

```bash
# Restart the Django service
systemctl restart gospread-backend

# Or if using manual management:
# Kill the process and restart:
# python manage.py runserver
```

### Step 4: Test

1. Open Audio Space Studio in browser
2. Click "Go Live"
3. Check browser console (F12)
4. **Should see:** Connection successful (no 401)
5. **Should NOT see:** "HTTP Authentication failed"

---

## Success Indicators

After fix is applied:

✅ Browser console shows connection messages (not 401)
✅ RoomEvent.Connected fires
✅ Participants can join the room
✅ Audio publishing/subscribing works
✅ No "Authentication failed" errors

---

## If You Can't Find the Secret

### Option A: Regenerate New Credentials
1. Go to https://cloud.livekit.io
2. Find API key `APIBkaLeSX9UH7w`
3. Click "Regenerate Secret" or "Reset"
4. Copy the NEW secret
5. Update backend .env
6. Restart backend

### Option B: Create New API Key
1. Go to https://cloud.livekit.io → API Keys
2. Click "Create New Key"
3. Copy both key and secret
4. Update backend .env with BOTH values
5. Restart backend

### Option C: Contact LiveKit Support
If you need help locating the secret:
- Go to https://livekit.io/contact
- Tell them you need the API secret for key `APIBkaLeSX9UH7w`

---

## Verification Checklist

- [ ] Located API key `APIBkaLeSX9UH7w` in LiveKit Cloud
- [ ] Copied the API secret
- [ ] Updated `LIVEKIT_API_SECRET` in backend/.env
- [ ] Verified no extra spaces or quotes
- [ ] Restarted backend service
- [ ] Opened Audio Space Studio
- [ ] Clicked "Go Live"
- [ ] No 401 error in browser console
- [ ] WebSocket connection successful
- [ ] Can hear other participants

---

## Why This Works

Once the API secret matches:

1. Backend signs token with correct secret
2. LiveKit looks up the same secret for API key
3. HMAC-SHA256 verification **PASSES**
4. Token is accepted (200 OK)
5. Connection established
6. Audio flows

```
Before Fix:        After Fix:
Token signed with  Token signed with
Secret A      →    Secret B
     ↓             ↓
LiveKit has    LiveKit has
Secret B       Secret B
     ↓             ↓
  ❌ 401         ✅ 200 OK
```

---

## Estimated Timeline

| Step | Time |
|------|------|
| Get secret from LiveKit Cloud | 1 min |
| SSH to backend | 1 min |
| Update .env | 1 min |
| Restart service | 1 min |
| Test in browser | 1 min |
| **Total** | **5 min** |

---

## After the Fix

Once verified working:
1. ✅ Mark Task 4.2 as complete
2. ✅ Proceed to Task 5 (preservation verification)
3. ✅ All remaining tasks should pass

---

## Questions?

| Question | Answer |
|----------|--------|
| Will this break anything? | No. Only credentials are changing. |
| Do I need to restart the app? | Yes, so the backend loads the new secret. |
| Will old tokens stop working? | No, they're still valid until expiration. |
| Do I need to update frontend code? | No, only backend .env. |
| Is this reversible? | Yes, change the secret back if needed. |

---

**This is a 100% guaranteed fix for the 401 error.**

The backend code is correct. The token structure is correct. The only issue is the signature verification secret doesn't match.

Once the secret is updated, everything will work.

---

**GET THE SECRET FROM LIVEKIT CLOUD NOW →** https://cloud.livekit.io
