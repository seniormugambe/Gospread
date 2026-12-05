# Audio Space Token Flow - Complete Guide

## Overview
This document explains how Audio Space tokens are generated, validated, and used in Gospread.

## Token Generation Flow

```
┌─────────────────────────────────────────────────────────────┐
│ Frontend: User clicks "Go Live"                              │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ↓
┌─────────────────────────────────────────────────────────────┐
│ POST /api/v1/audio-spaces/token/                             │
│ {                                                            │
│   "room_name": "audio-space-123",                            │
│   "title": "Sunday Service",                                 │
│   "topic": "Gospel Message",                                 │
│   "ministry_name": "Church Name",                            │
│   "can_publish": true  // Host can publish                   │
│ }                                                            │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ↓
┌─────────────────────────────────────────────────────────────┐
│ Backend: AudioSpaceTokenView.post()                          │
│ 1. Create or reuse AudioSpace record                         │
│ 2. Generate identity: "user-{user_id}"                       │
│ 3. Create AccessToken using LiveKit SDK                      │
│    - Set identity, name, TTL (24 hours)                      │
│    - Configure VideoGrants (permissions)                     │
│ 4. Call token.to_jwt() → SDK generates JWT                   │
│ 5. Fix JWT payload structure via _fix_livekit_jwt_payload()  │
│ 6. Return response with token                                │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ↓
┌─────────────────────────────────────────────────────────────┐
│ _fix_livekit_jwt_payload() Function                          │
│                                                              │
│ Input: SDK JWT token (incorrect structure)                   │
│ {                                                            │
│   "sub": "user-123",         ← Wrong claim name              │
│   "name": "John Doe",                                        │
│   "video": {                 ← Wrong structure               │
│     "roomJoin": true,        ← camelCase                      │
│     "room": "audio-space-123",                               │
│     "canPublish": true       ← camelCase                      │
│   },                                                         │
│   "iat": ...,                ← Only has nbf, missing iat      │
│   "exp": ...                                                 │
│ }                                                            │
│                                                              │
│ Transformations:                                            │
│ 1. Decode token (don't verify signature yet)                 │
│ 2. Extract identity from "sub" claim                         │
│ 3. Transform "video" → "grants" with snake_case keys         │
│ 4. Add accurate "iat" using time.time()                      │
│ 5. Add "iss" claim (must equal LIVEKIT_API_KEY)              │
│ 6. Re-encode and sign with LIVEKIT_API_SECRET                │
│                                                              │
│ Output: Fixed JWT token (correct structure)                  │
│ {                                                            │
│   "identity": "user-123",    ✓ Correct claim name            │
│   "name": "John Doe",                                        │
│   "grants": {                ✓ Correct structure             │
│     "room_join": true,       ✓ snake_case                    │
│     "room": "audio-space-123",                               │
│     "can_publish": true      ✓ snake_case                    │
│   },                                                         │
│   "iat": 1796379561,         ✓ Issued-at timestamp           │
│   "exp": 1796465961,         ✓ Expires in 24 hours           │
│   "iss": "api-key-123",      ✓ Issuer claim                  │
│   "sub": "user-123"          ✓ Subject claim                 │
│ }                                                            │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ↓
┌─────────────────────────────────────────────────────────────┐
│ Backend Response (200 OK)                                    │
│ {                                                            │
│   "server_url": "wss://gospread-xxx.livekit.cloud",          │
│   "participant_token": "eyJhbGc...",  ← Fixed JWT token      │
│   "room_name": "audio-space-123",                            │
│   "identity": "user-123",                                    │
│   "role": "host"                                             │
│ }                                                            │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ↓
┌─────────────────────────────────────────────────────────────┐
│ Frontend: Store token and connect to LiveKit                 │
│ await room.connect(                                          │
│   "wss://gospread-xxx.livekit.cloud",  ← server_url         │
│   "eyJhbGc..."                         ← participant_token   │
│ )                                                            │
└──────────────────────┬──────────────────────────────────────┘
                       │
                       ↓
┌─────────────────────────────────────────────────────────────┐
│ LiveKit Server: Validate Token                               │
│                                                              │
│ 1. Extract token from WebSocket connection                   │
│ 2. Decode token (don't verify yet)                           │
│ 3. Extract "iss" claim → "api-key-123"                       │
│ 4. Find API secret for this API key                          │
│ 5. Verify signature using HMAC-SHA256                        │
│ 6. Check token expiration (exp > now)                        │
│ 7. Check token not before time (iat <= now)                  │
│ 8. Extract permissions from "grants" claim                   │
│ 9. Create room if needed                                     │
│ 10. Add participant with identity and permissions            │
└──────────────────────┬──────────────────────────────────────┘
                       │
       ┌───────────────┼───────────────┐
       │               │               │
       ↓               ↓               ↓
  ✅ Success      ⚠️ Warning       ❌ Error
  "Connected"    "Renegotiate"    "401 Auth Failed"
```

