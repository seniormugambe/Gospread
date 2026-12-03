#!/usr/bin/env python
"""Quick script to test if LiveKit credentials are configured correctly."""
import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

LIVEKIT_URL = os.getenv("LIVEKIT_URL", "").strip().rstrip("/")
LIVEKIT_API_KEY = os.getenv("LIVEKIT_API_KEY", "").strip()
LIVEKIT_API_SECRET = os.getenv("LIVEKIT_API_SECRET", "").strip()

def check_livekit_config():
    print("🔍 Checking LiveKit configuration...\n")
    
    issues = []
    
    # Check URL
    if not LIVEKIT_URL:
        issues.append("❌ LIVEKIT_URL is empty")
    elif "your-livekit" in LIVEKIT_URL.lower():
        issues.append("❌ LIVEKIT_URL contains placeholder value")
    elif not LIVEKIT_URL.startswith(("ws://", "wss://", "http://", "https://")):
        issues.append("❌ LIVEKIT_URL must start with ws://, wss://, http://, or https://")
    else:
        print(f"✅ LIVEKIT_URL: {LIVEKIT_URL}")
    
    # Check API Key
    if not LIVEKIT_API_KEY:
        issues.append("❌ LIVEKIT_API_KEY is empty")
    elif LIVEKIT_API_KEY.lower().startswith("your_"):
        issues.append("❌ LIVEKIT_API_KEY contains placeholder value")
    else:
        print(f"✅ LIVEKIT_API_KEY: {LIVEKIT_API_KEY[:8]}...")
    
    # Check API Secret
    if not LIVEKIT_API_SECRET:
        issues.append("❌ LIVEKIT_API_SECRET is empty")
    elif LIVEKIT_API_SECRET.lower().startswith("your_"):
        issues.append("❌ LIVEKIT_API_SECRET contains placeholder value")
    else:
        print(f"✅ LIVEKIT_API_SECRET: {LIVEKIT_API_SECRET[:8]}...")
    
    if issues:
        print("\n❌ Configuration issues found:")
        for issue in issues:
            print(f"   {issue}")
        print("\n📝 To fix:")
        print("   1. Sign up at https://cloud.livekit.io")
        print("   2. Create a new project")
        print("   3. Copy credentials to backend/.env")
        print("   4. Run this script again to verify")
        return False
    else:
        print("\n✅ LiveKit credentials look valid!")
        print("   (This only checks format, not actual connectivity)")
        return True

if __name__ == "__main__":
    check_livekit_config()
