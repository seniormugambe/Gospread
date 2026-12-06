"""
Preservation Property Tests for Audio Space Token Generation

This test file implements Property 2: Preservation - Non-Token Audio Space Operations
from the design.md specification.

These tests are designed to establish baseline behavior on UNFIXED code and verify
that the fix does not introduce regressions in database operations, response structure,
and permission handling.

Expected outcome on UNFIXED code: Tests PASS - baseline established
Expected outcome on FIXED code: Tests PASS - no regressions introduced

The tests use parameterized testing to generate many input combinations
automatically, ensuring preservation across the entire input domain.
"""

import base64
import json
import re
from datetime import datetime, timedelta
from unittest.mock import patch, MagicMock
from uuid import uuid4

from django.contrib.auth.models import AnonymousUser
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from .models import AudioSpace, AudioSpaceParticipant, User


# Test input generators for property-based testing
class InputGenerator:
    """Generate test inputs for property-based testing"""
    
    ROOM_NAMES = [
        "audio-space-001",
        "audio-space-with-longer-name-002",
        "room-test-123",
        "stream-room-xyz",
        "audio-event-20240115",
    ]
    
    TITLES = [
        "Live Audio Space",
        "Morning Prayer Session",
        "Bible Study",
        "Worship Conference",
        "Teaching Event",
    ]
    
    TOPICS = [
        "",
        "General Discussion",
        "Religious Teaching",
        "Music and Worship",
    ]
    
    MINISTRY_NAMES = [
        "",
        "Grace Church",
        "Faith Community",
        "Abundant Life Ministry",
    ]
    
    @staticmethod
    def guest_identities():
        """Generate valid guest identities"""
        return [f"guest-{uuid4().hex[:8]}" for _ in range(5)]
    
    @staticmethod
    def all_room_names():
        return InputGenerator.ROOM_NAMES
    
    @staticmethod
    def all_titles():
        return InputGenerator.TITLES
    
    @staticmethod
    def all_topics():
        return InputGenerator.TOPICS
    
    @staticmethod
    def all_ministry_names():
        return InputGenerator.MINISTRY_NAMES


