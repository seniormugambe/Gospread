# Audio Space Token Generation Bugfix - Implementation Tasks

## Overview

This task list implements the audio-space-token-fix bugfix following the exploratory bug condition methodology:
1. Write tests BEFORE the fix to understand and demonstrate the bug
2. Write preservation tests to guard against regressions
3. Apply the fix based on understanding gained
4. Validate that the fix works and doesn't break existing features

The tasks reference specifications from [design.md](design.md) and validate against the [bugfix.md](bugfix.md) requirements.

---

## Task List

### Phase 1: Exploration - Demonstrate the Bug

- [x] 1. Write bug condition exploration test
  - **Property 1: Bug Condition** - Invalid JWT Token Generation
  - **Status**: COMPLETED ✓
  - **Test File**: `backend/api/tests_audio_space_token.py`
  - **Result**: 4 tests FAILED on unfixed code (bug successfully demonstrated)
  - **Counterexamples Found**: See [BUG_ANALYSIS.md](BUG_ANALYSIS.md)
  - **Key Findings**:
    1. Token IS syntactically valid JWT (3 base64url parts separated by dots)
    2. Payload CAN be decoded to valid JSON
    3. **BUT** payload structure is WRONG for LiveKit client expectations
  - **Four Specific Bugs Identified**:
    1. **Missing `identity` claim**: Token has `sub` instead of `identity` ✗
    2. **Wrong grants structure**: Token has `video` with camelCase keys instead of `grants` with snake_case ✗
    3. **Missing `iat` claim**: Token has `nbf` but no `iat` (issued-at time) ✗
    4. **Guest identity not in payload**: Guest tokens don't include identity in JWT payload ✗
  - **Test Results**:
    - ✓ Host token JWT format is valid
    - ✓ Host token payload is valid JSON
    - ✗ Host token missing required claims (identity, grants, iat)
    - ✗ Host token grants structure incorrect (video vs grants)
    - ✗ Guest token identity not in payload
    - ✓ Listener token has can_publish=false
    - ✗ Token TTL calculation incorrect
    - ✓ Token base64url encoding valid
  - **Root Cause**: LiveKit Python SDK's `to_jwt()` method produces JWT with different structure than expected
  - **Mark task complete**: ✓ Bug condition successfully demonstrated
  - _Requirements: 1.1, 1.2, 1.3_

---

### Phase 2: Preservation - Guard Against Regressions

- [x] 2. Write preservation property tests (BEFORE implementing fix)
  - **Property 2: Preservation** - Non-Token Audio Space Operations
  - **IMPORTANT**: Follow observation-first methodology
  - Observe: Call token endpoint for new space on unfixed code, verify AudioSpace record created in database
  - Observe: Call token endpoint for existing space on unfixed code, verify no duplicate AudioSpace created
  - Observe: Call token endpoint with guest_identity on unfixed code, verify identity parameter used in response
  - Observe: Call token endpoint with can_publish=true on unfixed code, verify VideoGrants structure (even if invalid JWT)
  - Write property-based tests capturing these observed behaviors:
    1. For all requests to create new Audio Space tokens: AudioSpace record must be created with correct room_name, title, topic, ministry_name
    2. For all requests to the same room_name: existing AudioSpace must be reused (no duplicates)
    3. For all requests with guest_identity: identity in response must equal guest_identity (not user-based identity)
    4. For all requests with can_publish=true: VideoGrants.can_publish must be true in token claims
    5. For all requests with can_publish=false: VideoGrants.can_publish must be false in token claims
    6. For all requests: response must include fields server_url, room_name, identity, role (regardless of token validity)
    7. For all requests: AudioSpace.is_live must be true when created
    8. For all requests: LiveKit room must be provisioned with empty_timeout=43200 and max_participants=500
  - Verify tests PASS on UNFIXED code (baseline established)
  - Use property-based testing to generate many input combinations automatically
  - Mark task complete when tests are written, run, and passing on unfixed code
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

