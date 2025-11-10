from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
from .db import init_db, fetch_notes, create_note

app = FastAPI()

class NoteIn(BaseModel):
    text: str

class NoteOut(BaseModel):
    id: int
    text: str

@app.on_event("startup")
async def startup():
    await init_db()

@app.get("/healthz")
async def healthz():
    return {"ok": True}

@app.get("/api/notes", response_model=list[NoteOut])
async def get_notes():
    return await fetch_notes()

@app.post("/api/notes", response_model=NoteOut)
async def post_note(note: NoteIn):
    if not note.text.strip():
        raise HTTPException(status_code=400, detail="Empty text")
    return await create_note(note.text)
@app.get("/api/healthz")
async def healthz_api():
    return {"ok": True}