## Token Claims Reference

### Required Claims
| Claim | Value | Purpose |
|-------|-------|---------|
| `identity` | string | Participant ID in room |
| `name` | string | Display name in room |
| `iss` | string | Issuer (must match LIVEKIT_API_KEY) |
| `sub` | string | Subject (usually same as identity) |
| `iat` | number | Issued-at timestamp |
| `exp` | number | Expiration timestamp |

### Permissions Claims
| Claim | Subfield | Type | Purpose |
|-------|----------|------|---------|
| `grants` | `room_join` | bool | Allow joining room |
| `grants` | `room` | string | Specific room name |
| `grants` | `can_publish` | bool | Allow publishing audio/video |
| `grants` | `can_subscribe` | bool | Allow receiving audio/video |
| `grants` | `can_publish_data` | bool | Allow publishing data messages |

## Common Issues & Solutions

### Issue: 401 Unauthorized from LiveKit

**Root Causes:**
1. API key mismatch - `iss` claim ≠ LIVEKIT_API_KEY
2. API secret mismatch - Token signed with wrong secret
3. Token expired - `exp` < current time
4. Token in future - `iat` > current time
5. Invalid signature - HMAC verification failed

**Debug Steps:**
1. Check token claims: `jwt.decode(token, options={"verify_signature": False})`
2. Verify `iss` matches your API key
3. Verify `exp` > current timestamp
4. Verify signature: `jwt.decode(token, api_secret, algorithms=['HS256'])`
5. Check LiveKit server logs

### Issue: Timestamp Mismatch

**Symptoms:**
- Tests pass but production fails
- Token appears to be in the future or past
- LiveKit rejects token with time-based error

**Solution:**
- Use `time.time()` for UTC timestamps (not `datetime.utcnow()`)
- Ensure server time is synchronized (NTP)
- Verify backend and LiveKit server clocks are within 5 seconds

### Issue: Guest Cannot Join

**Likely Causes:**
1. Guest identity not in JWT payload
2. `can_subscribe` = false
3. Room doesn't exist on LiveKit server
4. Guest token missing permissions

**Solution:**
- Verify token has `identity: "guest-xxx"`
- Verify `can_subscribe: true`
- Verify `room: "room-name"`
- Check LiveKit room exists

## Key Files

| File | Purpose |
|------|---------|
| `backend/api/views.py` | Token generation and fixing |
| `backend/api/tests_audio_space_token.py` | Bug condition tests |
| `backend/api/tests_audio_space_token_preservation.py` | Preservation tests |
| `backend/api/tests_audio_space_integration.py` | Integration tests |
| `src/components/AudioSpaceStudio.tsx` | Frontend token usage |

## Related Documentation

- `FIX_JWT_TIMESTAMP_ISSUE.md` - Timestamp fix details
- `DEBUG_LIVEKIT_TOKEN.md` - Token debugging guide
- `LIVEKIT_401_RESOLUTION_PLAN.md` - 401 error resolution
- `.kiro/specs/audio-space-token-fix/` - Spec files with requirements
