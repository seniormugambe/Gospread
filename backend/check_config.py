#!/usr/bin/env python3
"""
Diagnostic script to check if Gospread backend is properly configured for Audio Spaces.
Run this after deploying to Render or locally to verify all required credentials.
"""
import os
import sys
from pathlib import Path

# Try to load from .env for local development
try:
    from dotenv import load_dotenv
    BASE_DIR = Path(__file__).resolve().parent
    load_dotenv(BASE_DIR / ".env")
except ImportError:
    pass

def check_livekit():
    """Check if LiveKit credentials are configured correctly."""
    print("=" * 60)
    print("🎙️  LiveKit Configuration (Audio Spaces)")
    print("=" * 60)
    
    url = os.environ.get("LIVEKIT_URL", "").strip().rstrip("/")
    api_key = os.environ.get("LIVEKIT_API_KEY", "").strip()
    api_secret = os.environ.get("LIVEKIT_API_SECRET", "").strip()
    
    issues = []
    
    # Check URL
    if not url:
        issues.append("❌ LIVEKIT_URL is not set")
    elif "your-livekit" in url.lower():
        issues.append("❌ LIVEKIT_URL contains placeholder value")
    elif not url.startswith(("ws://", "wss://", "http://", "https://")):
        issues.append("❌ LIVEKIT_URL must start with ws://, wss://, http://, or https://")
    else:
        print(f"✅ LIVEKIT_URL: {url}")
    
    # Check API Key
    if not api_key:
        issues.append("❌ LIVEKIT_API_KEY is not set")
    elif api_key.lower().startswith("your_"):
        issues.append("❌ LIVEKIT_API_KEY contains placeholder value")
    else:
        print(f"✅ LIVEKIT_API_KEY: {api_key[:12]}...")
    
    # Check API Secret
    if not api_secret:
        issues.append("❌ LIVEKIT_API_SECRET is not set")
    elif api_secret.lower().startswith("your_"):
        issues.append("❌ LIVEKIT_API_SECRET contains placeholder value")
    else:
        print(f"✅ LIVEKIT_API_SECRET: {api_secret[:12]}...")
    
    if issues:
        print()
        for issue in issues:
            print(issue)
        print("\n📝 Fix: Get credentials from https://cloud.livekit.io")
        return False
    else:
        print("\n✅ LiveKit is properly configured!")
        return True


def check_r2():
    """Check if R2 storage is configured (optional but recommended)."""
    print("\n" + "=" * 60)
    print("📦 Cloudflare R2 Storage Configuration (Recordings & Media)")
    print("=" * 60)
    
    bucket_name = os.environ.get("R2_BUCKET_NAME", "")
    
    if not bucket_name:
        print("ℹ️  R2 is not configured (using local storage)")
        print("   Recordings will be saved locally to MEDIA_ROOT")
        print("   For production, configure R2 for scalable media storage")
        return True
    
    print(f"R2_BUCKET_NAME: {bucket_name}")
    
    r2_account = os.environ.get("R2_ACCOUNT_ID", "")
    r2_key = os.environ.get("R2_ACCESS_KEY_ID", "")
    r2_secret = os.environ.get("R2_SECRET_ACCESS_KEY", "")
    r2_domain = os.environ.get("R2_PUBLIC_DOMAIN", "")
    
    missing = []
    if not r2_account:
        missing.append("R2_ACCOUNT_ID")
    else:
        print(f"✅ R2_ACCOUNT_ID: {r2_account}")
    
    if not r2_key:
        missing.append("R2_ACCESS_KEY_ID")
    else:
        print(f"✅ R2_ACCESS_KEY_ID: {r2_key[:12]}...")
    
    if not r2_secret:
        missing.append("R2_SECRET_ACCESS_KEY")
    else:
        print(f"✅ R2_SECRET_ACCESS_KEY: {r2_secret[:12]}...")
    
    if not r2_domain:
        missing.append("R2_PUBLIC_DOMAIN")
    else:
        print(f"✅ R2_PUBLIC_DOMAIN: {r2_domain}")
    
    if missing:
        print(f"\n⚠️  WARNING: R2_BUCKET_NAME is set but these variables are missing:")
        for var in missing:
            print(f"   ❌ {var}")
        print("\n💡 When R2_BUCKET_NAME is set, ALL R2 variables must be present.")
        print("   The backend will fall back to local storage, but this may cause")
        print("   502 errors if storage initialization fails.")
        print("\n📝 Fix:")
        print("   1. Set all R2 variables in Render environment")
        print("   2. OR remove R2_BUCKET_NAME to use local storage")
        return False
    else:
        print("\n✅ R2 Storage is fully configured!")
        return True


def check_database():
    """Check database configuration."""
    print("\n" + "=" * 60)
    print("🗄️  Database Configuration")
    print("=" * 60)
    
    database_url = os.environ.get("DATABASE_URL", "")
    
    if not database_url:
        print("ℹ️  DATABASE_URL not set (using SQLite)")
        print("   SQLite is fine for development, but use PostgreSQL for production")
        return True
    
    if "sqlite" in database_url.lower():
        print("ℹ️  Using SQLite database")
    elif "postgres" in database_url.lower():
        print("✅ Using PostgreSQL database")
    else:
        print(f"✅ Database configured: {database_url.split('@')[0]}@...")
    
    return True


def main():
    print("\n🔍 Gospread Backend Configuration Check\n")
    
    livekit_ok = check_livekit()
    r2_ok = check_r2()
    db_ok = check_database()
    
    print("\n" + "=" * 60)
    print("📊 Summary")
    print("=" * 60)
    
    all_ok = livekit_ok and r2_ok and db_ok
    
    if all_ok:
        print("✅ All systems configured correctly!")
        print("\n🚀 Audio Spaces should work properly")
        print("   - Hosts can create live rooms")
        print("   - Listeners can join and hear audio")
        print("   - Chat and moderation features enabled")
        if os.environ.get("R2_BUCKET_NAME"):
            print("   - Recordings will be saved to R2 storage")
        else:
            print("   - Recordings will be saved to local storage")
        return 0
    else:
        print("❌ Configuration issues found")
        print("\n🔧 Fix the issues above and run this script again")
        return 1


if __name__ == "__main__":
    sys.exit(main())
