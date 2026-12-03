#!/usr/bin/env python3
"""
Test script to verify LiveKit credentials can actually connect to LiveKit server.
This goes beyond checking if variables are set - it tests actual authentication.
"""
import os
import sys
import asyncio
from pathlib import Path

try:
    from dotenv import load_dotenv
    BASE_DIR = Path(__file__).resolve().parent
    load_dotenv(BASE_DIR / ".env")
except ImportError:
    pass

try:
    from livekit import api as livekit_api
except ImportError:
    print("❌ ERROR: livekit package not installed")
    print("   Run: pip install livekit")
    sys.exit(1)


async def test_livekit_connection():
    """Test actual connection to LiveKit server with real API call."""
    print("=" * 60)
    print("🧪 Testing LiveKit Connection")
    print("=" * 60)
    
    livekit_url = os.getenv("LIVEKIT_URL", "").strip().rstrip("/")
    api_key = os.getenv("LIVEKIT_API_KEY", "").strip()
    api_secret = os.getenv("LIVEKIT_API_SECRET", "").strip()
    
    print(f"\n📍 URL: {livekit_url}")
    print(f"🔑 API Key: {api_key[:12]}..." if len(api_key) > 12 else f"🔑 API Key: {api_key}")
    print(f"🔐 API Secret: {'*' * 12}..." if len(api_secret) > 12 else f"🔐 API Secret: {'*' * len(api_secret)}")
    
    if not livekit_url or not api_key or not api_secret:
        print("\n❌ ERROR: Missing credentials")
        print("   Set LIVEKIT_URL, LIVEKIT_API_KEY, and LIVEKIT_API_SECRET")
        return False
    
    print("\n🔗 Attempting connection to LiveKit server...")
    
    try:
        async with livekit_api.LiveKitAPI(livekit_url, api_key, api_secret) as lk:
            # Try to list rooms (this will authenticate)
            print("   ↳ Authenticating with LiveKit...")
            rooms = await lk.room.list_rooms(livekit_api.ListRoomsRequest())
            
            print(f"\n✅ SUCCESS! Connected to LiveKit server")
            print(f"   • Authentication: Valid")
            print(f"   • Active rooms: {len(rooms.rooms)}")
            
            if rooms.rooms:
                print("\n📋 Active Audio Spaces:")
                for room in rooms.rooms[:5]:  # Show first 5
                    print(f"   • {room.name} ({room.num_participants} participants)")
            else:
                print("   • No active rooms (this is normal)")
            
            return True
            
    except Exception as error:
        error_str = str(error)
        print(f"\n❌ CONNECTION FAILED")
        print(f"   Error: {error}")
        print()
        
        # Diagnose common issues
        if "401" in error_str or "Unauthorized" in error_str:
            print("🔍 DIAGNOSIS: 401 Unauthorized")
            print("   This means your API Key or Secret is INVALID")
            print()
            print("   Common causes:")
            print("   1. ❌ Wrong API Key or Secret (typo, old credentials)")
            print("   2. ❌ Key/Secret from different LiveKit project")
            print("   3. ❌ Credentials were regenerated/revoked")
            print("   4. ❌ Extra spaces or newlines in env variables")
            print()
            print("   ✅ Fix:")
            print("   1. Go to https://cloud.livekit.io")
            print("   2. Select your project")
            print("   3. Go to Settings → Keys")
            print("   4. Copy EXACT values (no extra spaces)")
            print("   5. Update your environment variables")
            print("   6. Restart server and run this test again")
            
        elif "403" in error_str or "Forbidden" in error_str:
            print("🔍 DIAGNOSIS: 403 Forbidden")
            print("   Your credentials are valid but lack permissions")
            print()
            print("   ✅ Fix:")
            print("   • Check your LiveKit project permissions")
            print("   • Regenerate API key with full permissions")
            
        elif "timeout" in error_str.lower() or "unreachable" in error_str.lower():
            print("🔍 DIAGNOSIS: Connection Timeout")
            print("   Cannot reach LiveKit server")
            print()
            print("   Common causes:")
            print("   1. ❌ Wrong LIVEKIT_URL")
            print("   2. ❌ Firewall blocking WebSocket connections")
            print("   3. ❌ LiveKit server is down")
            print()
            print("   ✅ Fix:")
            print("   • Verify LIVEKIT_URL starts with wss:// or https://")
            print("   • Check LiveKit Cloud status page")
            print("   • Try from different network")
            
        elif "ssl" in error_str.lower() or "certificate" in error_str.lower():
            print("🔍 DIAGNOSIS: SSL/Certificate Error")
            print("   SSL certificate verification failed")
            print()
            print("   ✅ Fix:")
            print("   • Ensure LIVEKIT_URL uses wss:// (not ws://)")
            print("   • Check system time is correct")
            print("   • Update CA certificates on server")
        
        else:
            print("🔍 DIAGNOSIS: Unknown Error")
            print("   Check the error message above for details")
        
        return False


def main():
    print("\n🎙️  LiveKit Connection Test\n")
    
    try:
        result = asyncio.run(test_livekit_connection())
        
        print("\n" + "=" * 60)
        if result:
            print("✅ RESULT: LiveKit is properly configured and working!")
            print("=" * 60)
            print("\n🚀 Audio Spaces should work now")
            return 0
        else:
            print("❌ RESULT: LiveKit connection failed")
            print("=" * 60)
            print("\n🔧 Fix the issues above and run this test again")
            return 1
    except KeyboardInterrupt:
        print("\n\n⚠️  Test interrupted by user")
        return 130


if __name__ == "__main__":
    sys.exit(main())
