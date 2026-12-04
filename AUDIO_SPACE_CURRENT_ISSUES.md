# Audio Space Current Issues & Solutions

## 🔴 Symptoms

1. **"Could not find the active Audio Space to end"** - When host tries to end space
2. **"No active audio tracks were found to record"** - When host tries to record

## 🎯 Root Cause

**LiveKit 401 Unauthorized Error** from backend:

```
livekit.api.twirp_client.ServerError: ServerError(code=unknown, message=, status=401)
POST /api/v1/audio-spaces/token/ HTTP/1.1" 502
```

This cascades into:
1. Backend can't create LiveKit room → Returns 502
2. Frontend gets 502 error but doesn't show it clearly to user
3. `roomRef.current` stays `null` or connection fails
4. `roomNameRef.current` might not persist
5. No audio tracks are published (mic never enables)
6. Recording fails (no tracks to capture)
7. Ending fails (no roomName to reference)

---

## ✅ Primary Solution: Fix LiveKit Credentials

### Step 1: Get Fresh Credentials

1. Go to **https://cloud.livekit.io**
2. Sign in
3. Click your project (or create new one)
4. Go to **Settings → Keys**
5. Copy these EXACT values:
   - **WebSocket URL**: `wss://your-project-abc123.livekit.cloud`
   - **API Key**: `APIxxxxxxxxxxxxxxx` (starts with API)
   - **API Secret**: Long random string (40+ chars)

### Step 2: Update Render Environment

1. Render Dashboard → `gospread-api` service
2. **Environment** tab → Click "Show more" to reveal all variables
3. **Edit/Add these**:
   ```
   LIVEKIT_URL=wss://your-actual-project.livekit.cloud
   LIVEKIT_API_KEY=APIxxxxxxxxxxxxxxx
   LIVEKIT_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

4. **Critical**: 
   - ❌ NO quotes around values
   - ❌ NO spaces before/after
   - ❌ NO line breaks
   - ✅ Click "Show" button to verify each variable has clean value

5. **Save Changes** → Render will auto-deploy

### Step 3: Verify Fix

After restart, check Render logs when you try to create Audio Space:

✅ **Success**:
```
POST /api/v1/audio-spaces/token/ HTTP/1.1" 200
```

❌ **Still failing**:
```
ServerError(code=unknown, message=, status=401)
POST /api/v1/audio-spaces/token/ HTTP/1.1" 502
```

If still failing → Credentials are still wrong. Try:
- Regenerate new key in LiveKit Cloud
- Create new LiveKit project entirely
- Double-check no extra characters in Render env vars

---

## 📊 Expected Behavior After Fix

Once LiveKit credentials are correct:

### ✅ Audio Space Creation
1. Host clicks "Go Live"
2. Backend creates room successfully (200 response)
3. Frontend connects to LiveKit WebSocket
4. Host's microphone enables automatically
5. `isConnected` becomes `true`
6. `roomRef.current` has valid Room object
7. `roomNameRef.current` has the room name

### ✅ Recording Feature
1. Host clicks "Record"
2. `collectRoomAudioTracks()` finds:
   - Host's mic track in `room.localParticipant.audioTrackPublications`
   - Listener audio in `room.remoteParticipants[].audioTrackPublications`
3. Recording starts successfully
4. Recording can be saved after stopping

### ✅ Ending Space
1. Host clicks "End Space"
2. `roomNameRef.current` has the room name
3. Backend `endAudioSpace()` API succeeds
4. Room disconnects properly
5. All listeners disconnected

---

## 🔍 Debug: Check if Credentials Are Valid

### Local Test (Optional)

If you want to test locally before deploying:

```bash
cd backend
python3 test_livekit_connection.py
```

This script will tell you exactly if your credentials work.

### Check Render Logs

After updating credentials and redeploying, monitor Render logs:

1. Go to Render Dashboard → `gospread-api` service
2. Click **Logs** tab
3. Try creating an Audio Space from the frontend
4. Watch for:

   **Success indicators**:
   ```
   POST /api/v1/audio-spaces/token/ HTTP/1.1" 200
   ```

   **Failure indicators**:
   ```
   Could not create LiveKit room audio-space-xxxxx
   ServerError(code=unknown, message=, status=401)
   POST /api/v1/audio-spaces/token/ HTTP/1.1" 502
   ```

---

## 🆘 If Still Not Working

### Try #1: Regenerate Credentials
1. LiveKit Cloud → Settings → Keys
2. Click "Create New Key" or "Regenerate"
3. Use the brand new credentials in Render

### Try #2: Create New LiveKit Project
1. LiveKit Cloud → Create New Project
2. Name it (e.g., "Gospread-Production")
3. Get credentials from new project
4. Update Render with new project's credentials

### Try #3: Check Environment Variable Loading
Add temporary debug logging to verify what backend sees:

Edit `backend/api/views.py` line 128 (in `_run_livekit_room_call`):
```python
async def call():
    livekit_url = getattr(settings, "LIVEKIT_URL", "")
    api_key = getattr(settings, "LIVEKIT_API_KEY", "")
    api_secret = getattr(settings, "LIVEKIT_API_SECRET", "")
    
    # Temporary debug logging
    print(f"🔍 DEBUG: LIVEKIT_URL={livekit_url}")
    print(f"🔍 DEBUG: API_KEY={api_key[:8]}... (length: {len(api_key)})")
    print(f"🔍 DEBUG: API_SECRET={api_secret[:8]}... (length: {len(api_secret)})")
    
    if not _livekit_is_configured():
        raise RuntimeError("LiveKit credentials are missing or contain placeholder values.")
    # ... rest of function
```

Deploy and check logs to see what values the backend actually has.

**Remove this debug logging after verification!**

---

## 📋 Checklist

Before asking for more help, verify:

- [ ] I went to LiveKit Cloud and copied fresh credentials
- [ ] I pasted them into Render environment (gospread-api service)
- [ ] I clicked "Show" button in Render to verify no extra characters
- [ ] No quotes around the values
- [ ] No spaces or line breaks
- [ ] API Key starts with `API`
- [ ] URL starts with `wss://`
- [ ] All three variables are from the SAME LiveKit project
- [ ] Render service restarted after updating env vars
- [ ] I checked Render logs after trying to create Audio Space
- [ ] Logs still show 401 error (if yes → credentials still wrong)
- [ ] Logs show 200 OK (if yes → credentials fixed!)

---

## 🎯 Bottom Line

**All the issues you're seeing stem from ONE root problem**: Invalid LiveKit credentials in Render.

Fix the 401 error by updating the credentials, and everything else will work:
- ✅ Audio Spaces will create successfully
- ✅ Recording will find audio tracks
- ✅ Ending will work properly
- ✅ Real-time features will function

**The code changes I made earlier are helpful but won't fix anything until the 401 error is resolved.**
