import hmac
from fastapi import Header, HTTPException, status
from pydantic import BaseModel
from app.core.config import get_settings


class ServiceUserContext(BaseModel):
    user_id: str
    role: str


def verify_internal_service(
    x_internal_secret: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
    x_user_role: str | None = Header(default=None),
) -> ServiceUserContext:
    settings = get_settings()
    if not x_internal_secret or not hmac.compare_digest(
        x_internal_secret, settings.internal_service_secret
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid internal service credentials",
        )
    if not x_user_id or not x_user_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Missing propagated user identity context",
        )
    return ServiceUserContext(user_id=x_user_id, role=x_user_role)
