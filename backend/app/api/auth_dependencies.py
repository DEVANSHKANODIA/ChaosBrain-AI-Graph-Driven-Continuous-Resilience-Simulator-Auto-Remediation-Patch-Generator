import hashlib
from datetime import datetime
from fastapi import Cookie, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from app.db.session import get_db
from app.models.auth import AuthSession, User


def hash_secret(value: str) -> str:
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def get_current_user_optional(
    request: Request,
    chaosbrain_session: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
) -> User | None:
    token = chaosbrain_session or request.headers.get("X-ChaosBrain-Session")
    if not token:
        return None
    session = db.query(AuthSession).filter(
        AuthSession.session_token_hash == hash_secret(token),
        AuthSession.revoked_at.is_(None),
        AuthSession.expires_at > datetime.utcnow(),
    ).first()
    if not session:
        return None
    user = db.query(User).filter(User.id == session.user_id, User.is_active.is_(True)).first()
    return user


def get_current_user(user: User | None = Depends(get_current_user_optional)) -> User:
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required")
    return user
