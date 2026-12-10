"""FastAPI database session dependency."""

from typing import Generator

from sqlalchemy.orm import Session

from python.db.session import get_session


def get_db() -> Generator[Session, None, None]:
    """Yields a transactional SQLAlchemy session."""
    with get_session() as session:
        yield session
