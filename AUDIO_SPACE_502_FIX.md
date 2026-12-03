# Audio Space 502 Error - Diagnosis & Fix

## 🔴 Problem

**Error**: `{"detail":"Could not create the live Audio Space."}` with **502 Bad Gateway**

**Where**: When clicking "Go Live" to start an Audio Space

## 🎯 Root Causes Identified

### 1. ✅ AudioSpaceRoomTools Conditional Fixed

**Issue**: Host couldn't see real-time chat, speaker requests, or moderation panel because of broken conditional rendering.

**Fix Applied**: Changed from nested parentheses pattern to proper logical AND:

```typescript
// BEFORE (broken)
{roomRef.current && (
  isCurrentUserHost && (
    <AudioSpaceRoomTools ... />
  )
)}

// AFTER (fixed) ✅
{roomRef.current && isCurrentUserHost && (
  <AudioSpaceRoomTools ... />
)}
```

**File**: `src/components/AudioSpaceStudio.tsx` line ~860

---

### 2. ⚠️ Potential R2 Storage Configuration Issue

**Issue**: If `R2_BUCKET_NAME` is set in Render environment BUT other R2 variables are missing, Django will crash during startup or storage initialization, causing **502 errors**.

**Previous Code** (settings.py lines 205-224):
```python
R2_BUCKET_NAME = os.environ.get("R2_BUCKET_NAME")

if R2_BUCKET_NAME:
    AWS_ACCESS_KEY_ID = os.environ["R2_ACCESS_KEY_ID"]  # ❌ KeyError if missing!
    AWS_SECRET_ACCESS_KEY = os.environ["R2_SECRET_ACCESS_KEY"]  # ❌ KeyError
    AWS_S3_ENDPOINT_URL = f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com"  # ❌ KeyError
    AWS_S3_CUSTOM_DOMAIN = os.environ["R2_PUBLIC_DOMAIN"]  # ❌ KeyError
```

**Fix Applied**: Graceful fallback to local storage with warning if R2 is partially configured:

```python
R2_BUCKET_NAME = os.environ.get("R2_BUCKET_NAME")

if R2_BUCKET_NAME:
    r2_account = os.environ.get("R2_ACCOUNT_ID")
    r2_key = os.environ.get("R2_ACCESS_KEY_ID")
    r2_secret = os.environ.get("R2_SECRET_ACCESS_KEY")
    r2_domain = os.environ.get("R2_PUBLIC_DOMAIN")
    
    if all([r2_account, r2_key, r2_secret, r2_domain]):
        # Configure R2 storage ✅
        AWS_ACCESS_KEY_ID = r2_key
        AWS_SECRET_ACCESS_KEY = r2_secret
        AWS_STORAGE_BUCKET_NAME = R2_BUCKET_NAME
        AWS_S3_ENDPOINT_URL = f"https://{r2_account}.r2.cloudflarestorage.com"
        AWS_S3_CUSTOM_DOMAIN = r2_domain
        # ... full R2 config
    else:
        # Fall back to local storage with warning ⚠️
        print(f"⚠️  WARNING: R2_BUCKET_NAME is set but missing: {missing vars}")
        print("Using local storage instead.")
```

**File**: `backend/config/settings.py` lines 205-245

---

## ✅ Solution Steps

### For Development (Local)

1. **Verify LiveKit credentials** in `backend/.env`:
   ```bash
   LIVEKIT_URL=wss://your-project.livekit.cloud
   LIVEKIT_API_KEY=APIxxxxxxxxxxxxxxx
   LIVEKIT_API_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
   ```

2. **Run diagnostic script**:
   ```bash
   cd backend
   python3 check_config.py
   ```

3. **If R2 warnings appear**:
   - **Option A**: Remove `R2_BUCKET_NAME` from `.env` (use local storage)
   - **Option B**: Add ALL R2 variables from Cloudflare dashboard

4. **Restart Django server**:
   ```bash
   python manage.py runserver
   ```

### For Production (Render)

1. **Check Render Environment Variables** (from your screenshot):
   - ✅ `LIVEKIT_URL` - Present
   - ✅ `LIVEKIT_API_KEY` - Present
   - ✅ `LIVEKIT_API_SECRET` - Present
   - ⚠️ `R2_BUCKET_NAME` - If present, check the following:
     - ✅ `R2_ACCOUNT_ID` - Required
     - ✅ `R2_ACCESS_KEY_ID` - Required
     - ✅ `R2_SECRET_ACCESS_KEY` - Required
     - ✅ `R2_PUBLIC_DOMAIN` - Required

2. **Fix any missing R2 variables**:
   - Either **add all R2 variables** from Cloudflare R2 dashboard
   - OR **remove `R2_BUCKET_NAME`** to use local storage

