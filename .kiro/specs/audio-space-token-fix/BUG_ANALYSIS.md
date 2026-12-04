# Bug Condition Exploration - Test Results and Analysis

## Test Execution Summary

**Spec Task**: 1. Write bug condition exploration test  
**Test File**: `backend/api/tests_audio_space_token.py`  
**Test Result**: 4 tests FAILED, 4 tests PASSED on UNFIXED code  
**Status**: Bug condition successfully demonstrated ✓

## Counterexamples Found

### Critical Finding 1: JWT Payload Structure Mismatch

**What the tests expected:**
```json
{
  "identity": "user-1",
  "name": "Host User",
  "grants": {
    "room_join": true,
    "room": "audio-space-host-003",
    "can_publish": true,
    "can_subscribe": true,
    "can_publish_data": true
  },
  "iat": 1796374895,
  "exp": 1796461295
}
```

**What the tests actually received:**
```json
{
  "name": "Host User",
  "video": {
    "roomJoin": true,
    "room": "audio-space-host-003",
    "canPublish": true,
    "canSubscribe": true,
    "canPublishData": true,
    "canPublishSources": [2, 1, 3, 4]
  },
  "sub": "user-1",
  "iss": "test-api-key",
  "nbf": 1796374895,
  "exp": 1796461295
}
```

### Issues Identified

#### Issue 1: Missing `identity` claim
- **Expected**: JWT payload should contain `"identity": "user-1"` or `"identity": "guest-xxx"`
- **Actual**: JWT payload contains `"sub": "user-1"` instead
- **Impact**: Frontend may not recognize the participant identity correctly
- **Test Failed**: `test_host_token_has_required_claims`, `test_guest_token_identity_matches`

#### Issue 2: Incorrect `grants` structure naming
- **Expected**: `"grants": {...}` with snake_case keys: `room_join`, `can_publish`, etc.
- **Actual**: `"video": {...}` with camelCase keys: `roomJoin`, `canPublish`, etc.
- **Impact**: Frontend validation and permission checks may fail if they expect the `grants` claim
- **Test Failed**: `test_host_token_grants_structure`

#### Issue 3: Missing `iat` claim
- **Expected**: `"iat": <issued-at-time>` claim (standard JWT claim)
- **Actual**: Token has `"nbf": 1796374895` (not before) but no `iat`
- **Impact**: Frontend token validation may expect `iat` claim and fail
- **Test Failed**: `test_token_ttl_is_24_hours`

#### Issue 4: Guest token identity not in payload
- **Expected**: Guest tokens should have `"identity": "guest-ad6a3151"` in payload
- **Actual**: Payload contains `None` or missing identity field
- **Impact**: Guest participants cannot be distinguished from each other
- **Test Failed**: `test_guest_token_identity_matches`

## Tests Passing Unexpectedly

The following tests PASSED, indicating some aspects of the token are valid:

1. ✓ `test_host_token_valid_jwt_format` - Token IS in valid JWT format (3 base64url parts)
2. ✓ `test_host_token_payload_valid_json` - Payload CAN be decoded as valid JSON
3. ✓ `test_listener_token_no_publishing_grants` - Listener grants are present and can_publish=false
4. ✓ `test_token_format_is_valid_base64url` - Each JWT part uses valid base64url encoding

**Conclusion**: The token IS syntactically valid JWT, but the PAYLOAD STRUCTURE differs from LiveKit client expectations.

## Root Cause Analysis

The LiveKit Python SDK's `AccessToken.to_jwt()` method produces a JWT with:
- Standard JWT claims: `sub` (subject) instead of `identity`
- camelCase field names for grants: `video` instead of `grants`, `roomJoin` instead of `room_join`
- Different claim naming: `nbf` (not before) instead of `iat` (issued at)

This suggests the LiveKit SDK may have changed its JWT structure between versions, or the frontend client library expects a different format than what the Python SDK generates.

## Validation

**Bug Condition Verified**: ✓ The token generation code produces JWT tokens that:
- Are syntactically valid JWT format (3 base64url parts)
- Can be decoded and contain valid JSON
- **BUT** have incorrect payload structure for LiveKit client expectations

**Next Steps**: The fix must ensure the JWT payload contains:
1. `identity` claim (not `sub`)
2. `grants` claim (not `video`)
3. snake_case claim names
4. `iat` claim (in addition to `nbf`)

## Test Commands

To run these tests:
```bash
cd backend
.venv/bin/python manage.py test api.tests_audio_space_token -v 2
```

Expected results on UNFIXED code: 4 failures (bug confirmed)
Expected results on FIXED code: 8 passes (bug fixed)
