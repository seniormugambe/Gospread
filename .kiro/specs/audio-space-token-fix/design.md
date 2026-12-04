# Audio Space Token Generation Bugfix Design

## Overview

The Audio Space feature allows users to create live voice rooms where hosts and listeners can connect in real-time via LiveKit. When a host creates a new Audio Space, the backend successfully creates the room record in the database and provisions the LiveKit room on the LiveKit server. However, the JWT token returned from the token generation endpoint is invalid or malformed, causing the LiveKit client to reject it with authentication errors.

The fix ensures that the token generation process creates properly-formatted, valid JWT tokens signed with the correct credentials and containing all required claims and grants so the frontend can establish a successful WebSocket connection to the LiveKit room.

## Glossary

- **Bug_Condition (C)**: The token is generated but invalid - it lacks required JWT fields, has incorrect encoding, or is not properly signed with the LiveKit API secret
- **Property (P)**: The token should be a valid JWT that the LiveKit client accepts and uses to establish a room connection
- **Preservation**: Mouse clicks, guest identities, publishing permissions, database storage, and LiveKit room creation should all continue working as before
- **AccessToken**: The object from `livekit.api` that constructs JWT tokens with identity, name, TTL, and grants
- **to_jwt()**: The method that serializes the AccessToken into a JWT string - must produce a valid, properly-signed token
- **VideoGrants**: LiveKit's permission structure specifying which capabilities (room_join, can_publish, can_subscribe, etc.) a token allows

## Bug Details

### Bug Condition

The bug manifests when a frontend application calls the backend endpoint `POST /api/v1/audio-spaces/token/` to request a JWT token for connecting to a LiveKit room. The backend constructs an `AccessToken` object, adds identity, display name, TTL, and VideoGrants, then calls `to_jwt()` to serialize it into a JWT string. The returned token is invalid because either:

1. The token lacks required JWT fields (header, payload, signature) or has incorrect encoding
2. The token is not properly signed with the LiveKit API secret, causing the LiveKit server to reject it on validation
3. The token structure is missing or has malformed claims required by LiveKit's validation logic
4. The serialization method produces a token that is not a valid JWT format

**Formal Specification:**

```
FUNCTION isBugCondition(input)
  INPUT: input is a request to POST /api/v1/audio-spaces/token/
  OUTPUT: boolean
  
  RETURN tokenData := backend response with 'participant_token' field
         AND tokenData.participant_token is a string
         AND LiveKitClient.validate(tokenData.participant_token) = FALSE
         AND LiveKitServer.accept_connection(tokenData.participant_token) fails with 401 or token format error
         AND backend logs show no exception during token.to_jwt() call
END FUNCTION
```

### Examples

**Example 1: Host Creates Space - Token Invalid**
- Host clicks "Go Live"
- Frontend calls `createAudioSpaceToken(room_name, can_publish=true)`
- Backend creates AudioSpace record ✓
- Backend creates LiveKit room ✓
- Backend constructs AccessToken with identity, name, TTL, and VideoGrants ✓
- Backend calls `token.to_jwt()` and returns response ✓
- Frontend receives `participant_token` field with token string ✓
- Frontend passes token to `room.connect(server_url, participant_token)` 
- **LiveKit client rejects token** ✗ - Connection fails with authentication error

**Example 2: Listener Joins - Token Invalid**
- Listener opens invite link with `audio_space=room-name` query parameter
- Frontend calls `createAudioSpaceToken(room_name, can_publish=false, guest_identity=...)`
- Backend creates or retrieves existing AudioSpace ✓
- Backend constructs AccessToken with guest identity, name, TTL, and VideoGrants ✓
- Backend calls `token.to_jwt()` and returns response ✓
- Frontend receives token and attempts connection
- **LiveKit client rejects token** ✗ - Connection fails with invalid token format

