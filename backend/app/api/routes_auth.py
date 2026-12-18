import json
import logging
import secrets
from datetime import datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import get_db
from app.models.auth import (
    AuthSession,
    OAuthAccount,
    OAuthState,
    PasswordResetToken,
    User,
    UserPreferences,
    VerificationToken,
)
from app.services.email_service import send_email
from app.api.auth_dependencies import get_current_user, get_current_user_optional, hash_secret

router = APIRouter(prefix="/api/auth", tags=["authentication"])
logger = logging.getLogger(__name__)
ph = PasswordHasher()
_failed_logins: dict[str, list[datetime]] = {}


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=32)
    password: str = Field(min_length=10, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=32)


class UpdateMeRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    avatar_url: str | None = Field(default=None, max_length=2048)


def _clean_email(value: str) -> str:
    return str(value).strip().lower()


def _user_out(user: User, db: Session) -> dict:
    oauth = db.query(OAuthAccount).filter(OAuthAccount.user_id == user.id).all()
    providers = sorted({account.provider for account in oauth})
    prefs = db.query(UserPreferences).filter(UserPreferences.user_id == user.id).first()
    preferences = json.loads(prefs.preferences_json or "{}") if prefs else {}
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "avatar_url": user.avatar_url,
        "email_verified": bool(user.email_verified),
        "is_active": bool(user.is_active),
        "created_at": user.created_at.isoformat(),
        "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None,
        "providers": ["password"] if user.password_hash else [],
        "oauth_providers": providers,
        "preferences": preferences,
    }


def _set_auth_cookies(response: Response, session_token: str, csrf_token: str) -> None:
    expires = timedelta(hours=settings.session_ttl_hours)
    cookie_kwargs = {
        "httponly": True,
        "secure": settings.cookie_secure,
        "samesite": settings.cookie_samesite,
        "path": "/",
    }
    response.set_cookie("chaosbrain_session", session_token, max_age=int(expires.total_seconds()), expires=datetime.now(timezone.utc) + expires, **cookie_kwargs)
    response.set_cookie("chaosbrain_csrf", csrf_token, httponly=False, secure=settings.cookie_secure, samesite=settings.cookie_samesite, path="/")


def _clear_auth_cookies(response: Response) -> None:
    response.delete_cookie("chaosbrain_session", path="/")
    response.delete_cookie("chaosbrain_csrf", path="/")


def _create_session(db: Session, response: Response, user: User) -> None:
    db.query(AuthSession).filter(
        AuthSession.user_id == user.id,
        AuthSession.revoked_at.is_(None),
        AuthSession.expires_at <= datetime.utcnow(),
    ).update({"revoked_at": datetime.utcnow()})
    session_token = secrets.token_urlsafe(48)
    csrf_token = secrets.token_urlsafe(32)
    expires_at = datetime.utcnow() + timedelta(hours=settings.session_ttl_hours)
    db.add(AuthSession(
        user_id=user.id,
        session_token_hash=hash_secret(session_token),
        csrf_token_hash=hash_secret(csrf_token),
        expires_at=expires_at,
    ))
    user.last_login_at = datetime.utcnow()
    db.commit()
    _set_auth_cookies(response, session_token, csrf_token)


def _require_csrf(request: Request, db: Session, user: User) -> None:
    csrf_header = request.headers.get("X-CSRF-Token")
    csrf_cookie = request.cookies.get("chaosbrain_csrf")
    if not csrf_header or not csrf_cookie or csrf_header != csrf_cookie:
        raise HTTPException(status_code=403, detail="CSRF validation failed")
    token_hash = hash_secret(csrf_header)
    session = db.query(AuthSession).filter(
        AuthSession.user_id == user.id,
        AuthSession.revoked_at.is_(None),
        AuthSession.expires_at > datetime.utcnow(),
        AuthSession.csrf_token_hash == token_hash,
    ).first()
    if not session:
        raise HTTPException(status_code=403, detail="CSRF validation failed")


def _create_email_token(db: Session, user: User, model, ttl_hours: int) -> str:
    token = secrets.token_urlsafe(32)
    db.add(model(user_id=user.id, token_hash=hash_secret(token), expires_at=datetime.utcnow() + timedelta(hours=ttl_hours)))
    db.commit()
    return token


def _password_policy(password: str) -> None:
    if len(password) < 10 or not any(c.islower() for c in password) or not any(c.isupper() for c in password) or not any(c.isdigit() for c in password):
        raise HTTPException(status_code=400, detail="Password must be 10+ characters and include uppercase, lowercase, and a number")