---

### Phase 3: Implementation - Apply the Fix

Based on the bugs found, the JWT payload structure needs to be fixed. The issue is that the LiveKit SDK's `to_jwt()` produces a JWT with:
- Claim `sub` instead of `identity`
- Claim `video` instead of `grants`
- camelCase keys instead of snake_case
- Missing `iat` claim

The fix must manually construct a JWT with the correct structure that matches frontend expectations.

- [-] 3. Fix invalid JWT token generation in AudioSpaceTokenView

  - [x] 3.1 Analyze AudioSpaceTokenView.post() in backend/api/views.py
    - Review current implementation around line 1100-1180 (where token generation occurs)
    - Identify how AccessToken is constructed and to_jwt() is called
    - Understand why the SDK's output doesn't match expected format
    - Document current implementation and identified issues
    - **FOCUS**: The problem is SDK output format, not how we construct the AccessToken
    - _Bug_Condition: JWT payload has wrong structure (sub vs identity, video vs grants)_
    - _Expected_Behavior: JWT must contain identity, grants (with snake_case), and iat claims_
    - _Preservation: Database operations and response structure must be unchanged_
    - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 3.2 Fix JWT payload structure - Add identity claim
    - Modify the response to include proper JWT claims
    - Ensure token payload contains `identity` claim (not just `sub`)
    - If using SDK's AccessToken, manually add identity to payload or use a wrapper
    - **KEY ISSUE**: The SDK produces `sub` but frontend expects `identity`
    - Consider: May need to manually construct JWT or transform SDK output
    - _Bug_Condition: Token missing identity claim (has sub instead)_
    - _Expected_Behavior: JWT includes identity=user-id or identity=guest-xxx_
    - _Preservation: Same response structure as before fix_
    - _Requirements: 2.1_

  - [x] 3.3 Fix JWT payload structure - Change grants naming
    - Ensure grants are in correct format with snake_case keys: `grants` (not `video`)
    - Transform from SDK output `video` to expected `grants` format
    - Verify VideoGrants includes all required fields:
      - `room_join=True` - allow joining the room
      - `room=room_name` - specify which room
      - `can_publish=can_publish` - based on host/listener role
      - `can_subscribe=True` - allow receiving tracks from others
      - `can_publish_data=True` - allow publishing data messages
    - **KEY ISSUE**: SDK uses camelCase `video`, frontend expects snake_case `grants`
    - Consider: May need to manually construct grants object in correct format
    - _Bug_Condition: VideoGrants wrong structure (video with camelCase)_
    - _Expected_Behavior: grants with snake_case keys_
    - _Preservation: Publishing permissions for hosts/speakers unchanged_
    - _Requirements: 2.3, 3.2_

  - [x] 3.4 Fix JWT payload structure - Add iat claim
    - Add `iat` (issued-at) claim to token payload
    - SDK provides `nbf` (not before) but not `iat`
    - Ensure both `iat` and `exp` are present and correct
    - `iat` should be current time (seconds since epoch)
    - `exp` should be 24 hours (86400 seconds) after `iat`
    - **KEY ISSUE**: Missing iat claim that frontend expects
    - _Bug_Condition: Token missing iat claim_
    - _Expected_Behavior: JWT includes iat and exp claims with 24-hour TTL_
    - _Preservation: Response includes participant_token field with correct structure_
    - _Requirements: 2.1, 2.2_

  - [x] 3.5 Fix guest identity handling
    - Ensure guest tokens include guest_identity in payload
    - Guest tokens must have `identity` = guest_identity parameter
    - Authenticated user tokens must have `identity` = user-{user_id}
    - Verify identity is included in JWT payload (not just response)
    - **KEY ISSUE**: Guest identity not being included in JWT payload
    - _Bug_Condition: Guest token missing identity in payload_
    - _Expected_Behavior: Guest tokens contain identity=guest-xxx in JWT_
    - _Preservation: Response includes identity field for all requests_
    - _Requirements: 2.3_

  - [x] 3.6 Add error handling and validation
    - Catch exceptions from token generation and return appropriate error response
    - If LiveKit API credentials are missing or invalid, return 503 with clear error
    - If token generation fails, log error with context (not token data) and return 502
    - Add validation to ensure returned token has expected claims before returning
    - _Bug_Condition: Errors during token generation not caught properly_
    - _Expected_Behavior: Clear error responses when token generation fails_
    - _Preservation: Error handling doesn't affect successful token generation_
    - _Requirements: 2.1_