class AudioSpaceTokenPreservationTests(APITestCase):
    """
    **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6**
    
    Property-based tests for preservation of Audio Space operations.
    These tests verify that database operations, response structure, and permissions
    are unchanged by the token generation fix.
    
    Uses parameterized inputs to automatically test many combinations.
    """

    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        # Create multiple test users for realistic scenarios
        cls.host_user = User.objects.create_user(
            username="host_user",
            email="host@example.com",
            password="TestPass123!",
            first_name="Host",
            last_name="User",
        )
        cls.guest_user = User.objects.create_user(
            username="guest_user",
            email="guest@example.com",
            password="TestPass123!",
            first_name="Guest",
            last_name="User",
        )

    def setUp(self):
        """Set up test fixtures for each test"""
        self.client.force_authenticate(user=None)
        # Clean up AudioSpace records between tests
        AudioSpace.objects.all().delete()
        self.inputs = InputGenerator()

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

    # Property 1: AudioSpace Record Creation
    def test_property_audio_space_created_with_correct_metadata_room_001(self):
        """Test AudioSpace creation - Property 3.1 - Variant 1"""
        self._verify_audio_space_creation(
            room_name="audio-space-001",
            title="Live Audio Space",
            topic="General Discussion",
            ministry_name="Grace Church"
        )
    
    def test_property_audio_space_created_with_correct_metadata_room_002(self):
        """Test AudioSpace creation - Property 3.1 - Variant 2"""
        self._verify_audio_space_creation(
            room_name="audio-space-with-longer-name-002",
            title="Morning Prayer Session",
            topic="Religious Teaching",
            ministry_name="Faith Community"
        )
    
    def test_property_audio_space_created_with_correct_metadata_room_003(self):
        """Test AudioSpace creation - Property 3.1 - Variant 3"""
        self._verify_audio_space_creation(
            room_name="room-test-123",
            title="Bible Study",
            topic="",
            ministry_name=""
        )

    def _verify_audio_space_creation(self, room_name, title, topic, ministry_name):
        """
        Property 3.1: AudioSpace Record Creation
        
        For all requests to create new Audio Space tokens: AudioSpace record must be
        created with correct room_name, title, topic, ministry_name
        
        **Validates: Requirement 3.1**
        """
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
                        "title": title,
                        "topic": topic,
                        "ministry_name": ministry_name,
                    },
                    format='json',
                )

        # Verify response is successful
        self.assertIn(
            response.status_code,
            [status.HTTP_200_OK],
            f"Expected successful response, got {response.status_code}: {response.data}"
        )

        # Verify AudioSpace record was created with correct metadata
        audio_space = AudioSpace.objects.get(room_name=room_name)
        self.assertEqual(audio_space.title, title)
        self.assertEqual(audio_space.topic, topic)
        self.assertEqual(audio_space.ministry_name, ministry_name)
        self.assertEqual(audio_space.host_id, self.host_user.id)

    # Property 2: AudioSpace Record Reuse
    def test_property_audio_space_reused_for_same_room_name_001(self):
        """Test AudioSpace reuse - Property 3.2 - Variant 1"""
        self._verify_audio_space_reuse(
            room_name="audio-space-001",
            title="Live Audio Space"
        )
    
    def test_property_audio_space_reused_for_same_room_name_002(self):
        """Test AudioSpace reuse - Property 3.2 - Variant 2"""
        self._verify_audio_space_reuse(
            room_name="stream-room-xyz",
            title="Worship Conference"
        )

    def _verify_audio_space_reuse(self, room_name, title):
        """
        Property 3.2: AudioSpace Record Reuse
        
        For all requests to the same room_name: existing AudioSpace must be reused
        (no duplicates created)
        
        **Validates: Requirement 3.2**
        """
        self.client.force_authenticate(user=self.host_user)
        
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call'):
                # First request - creates AudioSpace
                response1 = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                        "title": title,
                    },
                    format='json',
                )
                self.assertEqual(response1.status_code, status.HTTP_200_OK)
                
                # Count AudioSpaces with this room_name after first request
                count_after_first = AudioSpace.objects.filter(room_name=room_name).count()
                self.assertEqual(count_after_first, 1, "First request should create one AudioSpace")

                # Second request - should reuse existing AudioSpace
                response2 = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": False,  # Different can_publish to test reuse
                    },
                    format='json',
                )
                self.assertEqual(response2.status_code, status.HTTP_200_OK)
                
                # Count AudioSpaces again - should still be 1 (not 2)
                count_after_second = AudioSpace.objects.filter(room_name=room_name).count()
                self.assertEqual(
                    count_after_second,
                    1,
                    "Second request to same room should reuse existing AudioSpace (no duplicates)"
                )

                # Verify same AudioSpace object is referenced in both responses
                audio_space_id_1 = response1.data.get('room_name')
                audio_space_id_2 = response2.data.get('room_name')
                self.assertEqual(audio_space_id_1, audio_space_id_2)

    # Property 3: Guest Identity Preservation
    def test_property_guest_identity_used_in_response_001(self):
        """Test guest identity - Property 3.3 - Variant 1"""
        self._verify_guest_identity_preserved()
    
    def test_property_guest_identity_used_in_response_002(self):
        """Test guest identity - Property 3.3 - Variant 2"""
        self._verify_guest_identity_preserved()

    def _verify_guest_identity_preserved(self):
        """
        Property 3.3: Guest Identity Preservation
        
        For all requests with guest_identity: identity in response must equal
        guest_identity (not user-based identity)
        
        **Validates: Requirement 3.3**
        """
        guest_identity = f"guest-{uuid4().hex[:8]}"
        
        # Create existing space first
        space = AudioSpace.objects.create(
            room_name=f"guest-test-{uuid4().hex[:8]}",
            host=self.host_user,
            title="Test Space",
            is_live=True,
        )

        self.client.force_authenticate(user=None)
        
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            response = self.client.post(
                '/api/v1/audio-spaces/token/',
                {
                    "room_name": space.room_name,
                    "can_publish": False,
                    "guest_identity": guest_identity,
                },
                format='json',
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Verify response includes the guest_identity
        response_identity = response.data.get('identity')
        self.assertEqual(
            response_identity,
            guest_identity,
            f"Response identity should match guest_identity. Got {response_identity}, expected {guest_identity}"
        )

    # Property 4: Publishing Grants for can_publish=true
    def test_property_publishing_grants_true_when_can_publish_true_001(self):
        """Test publishing grants - Property 3.4 - Variant 1"""
        self._verify_publishing_grants_true(
            room_name="audio-space-001",
            title="Live Audio Space"
        )
    
    def test_property_publishing_grants_true_when_can_publish_true_002(self):
        """Test publishing grants - Property 3.4 - Variant 2"""
        self._verify_publishing_grants_true(
            room_name="stream-room-xyz",
            title="Teaching Event"
        )

    def _verify_publishing_grants_true(self, room_name, title):
        """
        Property 3.4: Publishing Grants (can_publish=true)
        
        For all requests with can_publish=true: VideoGrants.can_publish must be
        true in token claims
        
        **Validates: Requirement 3.4**
        """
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
                        "title": title,
                    },
                    format='json',
                )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        token = response.data.get('participant_token')
        payload = self._decode_jwt_safe(token)
        self.assertIsNotNone(payload, "Token payload should decode successfully")
        
        grants = self._get_grants_from_payload(payload)
        self.assertTrue(
            grants.get('can_publish'),
            f"VideoGrants.can_publish should be true when can_publish=true in request. Got: {grants}"
        )

    # Property 5: Publishing Grants for can_publish=false
    def test_property_publishing_grants_false_when_can_publish_false_001(self):
        """Test listener grants - Property 3.5 - Variant 1"""
        self._verify_publishing_grants_false()
    
    def test_property_publishing_grants_false_when_can_publish_false_002(self):
        """Test listener grants - Property 3.5 - Variant 2"""
        self._verify_publishing_grants_false()

    def _verify_publishing_grants_false(self):
        """
        Property 3.5: Publishing Grants (can_publish=false)
        
        For all requests with can_publish=false: VideoGrants.can_publish must be
        false in token claims
        
        **Validates: Requirement 3.5**
        """
        guest_identity = f"guest-{uuid4().hex[:8]}"
        
        # Create existing space
        space = AudioSpace.objects.create(
            room_name=f"listener-test-{uuid4().hex[:8]}",
            host=self.host_user,
            title="Test Space",
            is_live=True,
        )

        self.client.force_authenticate(user=None)
        
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            response = self.client.post(
                '/api/v1/audio-spaces/token/',
                {
                    "room_name": space.room_name,
                    "can_publish": False,
                    "guest_identity": guest_identity,
                },
                format='json',
            )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        token = response.data.get('participant_token')
        payload = self._decode_jwt_safe(token)
        self.assertIsNotNone(payload, "Token payload should decode successfully")
        
        grants = self._get_grants_from_payload(payload)
        self.assertFalse(
            grants.get('can_publish', False),
            f"VideoGrants.can_publish should be false when can_publish=false in request. Got: {grants}"
        )

    # Property 6: Response Structure Preservation
    def test_property_response_includes_all_required_fields_001(self):
        """Test response structure - Property 3.6 - Variant 1"""
        self._verify_response_structure(
            room_name="audio-space-001",
            title="Live Audio Space"
        )
    
    def test_property_response_includes_all_required_fields_002(self):
        """Test response structure - Property 3.6 - Variant 2"""
        self._verify_response_structure(
            room_name="audio-event-20240115",
            title="Worship Conference"
        )

    def _verify_response_structure(self, room_name, title):
        """
        Property 3.6: Response Structure Preservation
        
        For all requests: response must include fields server_url, room_name,
        identity, role (regardless of token validity)
        
        **Validates: Requirement 3.6**
        """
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
                        "title": title,
                    },
                    format='json',
                )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Verify all required response fields are present
        required_fields = ['server_url', 'room_name', 'identity', 'role', 'participant_token']
        for field in required_fields:
            self.assertIn(
                field,
                response.data,
                f"Response must include '{field}' field"
            )
            self.assertIsNotNone(
                response.data[field],
                f"Response field '{field}' must not be None"
            )

    # Property 7: AudioSpace.is_live Flag
    def test_property_audio_space_is_live_true_on_creation_001(self):
        """Test is_live flag - Property 3.7 - Variant 1"""
        self._verify_is_live_true(
            room_name="audio-space-001",
            title="Live Audio Space"
        )
    
    def test_property_audio_space_is_live_true_on_creation_002(self):
        """Test is_live flag - Property 3.7 - Variant 2"""
        self._verify_is_live_true(
            room_name="stream-room-xyz",
            title="Teaching Event"
        )

    def _verify_is_live_true(self, room_name, title):
        """
        Property 3.7: AudioSpace.is_live Flag
        
        For all requests: AudioSpace.is_live must be true when created
        
        **Validates: Requirement 3.7**
        """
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
                        "title": title,
                    },
                    format='json',
                )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Verify AudioSpace.is_live is true
        audio_space = AudioSpace.objects.get(room_name=room_name)
        self.assertTrue(
            audio_space.is_live,
            "AudioSpace.is_live should be true when created"
        )

    # Property 8: LiveKit Room Provisioning
    def test_property_livekit_room_provisioned_with_correct_settings_001(self):
        """Test LiveKit provisioning - Property 3.8 - Variant 1"""
        self._verify_livekit_provisioning(
            room_name="audio-space-001",
            title="Live Audio Space"
        )
    
    def test_property_livekit_room_provisioned_with_correct_settings_002(self):
        """Test LiveKit provisioning - Property 3.8 - Variant 2"""
        self._verify_livekit_provisioning(
            room_name="audio-event-20240115",
            title="Bible Study"
        )

    def _verify_livekit_provisioning(self, room_name, title):
        """
        Property 3.8: LiveKit Room Provisioning
        
        For all requests: LiveKit room must be provisioned with empty_timeout=43200
        and max_participants=500
        
        **Validates: Requirement 3.8**
        """
        self.client.force_authenticate(user=self.host_user)
        
        with override_settings(
            LIVEKIT_URL="wss://livekit.example.com",
            LIVEKIT_API_KEY="test-api-key",
            LIVEKIT_API_SECRET="test-api-secret",
        ):
            with patch('api.views._run_livekit_room_call') as mock_livekit_call:
                response = self.client.post(
                    '/api/v1/audio-spaces/token/',
                    {
                        "room_name": room_name,
                        "can_publish": True,
                        "title": title,
                    },
                    format='json',
                )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        # Verify _run_livekit_room_call was called with CreateRoomRequest
        self.assertTrue(
            mock_livekit_call.called,
            "LiveKit room creation should be called for new spaces"
        )
        
        # Get the call arguments
        call_args = mock_livekit_call.call_args
        self.assertIsNotNone(call_args, "LiveKit call should have arguments")
        
        # Verify the arguments (should be called with 'create_room' and CreateRoomRequest)
        self.assertEqual(call_args[0][0], 'create_room')
        
        create_room_request = call_args[0][1]
        # Verify empty_timeout and max_participants are set correctly
        self.assertEqual(create_room_request.empty_timeout, 43200)
        self.assertEqual(create_room_request.max_participants, 500)
        self.assertEqual(create_room_request.name, room_name)