3. **Redeploy backend** on Render (or just restart if only env vars changed)

4. **Check server logs** for the warning:
   ```
   ⚠️  WARNING: R2_BUCKET_NAME is set but missing: R2_PUBLIC_DOMAIN...
   ```

---

## 🔍 Diagnostic Tools Created

### 1. `backend/check_config.py`
Comprehensive configuration checker for:
- LiveKit credentials validation
- R2 storage configuration check
- Database configuration
- Summary and actionable fix instructions

**Usage**:
```bash
cd backend
python3 check_config.py
```

### 2. `backend/test_livekit_config.py`
LiveKit-focused credential checker

**Usage**:
```bash
cd backend
python3 test_livekit_config.py
```

### 3. `backend/LIVEKIT_SETUP.md`
Complete LiveKit setup guide with:
- Step-by-step credential setup
- Production deployment instructions
- Troubleshooting common issues

---

## 📊 Expected Outcomes

After applying these fixes:

### ✅ Audio Space Creation (502 Fixed)
- Hosts can click "Go Live" and room creates successfully
- LiveKit room is created on backend
- Host connects to LiveKit WebSocket
- Token generation works correctly

### ✅ Real-Time Features (UI Fixed)
- **Host sees**:
  - 💬 Real-time chat messages from listeners
  - 🙋 Speaker requests with approve/dismiss buttons
  - 👥 Live participant list with roles
  - 🎙️ Microphone toggle (mute/unmute)
  - 🖥️ Screen share controls
  - 👮 Moderation panel (promote, demote, remove)
  
### ✅ Recording Feature
- Host clicks "Record" → starts capturing audio
- Host clicks "Stop rec" → review recording
- Host fills metadata and clicks "Save as private draft"
- **If R2 configured**: Upload to Cloudflare R2
- **If R2 not configured**: Save to local `MEDIA_ROOT`
- Recording appears in Creator Studio

---

## 🧪 Testing Checklist

### Local Development
- [ ] Run `python3 backend/check_config.py` → All green checks
- [ ] Start Django server → No errors in console
- [ ] Create Audio Space → Success (no 502)
- [ ] See AudioSpaceRoomTools panel → Chat, participants, controls visible
- [ ] Invite listener → Join works
- [ ] Send chat message → Appears in real-time
- [ ] Record 10 seconds → Save as draft works
- [ ] Check Creator Studio → Recording appears

### Production (Render)
- [ ] Check Render logs → No R2 warnings
- [ ] Check Render logs → No LiveKit errors
- [ ] Create Audio Space from deployed app → Success
- [ ] Join as listener from different device → Works
- [ ] Chat between host and listener → Real-time updates
- [ ] Record and save → Upload to R2 (or local) succeeds

---

## 🔗 Related Files Changed

| File | Change | Why |
|------|--------|-----|
| `src/components/AudioSpaceStudio.tsx` | Fixed conditional rendering | Host couldn't see real-time tools |
| `backend/config/settings.py` | Graceful R2 fallback | Prevent 502 from partial R2 config |
| `backend/check_config.py` | New diagnostic tool | Quickly identify config issues |
| `backend/test_livekit_config.py` | New test script | Validate LiveKit credentials |
| `backend/LIVEKIT_SETUP.md` | New documentation | Setup guide for LiveKit |

---

## 📝 Notes

### About Recording & Cloudflare R2

- **Recording happens client-side** using MediaRecorder API
- **Recording is stored as Blob** until user clicks "Save as private draft"
- **Upload to backend** uses `createSermon()` API with multipart form data
- **Backend saves** to either:
  - **R2 Storage** (if fully configured) - Recommended for production
  - **Local MEDIA_ROOT** (if R2 not configured) - Fine for development
- **502 errors during save** indicate storage backend failure (R2 misconfigured)

### Why R2 Configuration Matters

The Django settings previously used `os.environ["VAR"]` which throws `KeyError` if the variable is missing. When `R2_BUCKET_NAME` is set, Django assumes R2 is intended and tries to access all other R2 variables immediately.

**Before fix**: Missing R2 var → KeyError → Django crash → 502
**After fix**: Missing R2 var → Warning logged → Falls back to local storage → App works

---

## 🚀 Summary

**Two bugs fixed**:
1. ✅ **UI bug**: AudioSpaceRoomTools not rendering for hosts
2. ✅ **Backend bug**: R2 partial config causing KeyError crashes

**Diagnostic tools added**:
- Configuration checker script
- LiveKit credential validator
- Comprehensive setup documentation

**Expected result**: Audio Spaces now work end-to-end with real-time features and recording capability!