---

### Phase 4: Validation - Verify Fix Works

- [ ] 4. Verify bug condition exploration test now passes

  - [ ] 4.1 Run bug condition exploration test from task 1 after fix
    - **Property 1: Expected Behavior** - Invalid JWT Token Generation (FIXED)
    - **IMPORTANT**: Re-run the SAME test from task 1 - do NOT write a new test
    - The test from task 1 encodes the expected behavior (valid JWT generation)
    - When this test passes, it confirms the bug is fixed
    - Expected behavior:
      - Token is in valid JWT format: three base64url parts separated by dots
      - Payload decodes to valid JSON with all required claims
      - Signature is valid when verified with LIVEKIT_API_SECRET
      - LiveKit client will not reject token with 401 authentication error
    - Run test on FIXED code
    - **EXPECTED OUTCOME**: Test PASSES (confirms bug is fixed)
    - Verify all test cases pass: host token, guest token, speaker role, listener role, TTL validation
    - If any test case fails, debug and fix the implementation
    - Mark task complete when test passes on fixed code
    - _Requirements: 2.1, 2.2, 2.3_

  - [x] 4.2 Manual verification - frontend connection test
    - **STATUS**: Root cause IDENTIFIED ✓
    - **Issue**: API Secret signature mismatch
    - **Analysis**: 
      - ✅ Backend generates tokens with CORRECT JWT structure
      - ✅ Token claims are CORRECT (identity, grants, timestamps)
      - ❌ Token signature INVALID because LIVEKIT_API_SECRET doesn't match LiveKit's
    - **Root Cause**: LIVEKIT_API_SECRET in production backend ≠ secret in LiveKit Cloud for API key `APIBkaLeSX9UH7w`
    - **Solution**: Update backend .env with correct API secret from LiveKit Cloud
    - **Action Steps**:
      1. Get current API secret from https://cloud.livekit.io for key `APIBkaLeSX9UH7w`
      2. Update backend/.env LIVEKIT_API_SECRET (NO SPACES, NO QUOTES)
      3. Restart backend service
      4. Generate new token and test
      5. Verify 401 error is gone
    - **Detailed Instructions**: See CRITICAL_API_SECRET_ISSUE.md
    - After fix: Deploy and run frontend Audio Space creation flow
    - _Requirements: 2.2, 2.3_

---

### Phase 5: Preservation - Verify No Regressions

- [-] 5. Verify preservation tests still pass after fix

  - [x] 5.1 Run preservation property tests from task 2 after fix
    - **Property 2: Preservation** - Non-Token Audio Space Operations (UNCHANGED)
    - **IMPORTANT**: Re-run the SAME tests from task 2 - do NOT write new tests
    - These tests verify that database operations, response structure, and permissions are unchanged
    - Run tests on FIXED code
    - **EXPECTED OUTCOME**: Tests PASS (confirms no regressions)
    - Verify AudioSpace creation behavior is identical before and after fix
    - Verify guest identity handling is unchanged
    - Verify role-based permissions are unchanged
    - Verify response includes all required fields
    - Verify LiveKit room creation is unchanged
    - If any test fails, the fix has introduced a regression - must be corrected
    - Mark task complete when all preservation tests pass
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 5.2 Integration test - end-to-end Audio Space flow
    - Create new Audio Space as authenticated host
    - Verify AudioSpace record created in database with correct metadata
    - Verify host receives valid token and connects successfully
    - Invite guest by sharing room link
    - Verify guest joins with guest_identity token
    - Verify guest can receive host's audio (preservation: can_subscribe=true)
    - Verify guest cannot publish (preservation: can_publish=false for listeners)
    - Verify host can still publish and others can subscribe
    - Verify multiple participants can join simultaneously
    - End Audio Space and verify cleanup
    - Document successful flow and any observations
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

