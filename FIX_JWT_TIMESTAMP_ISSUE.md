# JWT Timestamp Issue Fix

## Problem
The Audio Space token generation was using `datetime.utcnow()` which is deprecated and was causing potential timing issues. This can lead to:
- Tokens with incorrect `iat` (issued-at) claim
- Inconsistent time calculations across different parts of the code
- Potential server clock synchronization issues

## Root Cause
In `backend/api/views.py`, the `_fix_livekit_jwt_payload()` function was using:
```python
iat_time = int(datetime.utcnow().timestamp())
```

This method:
1. Is deprecated in Python 3.12+
2. Can return values different from `time.time()` on systems with timezone misconfigurations
3. Created a 11,000+ second (~3 hour) discrepancy in test execution on this system

## Solution
Changed to use the standard UNIX timestamp function:
```python
iat_time = int(time.time())
```

This ensures:
1. Consistent, accurate UTC timestamps
2. Compatibility with UNIX-based systems and LiveKit server validation
3. Proper time window calculations in tests

## Files Modified

### `backend/api/views.py`
- Line 145: Changed from `int(datetime.utcnow().timestamp())` to `int(time.time())`
- Impact: JWT tokens now have accurate `iat` claims

### `backend/api/tests_audio_space_token.py`
- Line 1: Added `import time` to imports
- Line 329: Changed from `datetime.utcnow().timestamp()` to `time.time()` for `before_time`
- Line 357: Changed from `datetime.utcnow().timestamp()` to `time.time()` for `after_time`
- Impact: Tests now use consistent time reference as the backend

## Test Results

### Before Fix
- 1 test failed: `test_token_ttl_is_24_hours`
- Error: Time window mismatch due to `datetime.utcnow()` inconsistency

### After Fix
✅ **All 33 tests PASS:**
- 8/8 bug condition exploration tests ✓
- 17/17 preservation property tests ✓
- 8/8 end-to-end integration tests ✓

## Validation
The fix ensures that:
1. Token `iat` claims are generated with accurate current time
2. Token `exp` claims are exactly 24 hours in the future
3. LiveKit server can validate token timestamps correctly
4. Frontend connection can be authenticated without time-related 401 errors

## Deployment Note
This fix addresses potential runtime 401 errors that may occur when:
- Backend server and LiveKit server have clock skew
- Tokens are generated with incorrect `iat` values
- Browser receives expired or future-dated tokens

Deploy this fix to resolve the "HTTP Authentication failed; no valid credentials available" errors seen in the browser console.
