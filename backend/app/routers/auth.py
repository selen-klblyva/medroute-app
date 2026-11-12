"""Router: auth."""
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlmodel import Session, select

from app.auth import client_ip, create_token, rate_limiter, verify_password
from app.config import get_settings
from app.db import get_session
from app.models import User
from app.schemas import LoginIn

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
def login(body: LoginIn, request: Request, session: Session = Depends(get_session)) -> dict:
    rate_limiter.check("login", client_ip(request), get_settings().login_rate_limit)
    user = session.exec(select(User).where(User.email == body.email.lower())).first()
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    return {
        "access_token": create_token(user), "token_type": "bearer",
        "user": {"id": user.id, "email": user.email, "full_name": user.full_name,
                 "role": user.role, "hospital_id": user.hospital_id,
                 "ambulance_id": user.ambulance_id, "locale": user.locale},
    }