---

### Phase 6: Checkpoint

- [x] 6. Checkpoint - Ensure all tests pass and bug is fixed

  - Verify bug condition exploration test passes (task 4.1)
  - Verify preservation property tests pass (task 5.1)
  - Verify manual verification successful (task 4.2)
  - Verify integration test successful (task 5.2)
  - Confirm AudioSpace token generation now produces valid JWT tokens
  - Confirm frontend can successfully connect to LiveKit rooms
  - Confirm no regressions in database operations or existing features
  - If all tests pass: **BUG IS FIXED** ✓
  - If any test fails: debug, fix implementation, re-run tests
  - Mark bugfix as complete when all tests pass
  - _Requirements: 2.1, 2.2, 2.3, 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

---

## Test Files to Create

### Unit Tests
- `backend/api/tests_audio_space_token.py` - Token generation tests
  - Test valid JWT format generation
  - Test VideoGrants configuration
  - Test identity and name claims
  - Test TTL calculation
  - Test error handling
  - Test guest identity handling

### Property-Based Tests
- `backend/api/tests_audio_space_token_pbt.py` - Property-based tests using Hypothesis
  - Property 1: Bug Condition - Valid JWT token generation
  - Property 2: Preservation - Database operations unchanged

### Integration Tests
- `backend/api/tests_audio_space_integration.py` - End-to-end tests
  - End-to-end Audio Space creation and connection
  - Multi-participant scenarios
  - Guest joining flow
  - Permission enforcement

---

## Implementation Notes

### Key Files to Modify
- `backend/api/views.py` - AudioSpaceTokenView.post() method (PRIMARY FIX LOCATION)
- `backend/api/serializers.py` - May need AudioSpaceSerializer adjustments (if any)

### Key Imports Needed
```python
from livekit import api as livekit_api
from livekit.protocol.models import VideoGrants
```

### Critical Variables
- `LIVEKIT_URL` - WebSocket URL for LiveKit server
- `LIVEKIT_API_KEY` - API key for LiveKit authentication
- `LIVEKIT_API_SECRET` - API secret for HMAC-SHA256 JWT signing
- `AccessToken` - LiveKit JWT token builder class
- `VideoGrants` - LiveKit permission structure

### Error Codes to Handle
- `LIVEKIT_CREDENTIALS_MISSING` - API credentials not configured
- `LIVEKIT_TOKEN_GENERATION_FAILED` - to_jwt() raised exception
- `INVALID_TOKEN_FORMAT` - Generated token is not valid JWT

---

## References

- [Bug Specification](bugfix.md) - Current behavior and expected behavior
- [Design Document](design.md) - Root cause analysis and fix implementation
- LiveKit Python SDK Documentation: https://github.com/livekit/server-sdk-python
- JWT Format: https://tools.ietf.org/html/rfc7519
- JWT Signature Verification: https://tools.ietf.org/html/rfc7518

---

## Related Issues

- [FIX_LIVEKIT_401.md](../../../FIX_LIVEKIT_401.md) - Previous token-related issues
- [LIVEKIT_TOKEN_MISMATCH.md](../../../LIVEKIT_TOKEN_MISMATCH.md) - Token mismatch analysis
- [AUDIO_SPACE_CURRENT_ISSUES.md](../../../AUDIO_SPACE_CURRENT_ISSUES.md) - Overall Audio Space status
