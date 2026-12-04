# Audio Space Token Generation Bugfix

## Introduction

When creating an Audio Space, the backend successfully creates the space in the database and LiveKit confirms the room exists. However, the frontend UI shows connection errors when attempting to use the token returned from the backend. The token appears to be invalid or malformed, preventing the frontend from establishing a connection to the LiveKit room via `livekit-client`.

This bugfix ensures that the token generation process creates properly-formatted, valid JWT tokens that the frontend can use to connect successfully to the LiveKit room.

## Bug Analysis

### Current Behavior (Defect)

1.1 WHEN the host creates a new Audio Space by calling `createAudioSpaceToken()` THEN the backend returns a response with `participant_token` field, but the token is invalid or malformed and the frontend cannot connect with error messages in the UI

1.2 WHEN the frontend attempts to connect to LiveKit using `room.connect(tokenData.server_url, tokenData.participant_token)` THEN the connection fails with authentication or token format errors

1.3 WHEN the token is passed to the LiveKit client THEN the client rejects it because the token lacks required fields, has incorrect encoding, or contains invalid JWT structure

### Expected Behavior (Correct)

2.1 WHEN the host creates a new Audio Space by calling `createAudioSpaceToken()` THEN the backend returns a response with a valid JWT token in the `participant_token` field that can be used immediately by the frontend

2.2 WHEN the frontend attempts to connect to LiveKit using `room.connect(tokenData.server_url, tokenData.participant_token)` THEN the connection succeeds and `RoomEvent.Connected` fires successfully

2.3 WHEN the token is passed to the LiveKit client THEN the client accepts it and establishes a WebSocket connection to the specified room with the correct identity and permissions

### Unchanged Behavior (Regression Prevention)

3.1 WHEN a listener joins an existing live Audio Space by passing a valid `guest_identity` THEN the token generation SHALL CONTINUE TO use the guest identity instead of a user identity

3.2 WHEN the host creates a new Audio Space with `can_publish=true` THEN the token SHALL CONTINUE TO include publishing grants (VideoGrants with `can_publish=True`)

3.3 WHEN a non-host listener joins THEN the token SHALL CONTINUE TO be listener-only without publishing capabilities (VideoGrants with `can_publish=False`)

3.4 WHEN the backend creates the AudioSpace record in the database THEN it SHALL CONTINUE TO store the room name, title, topic, and ministry name correctly

3.5 WHEN the LiveKit room is successfully created on the LiveKit platform THEN the token SHALL CONTINUE TO reference the correct room_name

3.6 WHEN multiple concurrent token requests are made for the same room THEN the backend SHALL CONTINUE TO reuse the existing AudioSpace rather than creating duplicates
