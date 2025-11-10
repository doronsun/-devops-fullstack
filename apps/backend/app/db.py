import os
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, DeclarativeBase, Mapped, mapped_column
from sqlalchemy import Integer, Text, select

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@database:5432/appdb")

engine = create_async_engine(DATABASE_URL, echo=False, pool_pre_ping=True)
async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

class Base(DeclarativeBase): pass

class Note(Base):
    __tablename__ = "notes"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    text: Mapped[str] = mapped_column(Text)

async def init_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

async def fetch_notes():
    async with async_session() as s:
        res = await s.execute(select(Note).order_by(Note.id.desc()))
        return [{"id": n.id, "text": n.text} for n in res.scalars().all()]

async def create_note(text: str):
    async with async_session() as s:
        note = Note(text=text)
        s.add(note)
        await s.commit()
        await s.refresh(note)
        return {"id": note.id, "text": note.text}