**Example 3: Token Structure Issue**
- Backend successfully generates token string without exceptions
- Token appears to be in JWT format when inspected: `header.payload.signature`
- Bytes 0-100: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...` (valid base64)
- **But** LiveKit server validation fails - signature mismatch or missing required claims

**Edge Case: Incorrect Serialization**
- `to_jwt()` returns a string that is not a valid JWT (e.g., missing dots, invalid base64)
- Frontend sends invalid string to LiveKit client
- Client rejects before even trying to connect to server

## Expected Behavior

### Preservation Requirements

**Unchanged Behaviors:**
- When a host clicks "Go Live", the Audio Space record MUST be created in the database with title, topic, ministry name, and room_name
- When an AudioSpace is created, a LiveKit room MUST be provisioned on the LiveKit server with empty_timeout=43200 and max_participants=500
- When a guest listener joins, the token MUST use the guest_identity from local storage (not a user identity)
- When an authenticated host requests a token with `can_publish=true`, the token MUST include VideoGrants with `can_publish=True` and `can_publish_sources=[MICROPHONE, CAMERA, SCREEN_SHARE, SCREEN_SHARE_AUDIO]`
- When an unauthenticated listener or guest requests a token with `can_publish=false`, the token MUST include VideoGrants with `can_publish=False`
- When multiple concurrent requests for the same room_name are made, the backend MUST reuse the existing AudioSpace record (no duplicates)
- The `identity` field MUST be set correctly: `user-{user_id}` for authenticated users, or `guest-{random}` for unauthenticated users
- The response MUST include: `server_url`, `participant_token`, `room_name`, `identity`, `role`
- The TTL (time-to-live) MUST be 24 hours (86400 seconds)

**Scope:**
All inputs that do NOT involve token generation (such as ending spaces, managing participants, listing spaces) should be completely unaffected by this fix.

## Hypothesized Root Cause

Based on the bug condition and code analysis, the most likely issues are:

1. **Incorrect JWT Serialization**: The `to_jwt()` method on the AccessToken object may not be generating a properly-encoded JWT. The method might be:
   - Not properly serializing the payload to JSON before base64 encoding
   - Missing the required JWT structure (header.payload.signature format)
   - Not properly signing the token with HMAC-SHA256 using the API secret

2. **API Secret Not Used Correctly**: The AccessToken constructor receives `api_key` and `api_secret`, but:
   - The secret might not be passed to the signing function
   - The signing algorithm might be incorrect (should be HMAC-SHA256)
   - The secret might be corrupted or not loaded from settings correctly (see FIX_LIVEKIT_401.md)

3. **Missing Required Claims**: LiveKit tokens require specific JWT claims:
   - `identity` claim must match the value passed to `with_identity()`
   - `name` claim must be present (from `with_name()`)
   - `grants` claim must contain VideoGrants with `room_join`, `room`, `can_publish`, etc.
   - Standard JWT claims: `iat`, `exp`, `sub`
   - The token might be missing one or more of these claims

4. **Encoding Issues**: The final JWT output might:
   - Have invalid base64 encoding with incorrect padding
   - Have non-URL-safe base64 characters that are incorrectly encoded
   - Have trailing/leading whitespace after serialization
   - Be encoded with the wrong character set (not UTF-8)

5. **LiveKit Library Version Mismatch**: The `livekit` Python library version installed in the backend might:
   - Have a bug in the `to_jwt()` method in this specific version
   - Have different behavior between versions (old vs new)
   - Not be the same version that the frontend's livekit-client library expects

6. **AccessToken Not Chained Correctly**: The method chaining might have issues:
   - `with_identity()`, `with_name()`, `with_ttl()`, `with_grants()` might not properly return self
   - State might not be preserved across chain calls
   - The final object passed to `to_jwt()` might have incomplete state

## Correctness Properties

Property 1: Bug Condition - Valid JWT Token Generation

_For any_ request to generate an Audio Space token where the LiveKit API credentials are correctly configured, the fixed `to_jwt()` method SHALL generate a valid JWT token that:
- Has correct base64url-encoded header, payload, and signature separated by dots
- Is properly signed with HMAC-SHA256 using the LiveKit API secret
- Contains all required claims: identity, name, grants (with room, can_publish, can_subscribe, room_join)
- Includes standard JWT claims: iat, exp, sub
- Is accepted by the LiveKit server and does not result in 401/token format errors
- Allows the frontend to successfully call room.connect(server_url, participant_token) without authentication failures

**Validates: Requirements 2.1, 2.2, 2.3**

Property 2: Preservation - Unchanged Behavior for Non-Token Operations

_For any_ input that does NOT involve token generation (such as ending spaces, listing spaces, managing participants), the fixed code SHALL produce exactly the same behavior as the original code, preserving:
- Audio Space record creation with metadata (title, topic, ministry_name)
- LiveKit room provisioning on the platform
- Guest identity handling and local storage persistence
- Publish permission assignment based on host/speaker/cohost roles
- Database record reuse for concurrent requests to the same room
- Response structure with server_url, room_name, identity, role fields

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**

## Fix Implementation

### Changes Required

Assuming our root cause analysis is correct, the fix requires:

**File**: `backend/api/views.py`

**Function**: `AudioSpaceTokenView.post()`

**Specific Changes**:

1. **Import or Verify Token Signing**: Ensure the AccessToken is imported correctly and the `to_jwt()` method is available
   - Verify import: `from livekit import api as livekit_api`
   - Check that `livekit_api.AccessToken` is the correct class with `to_jwt()` method
   - If using different LiveKit library version, ensure compatibility

2. **Verify Token Constructor Signature**: Ensure AccessToken is initialized with both api_key and api_secret in correct order
   - Current: `livekit_api.AccessToken(api_key, api_secret)`
   - Verify this matches the library's constructor signature
   - If constructor order is wrong, swap parameters

3. **Verify Method Chaining**: Ensure each builder method correctly returns self for chaining
   - Methods should be: `with_identity()`, `with_name()`, `with_ttl()`, `with_grants()`
   - Each must return the same AccessToken instance
   - All must be called in sequence before `to_jwt()`

4. **Call to_jwt() Correctly**: Ensure the token serialization method is called correctly
   - Current: `token.to_jwt()`
   - Verify this returns a string (not bytes)
   - If it returns bytes, decode: `token.to_jwt().decode('utf-8')`
   - Add error handling in case the method raises an exception

5. **Verify VideoGrants Structure**: Ensure VideoGrants are created with all required fields
   - Must include: `room_join=True`, `room=room_name`, `can_publish=can_publish`, `can_subscribe=True`
   - Should include: `can_publish_data=True`, `can_publish_sources=publish_sources`
   - Verify VideoGrants object is correctly passed to `with_grants()`

6. **Handle Edge Cases**: Add validation and error handling
   - If `to_jwt()` raises an exception, catch it and return an error response
   - Log the token generation process for debugging (without logging the token itself for security)
   - Verify that api_key, api_secret, and room_name are not None before using

### Implementation Pseudocode

```
FUNCTION post(request)
  INPUT: request with room_name, can_publish, optional metadata
  
  // Existing validation code...
  
  TRY
    // Create VideoGrants with all required permissions
    publish_sources := []
    IF can_publish THEN
      publish_sources := [MICROPHONE, CAMERA, SCREEN_SHARE, SCREEN_SHARE_AUDIO]
    END IF
    
    grants := VideoGrants(
      room_join=True,
      room=room_name,
      can_publish=can_publish,
      can_publish_data=True,
      can_subscribe=True,
      can_publish_sources=publish_sources
    )
    
    // Create token with all required claims
    token := AccessToken(api_key, api_secret)
      .with_identity(identity)
      .with_name(display_name)
      .with_ttl(timedelta(hours=24))
      .with_grants(grants)
    
    // Serialize to JWT string
    token_string := token.to_jwt()
    IF token_string is bytes THEN
      token_string := token_string.decode('utf-8')
    END IF
    
    // Verify token is valid before returning
    IF NOT is_valid_jwt(token_string) THEN
      log_error("Generated invalid JWT token")
      RETURN error_response(503, "Token generation failed")
    END IF
    
    RETURN success_response({
      server_url: browser_url,
      participant_token: token_string,
      room_name: room_name,
      identity: identity,
      role: role
    })
  
  CATCH exception AS e
    log_error("Token generation exception: " + str(e))
    RETURN error_response(502, "Could not generate access token")
  END TRY
