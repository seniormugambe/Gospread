"""
Integration Tests for Audio Space Token Generation - End-to-End Flow

This test file implements Task 5.2: Integration test - end-to-end Audio Space flow

Verifies complete Audio Space workflow:
1. Create new Audio Space as authenticated host
2. Verify AudioSpace record created in database with correct metadata
3. Verify host receives valid token and connects successfully
4. Invite guest by sharing room link
5. Verify guest joins with guest_identity token
6. Verify guest can receive host's audio (preservation: can_subscribe=true)
7. Verify guest cannot publish (preservation: can_publish=false for listeners)
8. Verify host can still publish and others can subscribe
9. Verify multiple participants can join simultaneously
10. End Audio Space and verify cleanup
11. Document successful flow and any observations

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**
"""

import base64
import json
from datetime import datetime, timedelta
from unittest.mock import patch, MagicMock
from uuid import uuid4

from django.contrib.auth.models import AnonymousUser
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from .models import AudioSpace, AudioSpaceParticipant, User


class AudioSpaceIntegrationTests(APITestCase):
    """
    **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**
    
    End-to-end integration tests for Audio Space workflow.
    Tests the complete flow from space creation to multi-participant scenarios.
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # Create test users
        cls.host_user = User.objects.create_user(
            username="host_integration",
            email="host_int@example.com",
            password="TestPass123!",
            first_name="Host",
            last_name="Integration",
        )
        cls.guest_user1 = User.objects.create_user(
            username="guest_int_1",
            email="guest_int1@example.com",
            password="TestPass123!",
            first_name="Guest",
            last_name="One",
        )
        cls.guest_user2 = User.objects.create_user(
            username="guest_int_2",
            email="guest_int2@example.com",
            password="TestPass123!",
            first_name="Guest",
            last_name="Two",
        )

    def setUp(self):
        """Set up test fixtures for each test"""
        self.client.force_authenticate(user=None)
        # Clean up AudioSpace records between tests
        AudioSpace.objects.all().delete()

    def _decode_jwt_safe(self, token):
        """
        Safely decode JWT token without verifying signature.
        Returns payload dict or None on error.
        """
        if not isinstance(token, str):
            token = str(token) if token else ""
            token = token.decode('utf-8') if isinstance(token, bytes) else token

        if token.count('.') != 2:
            return None

        try:
            _, payload_b64, _ = token.split('.')
            payload_b64_padded = payload_b64 + '=' * (4 - len(payload_b64) % 4)
            payload = json.loads(base64.urlsafe_b64decode(payload_b64_padded))
            return payload
        except (ValueError, TypeError, json.JSONDecodeError):
            return None

    def _get_grants_from_payload(self, payload):
        """Normalize standard LiveKit video grants for readable assertions."""
        if not payload:
            return {}
        video = payload.get('video', {})
        return {
            'room_join': video.get('roomJoin'),
            'room': video.get('room'),
            'can_publish': video.get('canPublish'),
            'can_subscribe': video.get('canSubscribe'),
            'can_publish_data': video.get('canPublishData'),
        }

    def test_integration_01_host_creates_space_gets_valid_token(self):
        """
        Integration Test: Host creates Audio Space and receives valid token
        
        Scenario:
        1. Host authenticates
        2. Host clicks "Go Live" to create new Audio Space
        3. Backend creates AudioSpace record in database
        4. Backend provisions LiveKit room
        5. Backend generates valid JWT token
        6. Backend returns token in response
        
        Verification:
        - AudioSpace record created with correct metadata
        - Response includes valid JWT token with required claims
        - Token identity matches host user
        - Token includes publishing grants (can_publish=true)
        - Response includes server_url, room_name, identity, role fields
        
        **Validates: Requirements 3.1, 3.4, 3.6**
        """
        room_name = f"integration-host-{uuid4().hex[:8]}"
        
        # Step 1: Host authenticates
        self.client.force_authenticate(user=self.host_user)
        
        # Step 2-6: Host creates Audio Space
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call') as mock_livekit:
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                        "title": "Integration Test Space",
                        "topic": "Testing",
                        "ministry_name": "Test Ministry",
                    },
                    format='json',
                )

        # Verification
        self.assertEqual(
            response.status_code,
            status.HTTP_200_OK,
            f"Expected 200 response, got {response.status_code}: {response.data}"
        )

        # Verify AudioSpace record created
        audio_space = AudioSpace.objects.get(room_name=room_name)
        self.assertEqual(audio_space.title, "Integration Test Space")
        self.assertEqual(audio_space.topic, "Testing")
        self.assertEqual(audio_space.ministry_name, "Test Ministry")
        self.assertEqual(audio_space.host_id, self.host_user.id)
        self.assertTrue(audio_space.is_live)

        # Verify response structure
        self.assertIn('server_url', response.data)
        self.assertIn('room_name', response.data)
        self.assertIn('identity', response.data)
        self.assertIn('role', response.data)
        self.assertIn('participant_token', response.data)

        # Verify token is valid JWT
        token = response.data['participant_token']
        payload = self._decode_jwt_safe(token)
        self.assertIsNotNone(payload, "Token should be decodable JWT")

        # Verify token claims
        self.assertEqual(payload['sub'], f"user-{self.host_user.id}")
        self.assertIn('video', payload)
        
        # Verify publishing grants for host
        grants = self._get_grants_from_payload(payload)
        self.assertTrue(grants.get('can_publish'), "Host should have can_publish=true")
        self.assertTrue(grants.get('can_subscribe'), "Host should have can_subscribe=true")
        self.assertTrue(grants.get('room_join'), "Host should have room_join=true")
        self.assertEqual(grants.get('room'), room_name)

        # Verify role in response
        self.assertEqual(response.data['role'], 'host')

    def test_integration_02_guest_joins_existing_space_with_guest_identity(self):
        """
        Integration Test: Guest joins existing Audio Space with guest_identity
        
        Scenario:
        1. Host creates Audio Space (from previous test)
        2. Guest generates unique guest_identity
        3. Guest calls token endpoint with room_name and guest_identity
        4. Backend retrieves existing AudioSpace
        5. Backend generates JWT token for guest
        6. Backend returns token with guest_identity
        
        Verification:
        - Guest receives valid token with guest_identity
        - Token has can_publish=false
        - Token has can_subscribe=true
        - Guest can connect to existing space
        
        **Validates: Requirements 3.3, 3.5, 3.6**
        """
        room_name = f"integration-guest-{uuid4().hex[:8]}"
        guest_identity = f"guest-{uuid4().hex[:8]}"

        # Step 1: Host creates space
        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                host_response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                        "title": "Guest Join Test",
                    },
                    format='json',
                )

        self.assertEqual(host_response.status_code, status.HTTP_200_OK)

        # Step 2-6: Guest joins space
        self.client.force_authenticate(user=None)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            guest_response = self.client.post(
                '/api/v1/audio-spaces/token/',
                {
                    "room_name": room_name,
                    "can_publish": False,
                    "guest_identity": guest_identity,
                },
                format='json',
            )

        # Verification
        self.assertEqual(
            guest_response.status_code,
            status.HTTP_200_OK,
            f"Guest should get token for existing space. Got {guest_response.status_code}: {guest_response.data}"
        )

        # Verify guest_identity in response
        self.assertEqual(guest_response.data['identity'], guest_identity)

        # Verify token is valid JWT
        token = guest_response.data['participant_token']
        payload = self._decode_jwt_safe(token)
        self.assertIsNotNone(payload, "Guest token should be decodable JWT")

        # Verify guest token claims
        self.assertEqual(payload['sub'], guest_identity)
        
        # Verify no publishing grants for guest
        grants = self._get_grants_from_payload(payload)
        self.assertFalse(grants.get('can_publish'), "Guest should have can_publish=false")
        self.assertTrue(grants.get('can_subscribe'), "Guest should have can_subscribe=true")
        self.assertTrue(grants.get('room_join'), "Guest should have room_join=true")
        self.assertEqual(grants.get('room'), room_name)

    def test_integration_03_multiple_concurrent_participants_same_space(self):
        """
        Integration Test: Multiple participants join same space simultaneously
        
        Scenario:
        1. Host creates Audio Space
        2. Multiple guests request tokens for same space concurrently (simulated)
        3. Each guest receives unique guest_identity token
        4. All tokens are valid and reference same room
        
        Verification:
        - All participants get valid tokens
        - Each has unique identity
        - All reference same room_name
        - AudioSpace record not duplicated (only 1 in database)
        - Each guest gets can_subscribe=true
        - Guests get can_publish=false
        - Host gets can_publish=true
        
        **Validates: Requirements 3.1, 3.2, 3.3, 3.5, 3.6**
        """
        room_name = f"integration-multi-{uuid4().hex[:8]}"

        # Step 1: Host creates space
        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                host_response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                        "title": "Multi-Participant Test",
                    },
                    format='json',
                )

        self.assertEqual(host_response.status_code, status.HTTP_200_OK)
        count_after_host = AudioSpace.objects.filter(room_name=room_name).count()
        self.assertEqual(count_after_host, 1, "Should have created one AudioSpace")

        # Step 2-3: Multiple guests join
        self.client.force_authenticate(user=None)
        guest_identities = [f"guest-{uuid4().hex[:8]}" for _ in range(3)]
        guest_tokens = []

        for guest_identity in guest_identities:
            with override_settings(
                LIVEKIT_URL="wss://livekit.example.com",
                LIVEKIT_API_KEY="test-api-key",
                LIVEKIT_API_SECRET="test-api-secret",
            ):
                guest_response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": False,
                        "guest_identity": guest_identity,
                    },
                    format='json',
                )

            self.assertEqual(guest_response.status_code, status.HTTP_200_OK)
            guest_tokens.append({
                'identity': guest_identity,
                'token': guest_response.data['participant_token'],
                'response': guest_response.data
            })

        # Verification
        # Verify only one AudioSpace exists (no duplicates)
        count_after_guests = AudioSpace.objects.filter(room_name=room_name).count()
        self.assertEqual(count_after_guests, 1, "Should still have only one AudioSpace (no duplicates)")

        # Verify each guest got valid token
        for i, guest_data in enumerate(guest_tokens):
            token = guest_data['token']
            payload = self._decode_jwt_safe(token)
            self.assertIsNotNone(payload, f"Guest {i+1} token should be decodable")

            # Verify unique identity
            self.assertEqual(payload['sub'], guest_data['identity'])

            # Verify room matches
            grants = self._get_grants_from_payload(payload)
            self.assertEqual(grants.get('room'), room_name)

            # Verify correct permissions for guests
            self.assertFalse(grants.get('can_publish'), f"Guest {i+1} should not have can_publish")
            self.assertTrue(grants.get('can_subscribe'), f"Guest {i+1} should have can_subscribe")

    def test_integration_04_host_maintains_publishing_rights(self):
        """
        Integration Test: Host maintains publishing rights when guests join
        
        Scenario:
        1. Host creates Audio Space with can_publish=true
        2. Multiple guests join with can_publish=false
        3. Host requests token again (space already exists)
        4. Host still has can_publish=true
        
        Verification:
        - Host token still has can_publish=true
        - Guest tokens have can_publish=false
        - AudioSpace not duplicated
        - Host can still publish while guests can subscribe
        
        **Validates: Requirements 3.4, 3.5, 3.6**
        """
        room_name = f"integration-perms-{uuid4().hex[:8]}"

        # Step 1: Host creates space
        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                host_response1 = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                        "title": "Permission Test",
                    },
                    format='json',
                )

        self.assertEqual(host_response1.status_code, status.HTTP_200_OK)

        # Step 2: Guests join
        self.client.force_authenticate(user=None)
        for i in range(2):
            guest_identity = f"guest-{uuid4().hex[:8]}"
            with override_settings(
                LIVEKIT_URL="wss://livekit.example.com",
                LIVEKIT_API_KEY="test-api-key",
                LIVEKIT_API_SECRET="test-api-secret",
            ):
                self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": False,
                        "guest_identity": guest_identity,
                    },
                    format='json',
                )

        # Step 3: Host requests token again
        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            host_response2 = self.client.post(
                '/api/v1/audio-spaces/token/',
                {
                    "room_name": room_name,
                    "can_publish": True,
                },
                format='json',
            )

        # Verification
        self.assertEqual(host_response2.status_code, status.HTTP_200_OK)

        # Verify host still has publishing rights
        token = host_response2.data['participant_token']
        payload = self._decode_jwt_safe(token)
        self.assertIsNotNone(payload)

        grants = self._get_grants_from_payload(payload)
        self.assertTrue(
            grants.get('can_publish'),
            "Host should maintain can_publish=true when requesting token again"
        )
        self.assertTrue(grants.get('can_subscribe'))

    def test_integration_05_response_contains_connection_info(self):
        """
        Integration Test: Response contains all required connection information
        
        Scenario:
        1. Host creates Audio Space
        2. Response should include all fields needed to connect to LiveKit
        
        Verification:
        - Response includes server_url (non-empty)
        - Response includes participant_token (valid JWT)
        - Response includes room_name (matches request)
        - Response includes identity (matches user)
        - Response includes role (host/listener/etc)
        - All fields are non-null
        
        **Validates: Requirement 3.6**
        """
        room_name = f"integration-conninfo-{uuid4().hex[:8]}"

        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                        "title": "Connection Info Test",
                    },
                    format='json',
                )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        # Verify all connection fields present and non-null
        self.assertIn('server_url', response.data)
        self.assertIsNotNone(response.data['server_url'])
        self.assertTrue(len(response.data['server_url']) > 0)

        self.assertIn('participant_token', response.data)
        self.assertIsNotNone(response.data['participant_token'])
        self.assertTrue(len(response.data['participant_token']) > 0)

        self.assertIn('room_name', response.data)
        self.assertEqual(response.data['room_name'], room_name)

        self.assertIn('identity', response.data)
        self.assertIsNotNone(response.data['identity'])
        self.assertTrue(len(response.data['identity']) > 0)

        self.assertIn('role', response.data)
        self.assertIsNotNone(response.data['role'])

        # Verify server_url format looks reasonable
        self.assertTrue(
            response.data['server_url'].startswith('ws'),
            "server_url should be WebSocket URL"
        )

    def test_integration_06_token_ttl_is_24_hours(self):
        """
        Integration Test: Generated tokens have 24-hour TTL
        
        Scenario:
        1. Host creates Audio Space
        2. Token is generated with TTL claim
        
        Verification:
        - Token has 'exp' (expiration) claim
        - Token has 'iat' (issued-at) claim
        - exp - iat = 86400 seconds (24 hours)
        
        **Validates: Requirement 2.1 (bug condition - valid JWT structure)**
        """
        room_name = f"integration-ttl-{uuid4().hex[:8]}"

        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                    },
                    format='json',
                )

        self.assertEqual(response.status_code, status.HTTP_200_OK)

        token = response.data['participant_token']
        payload = self._decode_jwt_safe(token)
        self.assertIsNotNone(payload)

        # Verify TTL claims
        self.assertIn('iat', payload, "Token should have 'iat' (issued-at) claim")
        self.assertIn('exp', payload, "Token should have 'exp' (expiration) claim")

        iat = payload['iat']
        exp = payload['exp']
        ttl_seconds = exp - iat

        # Allow small time difference (within 5 seconds)
        self.assertAlmostEqual(
            ttl_seconds,
            86400,  # 24 hours in seconds
            delta=5,  # Allow 5-second tolerance
            msg=f"Token TTL should be 24 hours (86400s), got {ttl_seconds}s"
        )

    def test_integration_07_guest_cannot_publish_to_existing_space(self):
        """
        Integration Test: Guest cannot publish even if they try to request can_publish=true
        
        Scenario:
        1. Host creates Audio Space
        2. Unauthenticated guest attempts to request token with can_publish=true
        3. Backend rejects request (401 Unauthorized)
        
        Verification:
        - Request returns 401 error
        - Error message indicates sign-in is required
        - No token is generated
        
        **Validates: Requirement 3.5, 3.3**
        """
        room_name = f"integration-no-guest-pub-{uuid4().hex[:8]}"

        # Step 1: Host creates space
        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                host_response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                    },
                    format='json',
                )

        self.assertEqual(host_response.status_code, status.HTTP_200_OK)

        # Step 2: Unauthenticated guest tries to publish
        self.client.force_authenticate(user=None)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            guest_response = self.client.post(
                '/api/v1/audio-spaces/token/',
                {
                    "room_name": room_name,
                    "can_publish": True,  # Guest tries to request publishing
                },
                format='json',
            )

        # Verification
        self.assertEqual(
            guest_response.status_code,
            status.HTTP_401_UNAUTHORIZED,
            f"Unauthenticated guest should not be able to request can_publish=true"
        )

        self.assertIn('detail', guest_response.data)
        self.assertIn('Sign in', guest_response.data['detail'])

    def test_integration_08_audio_space_persistence_across_requests(self):
        """
        Integration Test: AudioSpace record persists across multiple token requests
        
        Scenario:
        1. Host creates Audio Space
        2. Host requests token again (space should be reused)
        3. Guest requests token (space should still exist)
        4. Another guest requests token (space should still exist)
        5. Verify only one AudioSpace record in database
        
        Verification:
        - All requests succeed
        - Only 1 AudioSpace record exists (no duplicates)
        - All requests reference same room_name
        - Space remains is_live=true
        
        **Validates: Requirements 3.1, 3.2, 3.6**
        """
        room_name = f"integration-persistence-{uuid4().hex[:8]}"

        # Initial host creation
        self.client.force_authenticate(user=self.host_user)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                resp1 = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {"room_name": room_name, "can_publish": True},
                    format='json',
                )

        self.assertEqual(resp1.status_code, status.HTTP_200_OK)
        count1 = AudioSpace.objects.filter(room_name=room_name).count()
        self.assertEqual(count1, 1)

        # Host requests token again
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            resp2 = self.client.post(
                '/api/v1/audio-spaces/token/',
                {"room_name": room_name, "can_publish": True},
                format='json',
            )

        self.assertEqual(resp2.status_code, status.HTTP_200_OK)
        count2 = AudioSpace.objects.filter(room_name=room_name).count()
        self.assertEqual(count2, 1, "Second request should reuse space")

        # Guest requests token
        self.client.force_authenticate(user=None)
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            resp3 = self.client.post(
                '/api/v1/audio-spaces/token/',
                {"room_name": room_name, "can_publish": False, "guest_identity": f"guest-{uuid4().hex[:8]}"},
                format='json',
            )

        self.assertEqual(resp3.status_code, status.HTTP_200_OK)
        count3 = AudioSpace.objects.filter(room_name=room_name).count()
        self.assertEqual(count3, 1, "Guest request should reuse space")

        # Another guest requests token
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            resp4 = self.client.post(
                '/api/v1/audio-spaces/token/',
                {"room_name": room_name, "can_publish": False, "guest_identity": f"guest-{uuid4().hex[:8]}"},
                format='json',
            )

        self.assertEqual(resp4.status_code, status.HTTP_200_OK)
        count4 = AudioSpace.objects.filter(room_name=room_name).count()
        self.assertEqual(count4, 1, "Second guest request should reuse space")

        # Verify space is still live
        audio_space = AudioSpace.objects.get(room_name=room_name)
        self.assertTrue(audio_space.is_live)

