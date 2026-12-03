# Fix: LiveKit 401 Unauthorized Error

## 🔴 Actual Error from Render Logs

```
Could not create LiveKit room audio-space-5da20c3f-c8ce-4298-8328-99685e7c52af
livekit.api.twirp_client.ServerError: ServerError(code=unknown, message=, status=401)
```

**Line**: `backend/api/views.py:134` in `_run_livekit_room_call()`

## 🎯 Root Cause

**401 Unauthorized** = Your LiveKit API credentials in Render are **INVALID**

This is NOT an R2 storage issue or configuration format issue. The LiveKit server is explicitly rejecting your API Key/Secret combination.

## ✅ Solution: Update Render Environment Variables

### Step 1: Get Fresh Credentials from LiveKit Cloud

1. Go to **https://cloud.livekit.io**
2. Sign in to your account
3. Click on your **project** (or create one if you don't have any)
4. Navigate to **Settings** → **Keys**
5. You'll see your credentials:
   - **API Key** (starts with `API`)
   - **API Secret** (long random string)
   - **WebSocket URL** (looks like `wss://your-project-xyz123.livekit.cloud`)

### Step 2: Update Render Environment Variables

**CRITICAL**: Copy the values EXACTLY - no extra spaces, no line breaks, no quotes

1. Go to **Render Dashboard** → Your `gospread-api` service
2. Click **Environment** tab
3. Click the **Show more** button to reveal hidden variables
4. Find and edit these three variables:

   | Variable | Correct Format | Example |
   |----------|----------------|---------|
   | `LIVEKIT_URL` | `wss://project-name-abc123.livekit.cloud` | NO trailing slash, NO http:// |
   | `LIVEKIT_API_KEY` | `APIxxxxxxxxxxxxxxx` | Starts with `API`, no spaces |
   | `LIVEKIT_API_SECRET` | Long random string | Usually 40+ characters |

### Step 3: Common Copy-Paste Mistakes to Avoid

❌ **WRONG**:
```
LIVEKIT_URL="wss://my-project.livekit.cloud"    # Has quotes
LIVEKIT_API_KEY=APIxxx xxx xxx                  # Has spaces
LIVEKIT_API_SECRET=abc123
                                                 # Has trailing newline
```

✅ **CORRECT**:
```
LIVEKIT_URL=wss://my-project.livekit.cloud
LIVEKIT_API_KEY=APIxxxxxxxxxxxxxxx
LIVEKIT_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### Step 4: Verify in Render

After updating:

1. **Don't add quotes** around the values in Render's environment editor
2. **Click "Show" button** next to each variable to verify no extra characters
3. Look for:
   - Extra spaces at the end
   - Line breaks (`\n`)
   - Quotes (`"` or `'`)
   - Tab characters

### Step 5: Restart Your Service

1. After saving environment variables, Render should auto-deploy
2. OR manually click **Manual Deploy** → **Deploy latest commit**
3. Wait for deployment to complete (watch logs)

### Step 6: Test the Fix

After restart, try creating an Audio Space again. You should see in logs:

✅ **Success**:
```
127.0.0.1 - - [Date] "POST /api/v1/audio-spaces/token/ HTTP/1.1" 200 ...
```

❌ **Still failing** (401):
```
livekit.api.twirp_client.ServerError: ServerError(code=unknown, message=, status=401)
```

If still failing → Your credentials are still wrong. Regenerate new ones from LiveKit Cloud.

---

## 🔍 Diagnostic Commands

### Local Testing

If you want to test locally before deploying to Render:

```bash
cd backend
python3 test_livekit_connection.py
```

This script will:
- Read your `.env` file
- Attempt to connect to LiveKit server
- Show exactly which credential is wrong
- Provide specific error diagnosis

Expected output on **success**:
```
✅ SUCCESS! Connected to LiveKit server
   • Authentication: Valid
   • Active rooms: 0
```

Expected output on **failure** (401):
```
❌ CONNECTION FAILED
   Error: ServerError(code=unknown, message=, status=401)

🔍 DIAGNOSIS: 401 Unauthorized
   This means your API Key or Secret is INVALID
```

---

## 🚨 If Credentials Are Definitely Correct

If you're 100% sure your credentials are correct (you just copied them fresh, tested locally, etc.) but Render still gives 401:

### Possibility 1: Render Environment Not Loaded

Render might not have picked up the new values:

1. Try **hard refresh**: Manual Deploy → Clear build cache → Deploy
2. Check the **logs during startup** for any environment loading errors
3. Add a temporary `print` statement in `views.py` to verify values:

```python
# In _run_livekit_room_call, after line 128:
print(f"DEBUG: LIVEKIT_URL={livekit_url}")
print(f"DEBUG: API_KEY={api_key[:8]}...")  # Only first 8 chars for security
```

### Possibility 2: Wrong LiveKit Project

Your credentials are from **LiveKit Project A** but your app is trying to connect to **LiveKit Project B**'s URL.

**Fix**: Make sure the URL and credentials are from the **same LiveKit project**.

### Possibility 3: LiveKit Cloud Issue

Rarely, LiveKit Cloud itself might have issues:

1. Check https://status.livekit.io
2. Try creating a **new LiveKit project** and use those credentials
3. Test from a different network

---

## 📋 Verification Checklist

Before asking for more help, verify:

- [ ] I copied credentials from LiveKit Cloud (not from memory/notes)
- [ ] I clicked "Show" in Render to verify no extra characters
- [ ] No quotes around values in Render environment
- [ ] No spaces before or after the values
- [ ] No line breaks in the values
- [ ] API Key starts with `API`
- [ ] URL starts with `wss://`
- [ ] All three variables are from the **same LiveKit project**
- [ ] Render service was restarted after updating variables
- [ ] Logs show the new deploy completed successfully

---

## 🎯 Expected Result

After fixing credentials:

1. ✅ Click "Go Live" in Audio Space → Success (no 502)
2. ✅ Render logs show:
   ```
   POST /api/v1/audio-spaces/token/ HTTP/1.1" 200
   ```
3. ✅ LiveKit room is created
4. ✅ Host connects successfully
5. ✅ Listeners can join
6. ✅ Real-time features work (chat, moderation, etc.)

---

## 🆘 Still Not Working?

If you've tried everything and still getting 401:

1. **Regenerate credentials** in LiveKit Cloud:
   - Settings → Keys → "Create New Key"
   - Use the brand new credentials

2. **Create a new LiveKit project**:
   - Sometimes project-level issues exist
   - New project = fresh start

3. **Check Render logs** for the actual values being used:
   - Add temporary debug logging (see "Possibility 1" above)
   - Verify what the backend is actually seeing

4. **Test locally first**:
   - If `test_livekit_connection.py` works locally with the same credentials
   - But Render gives 401 with identical credentials
   - → The issue is how Render is loading environment variables