@router.post("/register", status_code=201)
def register(payload: RegisterRequest, response: Response, db: Session = Depends(get_db)):
    _password_policy(payload.password)
    email = _clean_email(payload.email)
    existing = db.query(User).filter(User.email == email).first()
    if existing:
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(full_name=payload.full_name.strip(), email=email, password_hash=ph.hash(payload.password), email_verified=False)
    db.add(user)
    db.commit()
    db.refresh(user)
    token = _create_email_token(db, user, VerificationToken, 24)
    link = f"{settings.frontend_url.rstrip('/')}/verify-email?token={token}"
    send_email(email, "Verify your ChaosBrain email", f"Verify your account: {link}\nThis link expires in 24 hours.")
    return {"message": "Account created. Verify your email to finish setup.", "verification_required": True}


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email = _clean_email(payload.email)
    now = datetime.utcnow()
    attempts = [t for t in (_failed_logins.get(email, [])) if now - t < timedelta(minutes=15)]
    if len(attempts) >= 5:
        raise HTTPException(status_code=429, detail="Too many login attempts. Try again later.")
    user = db.query(User).filter(User.email == email).first()
    if not user or not user.password_hash or not user.is_active:
        _failed_logins[email] = attempts + [now]
        raise HTTPException(status_code=401, detail="Invalid email or password")
    try:
        ph.verify(user.password_hash, payload.password)
    except VerifyMismatchError:
        _failed_logins[email] = attempts + [now]
        raise HTTPException(status_code=401, detail="Invalid email or password")
    if not user.email_verified:
        raise HTTPException(status_code=403, detail="Email verification required")
    _failed_logins[email] = []
    _create_session(db, response, user)
    return _user_out(user, db)


@router.post("/logout")
def logout(request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    db.query(AuthSession).filter(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)).update({"revoked_at": datetime.utcnow()})
    db.commit()
    _clear_auth_cookies(response)
    return {"ok": True}


@router.get("/me")
def me(user: User | None = Depends(get_current_user_optional), db: Session = Depends(get_db)):
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return _user_out(user, db)


@router.patch("/me")
def update_me(payload: UpdateMeRequest, request: Request, response: Response, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.avatar_url is not None:
        user.avatar_url = payload.avatar_url.strip() or None
    user.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(user)
    return _user_out(user, db)


class PreferencesRequest(BaseModel):
    preferences: dict = Field(default_factory=dict)


@router.get("/me/preferences")
def get_preferences(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    record = db.query(UserPreferences).filter(UserPreferences.user_id == user.id).first()
    return {"preferences": json.loads(record.preferences_json or "{}") if record else {}}


@router.patch("/me/preferences")
def update_preferences(payload: PreferencesRequest, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    record = db.query(UserPreferences).filter(UserPreferences.user_id == user.id).first()
    if not record:
        record = UserPreferences(user_id=user.id, preferences_json=json.dumps(payload.preferences))
        db.add(record)
    else:
        record.preferences_json = json.dumps(payload.preferences)
        record.updated_at = datetime.utcnow()
    db.commit()
    return {"preferences": payload.preferences}


@router.post("/change-password")
def change_password(payload: ChangePasswordRequest, request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _require_csrf(request, db, user)
    if not user.password_hash:
        raise HTTPException(status_code=400, detail="Set a password by using password reset first")
    try:
        ph.verify(user.password_hash, payload.current_password)
    except VerifyMismatchError:
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    _password_policy(payload.new_password)
    user.password_hash = ph.hash(payload.new_password)
    db.commit()
    return {"ok": True}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == _clean_email(payload.email)).first()
    if user and user.is_active:
        token = _create_email_token(db, user, PasswordResetToken, 1)
        link = f"{settings.frontend_url.rstrip('/')}/reset-password?token={token}"
        send_email(user.email, "Reset your ChaosBrain password", f"Reset your password: {link}\nThis link expires in 1 hour.")
    return {"message": "If an account exists, password reset instructions have been sent"}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    _password_policy(payload.password)
    token_hash = hash_secret(payload.token)
    now = datetime.utcnow()
    reset = db.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash == token_hash,
        PasswordResetToken.used_at.is_(None),
        PasswordResetToken.expires_at > now,
    ).first()
    if not reset:
        raise HTTPException(status_code=400, detail="Reset link is invalid or expired")
    user = db.query(User).filter(User.id == reset.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="Reset link is invalid")
    user.password_hash = ph.hash(payload.password)
    user.email_verified = True
    reset.used_at = now
    db.query(AuthSession).filter(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)).update({"revoked_at": now})
    db.commit()
    return {"ok": True}


@router.post("/verify-email")
def verify_email(payload: VerifyEmailRequest, db: Session = Depends(get_db)):
    now = datetime.utcnow()
    record = db.query(VerificationToken).filter(
        VerificationToken.token_hash == hash_secret(payload.token),
        VerificationToken.used_at.is_(None),
        VerificationToken.expires_at > now,
    ).first()
    if not record:
        raise HTTPException(status_code=400, detail="Verification link is invalid or expired")
    user = db.query(User).filter(User.id == record.user_id).first()
    if not user:
        raise HTTPException(status_code=400, detail="Verification link is invalid")
    user.email_verified = True
    record.used_at = now
    db.commit()
    return {"ok": True}


@router.post("/resend-verification")
def resend_verification(payload: ResendVerificationRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == _clean_email(payload.email)).first()
    if user and not user.email_verified:
        token = _create_email_token(db, user, VerificationToken, 24)
        link = f"{settings.frontend_url.rstrip('/')}/verify-email?token={token}"
        send_email(user.email, "Verify your ChaosBrain email", f"Verify your account: {link}\nThis link expires in 24 hours.")
    return {"message": "If an account exists, a verification email has been sent"}


@router.get("/google/status")
def google_status():
    return {
        "configured": bool(settings.google_client_id and settings.google_client_secret),
    }


@router.get("/google")
def google_start(request: Request, db: Session = Depends(get_db)):
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the backend .env file.")
    state = secrets.token_urlsafe(32)
    nonce = secrets.token_urlsafe(32)
    db.add(OAuthState(
        state_hash=hash_secret(state),
        nonce_hash=hash_secret(nonce),
        expires_at=datetime.utcnow() + timedelta(minutes=10),
    ))
    db.commit()
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": settings.google_redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "prompt": "select_account",
    }
    return {"authorization_url": "https://accounts.google.com/o/oauth2/v2/auth?" + urlencode(params)}


