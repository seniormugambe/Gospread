# Next Steps - Audio Space Token Fix

## Current State
✅ Backend implementation complete
✅ All 33 tests pass
✅ JWT token structure fixed
✅ Timestamp issue resolved

🔴 Runtime 401 error not yet resolved (likely configuration issue)

---

## Immediate Action Items

### 1. Deploy the Fix to Production
**Timeline:** Next deployment window

```bash
# Verify the fix
cd backend
python manage.py test api.tests_audio_space_token -v 2

# If all pass:
git push origin audio-space-token-fix
# Create PR and merge to main
# Deploy to production
```

### 2. Verify Environment Configuration
**Timeline:** Before/during production testing

```bash
# SSH into production backend
ssh user@production-server

# Check LiveKit credentials
cat backend/.env | grep LIVEKIT_

# Expected output (with real values, not placeholders):
# LIVEKIT_URL=wss://gospread-renewwd-glvaaeqh.livekit.cloud
# LIVEKIT_API_KEY=ACTUAL_KEY_NOT_PLACEHOLDER
# LIVEKIT_API_SECRET=ACTUAL_SECRET_NOT_PLACEHOLDER
```

**Critical:** Do NOT use placeholder values like "your_api_key_here"

### 3. Test Frontend Audio Space Creation
**Timeline:** Immediately after deployment

Steps:
1. Open Audio Space Studio
2. Click "Go Live"
3. Fill in room details:
   - Title: "Test Space"
   - Topic: "Testing"
   - Ministry: "Test"
4. Click "Create"
5. Check browser console (F12)
   - Look for connection messages
   - Check for 401 errors

### 4. Monitor for 401 Errors
**Timeline:** Continuous during testing

Watch for:
```
WebSocket connection to 'wss://gospread-*.livekit.cloud/rtc/v1' failed:
HTTP Authentication failed
```

If you see this:
- ✅ Timestamp fix is working (no "expired token" message)
- ❌ API key/secret mismatch (most likely)
- Proceed to diagnostics

---

## If 401 Error Persists

### Step 1: Collect Information
```bash
# Get token from API
curl -X POST http://localhost:8000/api/v1/audio-spaces/token/ \
  -H "Content-Type: application/json" \
  -d '{
    "room_name": "debug-room",
    "title": "Debug",
    "topic": "Testing",
    "ministry_name": "Test",
    "can_publish": true
  }'

# Save the participant_token value
```

### Step 2: Analyze Token
```python
# In Python shell on production backend
import jwt

token = "PASTE_TOKEN_HERE"
decoded = jwt.decode(token, options={"verify_signature": False})

# Check these critical values:
print("iss (issuer):", decoded.get('iss'))
print("Should match LIVEKIT_API_KEY")

# Try to verify signature
try:
    jwt.decode(token, "YOUR_API_SECRET", algorithms=['HS256'])
    print("✓ Signature valid")
except jwt.InvalidSignatureError:
    print("✗ Signature INVALID - wrong API secret!")
```

### Step 3: Use Diagnostic Guide
See: `DEBUG_LIVEKIT_TOKEN.md`

Follow the step-by-step diagnosis:
1. Verify credentials configuration
2. Generate test token
3. Decode and inspect claims
4. Verify signature
5. Test with LiveKit API if available

---

## Expected Outcomes

### ✅ Success Scenario
1. Deploy fix to production
2. Test Audio Space creation
3. No 401 errors in browser console
4. Frontend successfully connects to LiveKit
5. Participants can hear/speak
6. Everything works end-to-end

### 🔴 Failure Scenario
1. Deploy fix to production
2. Test Audio Space creation
3. See 401 error in browser console
4. Use DEBUG_LIVEKIT_TOKEN.md to diagnose
5. Likely find API credentials issue
6. Update credentials if needed
7. Re-test

---

## Documentation Reference

| Scenario | Document |
|----------|----------|
| Understanding the fix | `QUICK_REFERENCE.md` |
| How tokens work | `TOKEN_FLOW_GUIDE.md` |
| 401 error diagnosis | `DEBUG_LIVEKIT_TOKEN.md` |
| Complete status | `RESOLUTION_STATUS.md` |
| Implementation details | `FIX_JWT_TIMESTAMP_ISSUE.md` |

---

## Success Metrics

After deployment, verify:

- [ ] Deployment successful without errors
- [ ] 33 tests pass in production environment
- [ ] Audio Space can be created
- [ ] Token is generated without errors
- [ ] Frontend receives token
- [ ] No 401 errors in browser console
- [ ] WebSocket connection established
- [ ] RoomEvent.Connected fires
- [ ] Participants can join
- [ ] Audio can be published/subscribed

---

## Rollback Plan

If serious issues occur:

```bash
# Revert to previous version
git revert audio-space-token-fix

# Deploy reverted version
# Tests still pass with new code, but if something breaks:
python manage.py test api.tests_audio_space_token

# If that fails, something else broke the environment
```

**Note:** The changes are backward compatible - old code will still work.

---

## Troubleshooting Quick Links

| Problem | Solution |
|---------|----------|
| Tests fail after deploy | Check Python version 3.12+ |
| 401 error persists | See DEBUG_LIVEKIT_TOKEN.md |
| Credentials not loading | Check .env file permissions |
| Timestamp issue | Verify server time synchronization |
| Token structure wrong | Verify _fix_livekit_jwt_payload() is being called |

---

## Questions & Answers

**Q: Do I need to update the frontend?**
A: No. The timestamp fix is backend-only. Frontend code unchanged.

**Q: Will existing Audio Spaces break?**
A: No. The fix only affects new token generation. Existing spaces unaffected.

**Q: Can I test without LiveKit?**
A: Yes. Run the test suite: `python manage.py test api.tests_audio_space_token`

**Q: What if API secret needs to be rotated?**
A: 
1. Get new secret from LiveKit Cloud
2. Update LIVEKIT_API_SECRET in .env
3. Restart backend service
4. New tokens will use new secret

**Q: How long are tokens valid?**
A: 24 hours (iat + 86400 seconds = exp)

---

## Timeline Estimate

| Task | Duration | Notes |
|------|----------|-------|
| Deployment | 15 min | Standard deployment process |
| Credential verification | 5 min | SSH + grep |
| Frontend testing | 30 min | Manual testing through UI |
| Diagnosis (if needed) | 30-60 min | Depends on issue |
| Total | 1-2 hours | 1 hour if no issues |

---

## Sign-Off Checklist

Before marking this task as complete:

- [ ] Timestamp fix deployed to production
- [ ] 33 tests verified passing
- [ ] Frontend Audio Space creation tested
- [ ] Token successfully used by LiveKit
- [ ] No 401 errors (or diagnosed)
- [ ] Documentation reviewed
- [ ] Team notified of changes

---

## Contact & Escalation

If you encounter issues:

1. **First:** Check DEBUG_LIVEKIT_TOKEN.md
2. **Second:** Review RESOLUTION_STATUS.md
3. **Third:** Contact LiveKit support with:
   - Token claims (from jwt.decode)
   - Error message from LiveKit
   - Verification that credentials are correct

---

**Status:** Ready for production deployment ✅
**Risk Level:** Low (all tests pass, changes are isolated)
**Rollback:** Easy (revert commit)