END FUNCTION
```

## Testing Strategy

### Validation Approach

The testing strategy follows a two-phase approach: first, surface counterexamples that demonstrate the bug on unfixed code by attempting token validation, then verify the fix works correctly and preserves existing behavior.

### Exploratory Bug Condition Checking

**Goal**: Surface counterexamples that demonstrate the token is invalid BEFORE implementing the fix. Confirm or refute the root cause analysis.

**Test Plan**: Write unit tests that:
1. Mock the LiveKit AccessToken and to_jwt() method
2. Call the AudioSpaceTokenView with valid input
3. Capture the returned token string
4. Validate the token structure (must have header.payload.signature format)
5. Decode and verify JWT claims (identity, name, grants)
6. Attempt to validate the signature with the API secret
7. Assert that the token is a valid JWT with all required claims

**Test Cases**:

1. **Host Token Generation - Valid JWT Structure**: Create a space as authenticated host, verify returned token is valid base64url-encoded JWT with three parts separated by dots
   - Input: authenticated user, can_publish=true, room_name="audio-space-xxx"
   - Expected: participant_token matches regex `^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$`
   - Will fail on unfixed code if to_jwt() is not generating valid JWT

2. **Host Token Claims - Publishing Grants**: Decode the token payload and verify VideoGrants for host
   - Input: authenticated host with can_publish=true
   - Expected: token.grants.can_publish = true, token.grants.room_join = true, token.grants.room = room_name
   - Will fail on unfixed code if grants are not properly encoded in token

3. **Guest Token Generation - Valid Identity**: Create a space as guest listener, verify token uses guest_identity not user_id
   - Input: unauthenticated user, can_publish=false, guest_identity="guest-xyz123"
   - Expected: token.identity = "guest-xyz123" (not "user-...")
   - Will fail on unfixed code if to_jwt() does not include identity claim

4. **Speaker Role Grants**: Create token for participant with SPEAKER role, verify can_publish=true in grants
   - Input: member user with SPEAKER role in existing space, can_publish=true
   - Expected: token.grants.can_publish = true, token.grants.can_publish_sources includes MICROPHONE
   - Will fail on unfixed code if roles are not reflected in token grants

5. **Token TTL - 24 Hours**: Decode token and verify exp claim is 24 hours in future
   - Input: any valid token request
   - Expected: token.exp - token.iat = 86400 (24 hours in seconds)
   - Will fail on unfixed code if TTL is not properly set

6. **Edge Case - Missing API Secret**: If API secret is None or empty, token generation should fail gracefully
   - Input: request with LIVEKIT_API_SECRET=""
   - Expected: 503 response with livekit_credentials_missing code
   - Current code may still try to generate invalid token

**Expected Counterexamples (Bugs to Find)**:

If the bug exists, these tests should demonstrate:
- Token returned is not in valid JWT format (missing dots or invalid encoding)
- Signature validation fails when checked with API secret
- Claims are missing or corrupted in token payload (identity, name, grants)
- to_jwt() raises exception due to incorrect method signature
- Token is bytes instead of string (not decoded)

### Fix Checking

**Goal**: Verify that for all inputs where the bug condition holds, the fixed function produces a valid JWT token.

**Pseudocode:**
```
FOR ALL input WHERE isBugCondition(input) DO
  token_response := AudioSpaceTokenView.post(input)
  token_string := token_response['participant_token']
  ASSERT is_valid_jwt_format(token_string)
  ASSERT can_verify_signature(token_string, api_secret)
  ASSERT has_all_required_claims(token_string, ['identity', 'name', 'grants', 'iat', 'exp'])
  ASSERT LiveKitClient.connect_would_succeed(token_string, server_url, room_name)