@router.get("/google/callback")
def google_callback(
    code: str,
    state: str,
    db: Session = Depends(get_db),
):
    if not settings.google_client_id or not settings.google_client_secret:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured")
    now = datetime.utcnow()
    oauth_state = db.query(OAuthState).filter(
        OAuthState.state_hash == hash_secret(state),
        OAuthState.used_at.is_(None),
        OAuthState.expires_at > now,
    ).first()
    if not oauth_state:
        raise HTTPException(status_code=400, detail="Invalid or expired OAuth state")

    oauth_state.used_at = now
    db.commit()
    try:
        token_response = httpx.post(
            "https://oauth2.googleapis.com/token",
            data={
                "code": code,
                "client_id": settings.google_client_id,
                "client_secret": settings.google_client_secret,
                "redirect_uri": settings.google_redirect_uri,
                "grant_type": "authorization_code",
            },
            timeout=10,
        )
        token_response.raise_for_status()
        id_token_value = token_response.json()["id_token"]
        claims = id_token.verify_oauth2_token(
            id_token_value,
            google_requests.Request(),
            audience=settings.google_client_id,
        )
    except Exception as exc:
        if isinstance(exc, httpx.HTTPStatusError):
            provider_error = None
            try:
                error_payload = exc.response.json()
                if isinstance(error_payload, dict):
                    provider_error = error_payload.get("error")
            except ValueError:
                pass
            logger.warning(
                "Google token exchange failed: HTTP %s, provider error=%s",
                exc.response.status_code,
                str(provider_error)[:80] if provider_error else "unknown",
            )
        else:
            error_message = str(exc)
            for value in (settings.google_client_secret, settings.google_client_id, code):
                if value:
                    error_message = error_message.replace(value, "[redacted]")
            logger.warning(
                "Google OAuth callback failed (%s): %s",
                type(exc).__name__,
                error_message[:300],
            )
        raise HTTPException(status_code=401, detail="Google authentication failed") from exc

    nonce = claims.get("nonce")
    if not nonce or oauth_state.nonce_hash != hash_secret(str(nonce)):
        raise HTTPException(status_code=400, detail="Invalid OAuth nonce")
    if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(status_code=401, detail="Invalid Google identity issuer")
    if claims.get("email_verified") is not True:
        raise HTTPException(status_code=400, detail="A verified Google email is required")

    subject = str(claims.get("sub") or "")
    email = _clean_email(str(claims.get("email") or ""))
    if not subject or not email:
        raise HTTPException(status_code=400, detail="Google did not provide a verified identity")

    oauth = db.query(OAuthAccount).filter(
        OAuthAccount.provider == "google",
        OAuthAccount.provider_user_id == subject,
    ).first()
    if oauth:
        user = db.query(User).filter(User.id == oauth.user_id).first()
    else:
        user = db.query(User).filter(User.email == email).first()
        if user:
            # Link only after Google has verified the email. This also prevents duplicate accounts.
            if not user.email_verified:
                raise HTTPException(status_code=409, detail="This email belongs to an unverified account")
        else:
            user = User(
                full_name=str(claims.get("name") or email.split("@")[0]),
                email=email,
                password_hash=None,
                avatar_url=claims.get("picture"),
                email_verified=True,
            )
            db.add(user)
            db.commit()
            db.refresh(user)
        db.add(OAuthAccount(
            user_id=user.id,
            provider="google",
            provider_user_id=subject,
            provider_email=email,
        ))
        db.commit()

    if not user or not user.is_active:
        raise HTTPException(status_code=403, detail="Account is inactive")
    user.email_verified = True
    if not user.avatar_url and claims.get("picture"):
        user.avatar_url = claims["picture"]
    db.commit()
    redirect = RedirectResponse(url=f"{settings.frontend_url.rstrip('/')}/dashboard", status_code=302)
    _create_session(db, redirect, user)
    return redirect
