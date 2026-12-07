"""
Bug Condition Exploration Tests for Audio Space Token Generation

This test file implements Property 1: Bug Condition - Invalid JWT Token Generation
from the design.md specification.

These tests are designed to run BEFORE the fix to surface counterexamples that
demonstrate the bug exists. The tests validate JWT token structure, claims, and
signature validity.

Expected outcome on UNFIXED code: Tests FAIL - this confirms the bug exists
Expected outcome on FIXED code: Tests PASS - this confirms the bug is fixed
"""

import base64
import json
import re
import time
from datetime import datetime, timedelta
from unittest.mock import patch
from uuid import uuid4

import jwt
from django.contrib.auth.models import AnonymousUser
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from .models import AudioSpace, AudioSpaceParticipant, User


class AudioSpaceTokenJWTStructureTests(APITestCase):
    """
    **Validates: Requirements 1.1, 1.2, 1.3**
    
    Unit tests for JWT structure validation of audio space tokens.
    These tests verify the generated token is a valid JWT format with correct claims.
    """

    def setUp(self):
        """Set up test fixtures"""
        self.host_user = User.objects.create_user(
            username="host_user",
            email="host@example.com",
            password="TestPass123!",
            first_name="Host",
            last_name="User",
        )
        # Log in the host user for authenticated requests
        self.client.force_authenticate(user=self.host_user)

    def _decode_jwt_safe(self, token):
        """
        Safely decode JWT token without verifying signature.
        Returns (header_dict, payload_dict, signature) or (None, None, None) on error.
        """
        if not isinstance(token, str):
            token = str(token) if token else ""
            token = token.decode('utf-8') if isinstance(token, bytes) else token

        # Check JWT format: must have exactly 2 dots
        if token.count('.') != 2:
            return None, None, None

        try:
            header_b64, payload_b64, signature = token.split('.')
            
            # Decode header
            header_b64_padded = header_b64 + '=' * (4 - len(header_b64) % 4)
            header = json.loads(base64.urlsafe_b64decode(header_b64_padded))
            
            # Decode payload
            payload_b64_padded = payload_b64 + '=' * (4 - len(payload_b64) % 4)
            payload = json.loads(base64.urlsafe_b64decode(payload_b64_padded))
            
            return header, payload, signature
        except (ValueError, TypeError, json.JSONDecodeError):
            return None, None, None

    def _get_grants_from_payload(self, payload):
        video = payload.get('video', {}) if payload else {}
        return {
            'room_join': video.get('roomJoin'),
            'room': video.get('room'),
            'can_publish': video.get('canPublish'),
            'can_subscribe': video.get('canSubscribe'),
            'can_publish_data': video.get('canPublishData'),
        }

    def test_host_token_valid_jwt_format(self):
        """
        Test Case 1: Host creates space with can_publish=true
        Verify token is valid JWT format with three base64url-encoded parts separated by dots
        
        Requirement 1.1: Token matches JWT format regex
        """
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": "audio-space-host-001",
                        "can_publish": True,
                        "title": "Host Space",
                        "topic": "Testing",
                        "ministry_name": "Test Ministry",
                    },
                    format='json',
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                token = response.data.get('participant_token')
                
                # Requirement 1.1: Token matches JWT format regex
                jwt_regex = r'^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$'
                self.assertIsNotNone(token, "participant_token field is missing")
                self.assertRegex(
                    str(token),
                    jwt_regex,
                    f"Token does not match JWT format: {token}"
                )

    def test_host_token_payload_valid_json(self):
        """
        Test Case 1: Host creates space with can_publish=true
        Verify payload can be base64url-decoded to valid JSON
        
        Requirement 1.1: Payload is valid JSON
        """
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": "audio-space-host-002",
                        "can_publish": True,
                        "title": "Host Space",
                        "topic": "Testing",
                        "ministry_name": "Test Ministry",
                    },
                    format='json',
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                token = response.data.get('participant_token')
                
                # Decode and verify payload is valid JSON
                header, payload, signature = self._decode_jwt_safe(token)
                self.assertIsNotNone(
                    payload,
                    f"Payload cannot be decoded as valid JSON: {token}"
                )

    def test_host_token_has_required_claims(self):
        """
        Test Case 1: Host creates space with can_publish=true
        Verify token contains the standard LiveKit claims and a valid signature.
        
        Requirement 1.2: Token contains all required claims
        """
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": "audio-space-host-003",
                        "can_publish": True,
                        "title": "Host Space",
                        "topic": "Testing",
                        "ministry_name": "Test Ministry",
                    },
                    format='json',
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                token = response.data.get('participant_token')
                
                header, payload, signature = self._decode_jwt_safe(token)
                self.assertIsNotNone(payload, f"Cannot decode token payload: {token}")
                
                required_claims = ['sub', 'name', 'video', 'iat', 'exp', 'iss']
                for claim in required_claims:
                    self.assertIn(
                        claim,
                        payload,
                        f"Required claim '{claim}' missing from token"
                    )
                verified_payload = jwt.decode(
                    token,
                    "test-api-secret",
                    algorithms=["HS256"],
                    issuer="test-api-key",
                )
                self.assertEqual(verified_payload['sub'], f"user-{self.host_user.id}")

    def test_host_token_grants_structure(self):
        """
        Test Case 3: Speaker role with publishing grants
        Verify VideoGrants in token contains can_publish=true for host
        
        Requirement 1.2: VideoGrants structure is correct in claims
        """
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": "audio-space-host-004",
                        "can_publish": True,
                        "title": "Host Space",
                        "topic": "Testing",
                        "ministry_name": "Test Ministry",
                    },
                    format='json',
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                token = response.data.get('participant_token')
                
                header, payload, signature = self._decode_jwt_safe(token)
                self.assertIsNotNone(payload, f"Cannot decode token: {token}")
                
                grants = self._get_grants_from_payload(payload)
                self.assertTrue(grants.get('can_publish'), "VideoGrants.can_publish should be true for host")
                self.assertTrue(grants.get('room_join'), "VideoGrants.room_join should be true")
                self.assertTrue(grants.get('can_subscribe'), "VideoGrants.can_subscribe should be true")
                self.assertEqual(
                    payload['video']['canPublishSources'],
                    ['microphone', 'camera', 'screen_share', 'screen_share_audio'],
                )

    def test_guest_token_identity_matches(self):
        """
        Test Case 2: Guest joins space with guest_identity
        Verify token identity matches the provided guest_identity
        
        Requirement 1.1: Token identity claim matches request identity
        """
        room_space = AudioSpace.objects.create(
            room_name="audio-space-guest-001",
            host=self.host_user,
            title="Existing Space",
            is_live=True,
        )

        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            guest_identity = "guest-" + uuid4().hex[:8]
            # Log out for guest request
            self.client.force_authenticate(user=None)
            response = self.client.post(
                '/api/v1/audio-spaces/token/',
                {
                    "room_name": "audio-space-guest-001",
                    "can_publish": False,
                    "guest_identity": guest_identity,
                },
                format='json',
            )

            self.assertEqual(response.status_code, status.HTTP_200_OK)
            token = response.data.get('participant_token')
            
            header, payload, signature = self._decode_jwt_safe(token)
            self.assertIsNotNone(payload, f"Cannot decode token: {token}")
            self.assertEqual(
                payload.get('sub'),
                guest_identity,
                f"Token identity does not match guest_identity"
            )

    def test_listener_token_no_publishing_grants(self):
        """
        Test Case 4: Listener role without publishing
        Verify VideoGrants.can_publish=false for non-host listeners
        
        Requirement 1.2: VideoGrants contains can_publish=false for listeners
        """
        room_space = AudioSpace.objects.create(
            room_name="audio-space-listener-001",
            host=self.host_user,
            title="Existing Space",
            is_live=True,
        )

        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            guest_identity = "guest-" + uuid4().hex[:8]
            # Log out for guest request
            self.client.force_authenticate(user=None)
            response = self.client.post(
                '/api/v1/audio-spaces/token/',
                {
                    "room_name": "audio-space-listener-001",
                    "can_publish": False,
                    "guest_identity": guest_identity,
                },
                format='json',
            )

            self.assertEqual(response.status_code, status.HTTP_200_OK)
            token = response.data.get('participant_token')
            
            header, payload, signature = self._decode_jwt_safe(token)
            self.assertIsNotNone(payload, f"Cannot decode token: {token}")
            
            grants = self._get_grants_from_payload(payload)
            self.assertFalse(
                grants.get('can_publish', False),
                "VideoGrants.can_publish should be false for listeners"
            )

    def test_token_ttl_is_24_hours(self):
        """
        Test Case 5: Token TTL is exactly 24 hours in future
        Verify exp - iat = 86400 seconds (24 hours)
        
        Requirement 1.3: Token TTL is correct
        """
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                # Record the time before creating token
                # Use time.time() for consistency with backend implementation
                before_time = time.time()
                
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": "audio-space-ttl-001",
                        "can_publish": True,
                        "title": "Host Space",
                        "topic": "Testing",
                        "ministry_name": "Test Ministry",
                    },
                    format='json',
                )

                after_time = time.time()
                
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                token = response.data.get('participant_token')
                
                header, payload, signature = self._decode_jwt_safe(token)
                self.assertIsNotNone(payload, f"Cannot decode token: {token}")
                
                iat = payload.get('iat')
                exp = payload.get('exp')
                self.assertIsNotNone(iat, "iat claim missing")
                self.assertIsNotNone(exp, "exp claim missing")
                
                ttl_seconds = exp - iat
                # Allow 2-second margin for execution time
                self.assertAlmostEqual(
                    ttl_seconds,
                    86400,  # 24 hours in seconds
                    delta=2,
                    msg=f"Token TTL should be 24 hours (86400 seconds), got {ttl_seconds}"
                )
                
                # Verify iat is approximately now
                self.assertGreaterEqual(iat, before_time - 1)
                self.assertLessEqual(iat, after_time + 1)

    def test_token_format_is_valid_base64url(self):
        """
        Test Case 1: Verify each JWT part uses base64url encoding (no padding with =)
        
        Requirement 1.1: Token parts are valid base64url
        """
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": "audio-space-base64-001",
                        "can_publish": True,
                        "title": "Host Space",
                        "topic": "Testing",
                        "ministry_name": "Test Ministry",
                    },
                    format='json',
                )

                self.assertEqual(response.status_code, status.HTTP_200_OK)
                token = str(response.data.get('participant_token'))
                
                # Split token and verify each part is valid base64url
                parts = token.split('.')
                self.assertEqual(len(parts), 3, "JWT must have exactly 3 parts")
                
                base64url_regex = r'^[A-Za-z0-9_-]*$'
                for i, part in enumerate(parts):
                    self.assertRegex(
                        part,
                        base64url_regex,
                        f"JWT part {i} contains invalid base64url characters: {part}"
                    )