END FOR
```

### Preservation Checking

**Goal**: Verify that for all inputs where the bug condition does NOT hold (Audio Space operations that don't involve token generation), the fixed code produces the same result as the original.

**Pseudocode:**
```
FOR ALL input WHERE NOT isBugCondition(input) DO
  ASSERT originalFunction(input) = fixedFunction(input)
END FOR
```

**Testing Approach**: Property-based testing is recommended for preservation checking because:
- It generates many test cases automatically across the input domain
- It catches edge cases that manual unit tests might miss
- It provides strong guarantees that behavior is unchanged for database operations

**Test Plan**: 
- Observe Audio Space creation behavior on unfixed code first
- Observe participant role behavior on unfixed code
- Write property-based tests to verify these continue working identically after fix

**Test Cases**:

1. **Audio Space Creation Preservation**: When token is requested for new space, verify AudioSpace record is created identically
   - Verify: room_name, title, topic, ministry_name, host_id, is_live=true in database
   - Verify: same behavior before and after fix

2. **LiveKit Room Creation Preservation**: When token is requested for new space, verify LiveKit room is created on platform
   - Verify: _run_livekit_room_call is called with CreateRoomRequest
   - Verify: empty_timeout=43200, max_participants=500 parameters unchanged

3. **Guest Identity Persistence**: When token is requested with guest_identity, verify identity is used in token
   - Verify: identity in response matches guest_identity parameter
   - Verify: local storage persistence behavior unchanged

4. **Publishing Permission Preservation**: When host requests token with can_publish=true, verify VideoGrants.can_publish=true
   - Verify: speaker role gets publishing rights
   - Verify: listener role does not get publishing rights
   - Verify: same behavior before and after fix

5. **Response Structure Preservation**: Verify response has all required fields
   - Verify: server_url, participant_token, room_name, identity, role all present
   - Verify: response format matches frontend expectations

6. **Concurrent Request Handling**: Verify multiple concurrent requests for same room don't create duplicates
   - Verify: same AudioSpace record retrieved (not new one created)
   - Verify: no race conditions in database

### Unit Tests

- Test token generation for host with can_publish=true - verify token claims
- Test token generation for listener with can_publish=false - verify token claims
- Test token generation for guest identity - verify guest_identity is used, not user_id
- Test token generation with SPEAKER role - verify can_publish=true in grants
- Test token generation for different VideoGrants scenarios
- Test error handling when API credentials are missing
- Test error handling when to_jwt() raises exception
- Test token TTL is exactly 24 hours

### Property-Based Tests

- Generate random room names and verify token generation succeeds for all valid inputs
- Generate random user identities and verify identity is correctly preserved in token
- Generate random guest identities and verify guest identity format is maintained
- Generate random can_publish boolean values and verify corresponding grants
- Generate random participant roles and verify role-based permissions in token

### Integration Tests

- Test end-to-end flow: create Audio Space -> host gets token -> host connects to LiveKit
- Test end-to-end flow: guest joins existing space -> gets token -> connects to LiveKit
- Test full flow with multiple participants connecting simultaneously
- Test that invalid tokens are rejected by LiveKit server
- Test that valid tokens allow room.connect() to succeed without authentication errors
