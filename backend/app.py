import asyncio
import json
import logging
import os
import re
import uuid
from time import monotonic
from datetime import datetime, timedelta
from typing import Literal, Optional
from urllib.error import HTTPError, URLError
from urllib.request import Request as URLRequest, urlopen

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from jose import JWTError, jwt
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, create_engine, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session, relationship

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./v9_properties.db")
logger = logging.getLogger(__name__)
APP_ENV = os.getenv("APP_ENV", "production").strip().lower()
JWT_SECRET = os.getenv("JWT_SECRET", "development-secret-change-in-production")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
PUBLIC_API_URL = (
    os.getenv("PUBLIC_API_URL")
    or os.getenv("RENDER_EXTERNAL_URL")
    or "http://localhost:8000"
).rstrip("/")
UPLOAD_DIR = os.getenv("UPLOAD_DIR", os.path.join(os.path.dirname(__file__), "uploads"))
DEMO_IMAGE_DIR = os.path.join(os.path.dirname(__file__), "demo_images")
DEMO_PROPERTY_IMAGES = {
    "v9-demo-bogadi.svg",
    "v9-demo-vijayanagar.svg",
    "v9-demo-hebbal.svg",
    "listing-test-plot.svg",
    "listing-dattagalli-villa.svg",
    "listing-vijayanagar-house.svg",
    "listing-photo-demo-villa.svg",
    "listing-browser-demo-home.svg",
}
MAX_PROPERTY_IMAGES = 8
MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024
os.makedirs(UPLOAD_DIR, exist_ok=True)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

class Base(DeclarativeBase):
    pass

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    full_name: Mapped[str] = mapped_column(String(150))
    email: Mapped[Optional[str]] = mapped_column(String(255), unique=True, nullable=True)
    phone: Mapped[str] = mapped_column(String(20), unique=True)
    password_hash: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    google_id: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    auth_provider: Mapped[str] = mapped_column(String(30), default="password")
    role: Mapped[str] = mapped_column(String(30), default="seller")
    account_status: Mapped[str] = mapped_column(String(30), default="active")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Property(Base):
    __tablename__ = "properties"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    property_code: Mapped[str] = mapped_column(String(30), unique=True, index=True)
    title: Mapped[str] = mapped_column(String(255))
    category: Mapped[str] = mapped_column(String(50))
    property_type: Mapped[str] = mapped_column(String(50))
    description: Mapped[str] = mapped_column(Text)
    location: Mapped[str] = mapped_column(String(255), index=True)
    district: Mapped[str] = mapped_column(String(100), default="Mysuru")
    area_sqft: Mapped[int] = mapped_column(Integer)
    expected_price: Mapped[int] = mapped_column(Integer)
    bedrooms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    bathrooms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    features: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    seller: Mapped[User] = relationship()
    approval_status: Mapped[str] = mapped_column(String(30), default="pending", index=True)
    availability_status: Mapped[str] = mapped_column(String(30), default="available")
    rejection_feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class PropertyImage(Base):
    __tablename__ = "property_images"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    property_id: Mapped[int] = mapped_column(ForeignKey("properties.id"), index=True)
    url: Mapped[str] = mapped_column(String(500))
    position: Mapped[int] = mapped_column(Integer, default=0)

class ContactMessage(Base):
    __tablename__ = "contact_messages"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(150))
    email: Mapped[str] = mapped_column(String(255))
    phone: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    subject: Mapped[str] = mapped_column(String(150))
    message: Mapped[str] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(30), default="new")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class PropertyEnquiry(Base):
    __tablename__ = "property_enquiries"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    property_id: Mapped[Optional[int]] = mapped_column(ForeignKey("properties.id"), nullable=True)
    buyer_name: Mapped[str] = mapped_column(String(150))
    buyer_email: Mapped[str] = mapped_column(String(255))
    buyer_phone: Mapped[str] = mapped_column(String(20))
    message: Mapped[str] = mapped_column(Text)
    enquiry_status: Mapped[str] = mapped_column(String(30), default="new")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

Base.metadata.create_all(engine)

def seed_demo_data():
    admin_email = os.getenv("ADMIN_EMAIL", "").strip()
    admin_password = os.getenv("ADMIN_PASSWORD", "")
    with Session(engine) as session:
        if admin_email and admin_password:
            admin = session.scalar(select(User).where(User.email == admin_email))
            if not admin:
                session.add(User(
                    full_name="V9 Properties Admin",
                    email=admin_email,
                    phone=os.getenv("ADMIN_PHONE", "6366915069"),
                    password_hash=pwd_context.hash(admin_password),
                    auth_provider="password",
                    role="admin",
                ))
        elif APP_ENV == "production":
            logger.warning("Admin account was not seeded; set ADMIN_EMAIL and ADMIN_PASSWORD.")

        if APP_ENV != "development":
            session.commit()
            return

        demo_seller = session.scalar(select(User).where(User.email == "demo.seller@v9properties.com"))
        seed_demo_listings = demo_seller is None
        if not demo_seller:
            demo_seller = User(
                full_name="Demo Property Seller",
                email="demo.seller@v9properties.com",
                phone="6366915001",
                password_hash=pwd_context.hash("Seller123!"),
                auth_provider="password",
                role="seller",
            )
            session.add(demo_seller)
            session.flush()

        demos = [
            {
                "code": "V9-DEMO-BOGADI",
                "title": "Premium Residential Villa in Bogadi",
                "category": "Residential",
                "type": "Villa",
                "location": "Bogadi",
                "area": 2400,
                "price": 18500000,
                "description": "A premium three-bedroom villa in a peaceful Bogadi residential area, close to schools, markets, and main roads.",
                "bedrooms": 3,
                "bathrooms": 3,
                "image": "v9-demo-bogadi.svg",
            },
            {
                "code": "V9-DEMO-VIJAYANAGAR",
                "title": "Modern Apartment in Vijayanagar",
                "category": "Residential",
                "type": "Apartment",
                "location": "Vijayanagar",
                "area": 1450,
                "price": 9200000,
                "description": "A well-maintained two-bedroom apartment with good ventilation and convenient access to Vijayanagar facilities.",
                "bedrooms": 2,
                "bathrooms": 2,
                "image": "v9-demo-vijayanagar.svg",
            },
            {
                "code": "V9-DEMO-HEBBAL",
                "title": "Residential Plot near Hebbal",
                "category": "Plots",
                "type": "Plot",
                "location": "Hebbal",
                "area": 1800,
                "price": 6800000,
                "description": "A clear-title residential plot in a developing Hebbal neighbourhood with easy access to Mysuru city.",
                "bedrooms": None,
                "bathrooms": None,
                "image": "v9-demo-hebbal.svg",
            },
        ]

        for demo in demos:
            existing = session.scalar(select(Property).where(Property.property_code == demo["code"]))
            if existing:
                has_image = session.scalar(
                    select(PropertyImage.id).where(PropertyImage.property_id == existing.id).limit(1)
                )
                if not has_image:
                    session.add(PropertyImage(
                        property_id=existing.id,
                        url=f"/property-demo-images/{demo['image']}",
                        position=0,
                    ))
                continue
            if not seed_demo_listings:
                continue
            property_record = Property(
                property_code=demo["code"],
                title=demo["title"],
                category=demo["category"],
                property_type=demo["type"],
                description=demo["description"],
                location=demo["location"],
                district="Mysuru",
                area_sqft=demo["area"],
                expected_price=demo["price"],
                bedrooms=demo["bedrooms"],
                bathrooms=demo["bathrooms"],
                seller_id=demo_seller.id,
                approval_status="approved",
                availability_status="available",
            )
            session.add(property_record)
            session.flush()
            session.add(PropertyImage(
                property_id=property_record.id,
                url=f"/property-demo-images/{demo['image']}",
                position=0,
            ))
        session.commit()

seed_demo_data()

app = FastAPI(title="V9 Properties API", version="1.0")

@app.get("/health")
def health():
    with engine.connect() as connection:
        connection.execute(select(1))
    return {"status": "ok"}

@app.get("/uploads/{filename}")
def uploaded_property_image(filename: str):
    match = re.fullmatch(r"([a-f0-9]{32})\.(jpg|png|webp)", filename)
    if not match:
        raise HTTPException(404, "Image not found")
    file_path = os.path.join(UPLOAD_DIR, filename)
    if not os.path.isfile(file_path):
        raise HTTPException(404, "Image not found")
    media_type = {"jpg": "image/jpeg", "png": "image/png", "webp": "image/webp"}[match.group(2)]
    return FileResponse(
        file_path,
        media_type=media_type,
        headers={
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff",
        },
    )

@app.get("/property-demo-images/{filename}")
def demo_property_image(filename: str):
    if filename not in DEMO_PROPERTY_IMAGES:
        raise HTTPException(404, "Image not found")
    file_path = os.path.join(DEMO_IMAGE_DIR, filename)
    if not os.path.isfile(file_path):
        raise HTTPException(404, "Image not found")
    return FileResponse(
        file_path,
        media_type="image/svg+xml",
        headers={"Cache-Control": "public, max-age=86400", "X-Content-Type-Options": "nosniff"},
    )
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SignupInput(BaseModel):
    full_name: str
    email: EmailStr
    phone: str
    password: str

class LoginInput(BaseModel):
    email: EmailStr
    password: str

class PropertyInput(BaseModel):
    title: str
    category: str
    property_type: str
    location: str
    area_sqft: int
    expected_price: int
    description: str
    bedrooms: Optional[int] = None
    bathrooms: Optional[int] = None
    seller_full_name: Optional[str] = None
    seller_phone: str
    seller_email: EmailStr

class ContactInput(BaseModel):
    name: str
    email: EmailStr
    phone: Optional[str] = None
    subject: str
    message: str

class PropertyEnquiryInput(BaseModel):
    property_id: Optional[int] = None
    buyer_name: str
    buyer_email: EmailStr
    buyer_phone: str
    message: str

class RejectionInput(BaseModel):
    feedback: str

class AssistantMessageInput(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1200)

class AssistantChatInput(BaseModel):
    messages: list[AssistantMessageInput]

def db():
    with Session(engine) as session:
        yield session

def token_for(user: User):
    payload = {"sub": str(user.id), "role": user.role, "exp": datetime.utcnow() + timedelta(hours=8)}
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def require_admin(authorization: Optional[str] = Header(None), session: Session = Depends(db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")
    try:
        payload = jwt.decode(authorization.split(" ", 1)[1], JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = session.get(User, int(payload["sub"]))
    except (JWTError, ValueError):
        raise HTTPException(401, "Invalid or expired token")
    if not user or user.role != "admin" or user.account_status != "active":
        raise HTTPException(403, "Administrator access required")
    return user

def require_user(authorization: Optional[str] = Header(None), session: Session = Depends(db)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")
    try:
        payload = jwt.decode(authorization.split(" ", 1)[1], JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = session.get(User, int(payload["sub"]))
    except (JWTError, ValueError):
        raise HTTPException(401, "Invalid or expired token")
    if not user or user.account_status != "active":
        raise HTTPException(403, "Account is not active")
    return user

APPROVED_LOCATIONS = {"mysuru","mysore","varuna","vijayanagar","hebbal","hootagalli","bogadi","jp nagar","dattagalli","kuvempunagar","siddhartha layout","nanjangud","hunsur"}
IMAGE_FORMATS = {
    "image/jpeg": (".jpg", lambda content: content.startswith(b"\xff\xd8\xff")),
    "image/png": (".png", lambda content: content.startswith(b"\x89PNG\r\n\x1a\n")),
    "image/webp": (".webp", lambda content: len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"),
}

def image_urls_by_property(session: Session, property_ids: list[int]):
    if not property_ids:
        return {}
    rows = session.scalars(
        select(PropertyImage)
        .where(PropertyImage.property_id.in_(property_ids))
        .order_by(PropertyImage.position, PropertyImage.id)
    ).all()
    result: dict[int, list[str]] = {property_id: [] for property_id in property_ids}
    for image in rows:
        result[image.property_id].append(f"{PUBLIC_API_URL}{image.url}")
    return result

def create_property_record(data: PropertyInput, session: Session):
    location = data.location.strip().lower()
    if not any(loc in location for loc in APPROVED_LOCATIONS):
        raise HTTPException(422, "Property location must be within Mysuru or an approved surrounding locality")
    seller = session.scalar(select(User).where(User.email == str(data.seller_email)))
    if not seller:
        seller = session.scalar(select(User).where(User.phone == data.seller_phone))
    if not seller:
        seller = User(
            full_name=(data.seller_full_name or "Property Seller").strip(),
            email=str(data.seller_email),
            phone=data.seller_phone,
            password_hash=None,
            auth_provider="seller_submission",
            role="seller",
        )
        session.add(seller)
        session.flush()
    elif seller.email is None:
        seller.email = str(data.seller_email)
    code = "V9-" + uuid.uuid4().hex[:8].upper()
    prop = Property(
        property_code=code,
        title=data.title,
        category=data.category,
        property_type=data.property_type,
        location=data.location,
        area_sqft=data.area_sqft,
        expected_price=data.expected_price,
        description=data.description,
        bedrooms=data.bedrooms,
        bathrooms=data.bathrooms,
        seller_id=seller.id,
    )
    session.add(prop)
    session.flush()
    return prop

@app.post("/api/auth/signup")
def signup(data: SignupInput, session: Session = Depends(db)):
    if session.scalar(select(User).where((User.email == str(data.email)) | (User.phone == data.phone))):
        raise HTTPException(409, "An account already exists for this email or phone")
    user = User(full_name=data.full_name, email=str(data.email), phone=data.phone, password_hash=pwd_context.hash(data.password))
    session.add(user); session.commit(); session.refresh(user)
    return {"access_token": token_for(user), "role": user.role}

@app.post("/api/auth/login")
def login(data: LoginInput, session: Session = Depends(db)):
    user = session.scalar(select(User).where(User.email == str(data.email)))
    if not user or not user.password_hash or not pwd_context.verify(data.password, user.password_hash):
        raise HTTPException(401, "Invalid email or password")
    if user.account_status != "active": raise HTTPException(403, "Account is not active")
    return {"access_token": token_for(user), "role": user.role}

@app.get("/api/properties")
def public_properties(session: Session = Depends(db)):
    rows = session.scalars(select(Property).where(Property.approval_status == "approved").order_by(Property.created_at.desc())).all()
    images = image_urls_by_property(session, [p.id for p in rows])
    return [{"id": p.id, "property_code": p.property_code, "title": p.title, "category": p.category, "property_type": p.property_type, "location": p.location, "district": p.district, "area_sqft": p.area_sqft, "description": p.description, "features": p.features, "availability_status": p.availability_status, "bedrooms": p.bedrooms, "bathrooms": p.bathrooms, "image_urls": images[p.id]} for p in rows]

@app.get("/api/properties/{property_code}")
def public_property_detail(property_code: str, session: Session = Depends(db)):
    prop = session.scalar(
        select(Property).where(
            Property.property_code == property_code.upper(),
            Property.approval_status == "approved",
        )
    )
    if not prop:
        raise HTTPException(404, "Property not found")
    images = image_urls_by_property(session, [prop.id])
    return {
        "id": prop.id,
        "property_code": prop.property_code,
        "title": prop.title,
        "category": prop.category,
        "property_type": prop.property_type,
        "location": prop.location,
        "district": prop.district,
        "area_sqft": prop.area_sqft,
        "description": prop.description,
        "features": prop.features,
        "availability_status": prop.availability_status,
        "bedrooms": prop.bedrooms,
        "bathrooms": prop.bathrooms,
        "image_urls": images[prop.id],
    }

@app.post("/api/properties")
def submit_property(data: PropertyInput, session: Session = Depends(db)):
    prop = create_property_record(data, session)
    session.commit()
    session.refresh(prop)
    return {"property_code": prop.property_code, "approval_status": "pending"}

@app.post("/api/properties/with-images")
async def submit_property_with_images(
    title: str = Form(...),
    category: str = Form(...),
    property_type: str = Form(...),
    location: str = Form(...),
    area_sqft: int = Form(...),
    expected_price: int = Form(...),
    description: str = Form(...),
    seller_full_name: str = Form(...),
    seller_phone: str = Form(...),
    seller_email: EmailStr = Form(...),
    bedrooms: Optional[int] = Form(None),
    bathrooms: Optional[int] = Form(None),
    images: list[UploadFile] = File(default=[]),
    session: Session = Depends(db),
):
    if len(images) > MAX_PROPERTY_IMAGES:
        raise HTTPException(413, f"A maximum of {MAX_PROPERTY_IMAGES} property photos can be uploaded")

    uploads: list[tuple[UploadFile, bytes, str]] = []
    try:
        for upload in images:
            content_type = upload.content_type or ""
            image_format = IMAGE_FORMATS.get(content_type)
            if not image_format:
                raise HTTPException(415, "Only JPEG, PNG, and WebP property photos are supported")
            content = await upload.read(MAX_IMAGE_SIZE_BYTES + 1)
            if len(content) > MAX_IMAGE_SIZE_BYTES:
                raise HTTPException(413, "Each property photo must be 5 MB or smaller")
            extension, matches_signature = image_format
            if not matches_signature(content):
                raise HTTPException(415, "The uploaded file does not match its declared image format")
            uploads.append((upload, content, extension))

        data = PropertyInput(
            title=title,
            category=category,
            property_type=property_type,
            location=location,
            area_sqft=area_sqft,
            expected_price=expected_price,
            description=description,
            bedrooms=bedrooms,
            bathrooms=bathrooms,
            seller_full_name=seller_full_name,
            seller_phone=seller_phone,
            seller_email=seller_email,
        )
        prop = create_property_record(data, session)
        saved_paths = []
        try:
            for position, (_, content, extension) in enumerate(uploads):
                filename = f"{uuid.uuid4().hex}{extension}"
                file_path = os.path.join(UPLOAD_DIR, filename)
                with open(file_path, "wb") as image_file:
                    image_file.write(content)
                saved_paths.append(file_path)
                session.add(PropertyImage(
                    property_id=prop.id,
                    url=f"/uploads/{filename}",
                    position=position,
                ))
            session.commit()
            session.refresh(prop)
        except Exception:
            session.rollback()
            for file_path in saved_paths:
                if os.path.exists(file_path):
                    os.remove(file_path)
            raise

        return {
            "property_code": prop.property_code,
            "approval_status": "pending",
            "image_urls": image_urls_by_property(session, [prop.id])[prop.id],
        }
    finally:
        for upload in images:
            await upload.close()

assistant_request_times: dict[str, list[float]] = {}

def enforce_assistant_rate_limit(client_key: str):
    now = monotonic()
    cutoff = now - 60
    active_requests = [timestamp for timestamp in assistant_request_times.get(client_key, []) if timestamp > cutoff]
    if len(active_requests) >= 8:
        raise HTTPException(429, "Please wait a moment before sending another message.")

    if client_key not in assistant_request_times and len(assistant_request_times) >= 1024:
        for address, timestamps in list(assistant_request_times.items()):
            if not any(timestamp > cutoff for timestamp in timestamps):
                del assistant_request_times[address]
        if len(assistant_request_times) >= 1024:
            raise HTTPException(429, "The assistant is temporarily busy. Please try again shortly.")

    active_requests.append(now)
    assistant_request_times[client_key] = active_requests

def request_openai_response(payload: dict, api_key: str):
    request = URLRequest(
        "https://api.openai.com/v1/responses",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=30) as response:
            result = json.loads(response.read())
            if not isinstance(result, dict):
                raise HTTPException(502, "The AI assistant returned an invalid response.")
            return result
    except HTTPError as error:
        logger.warning("OpenAI Responses API returned HTTP %s", error.code)
        raise HTTPException(502, "The AI assistant could not respond. Please try again.")
    except (URLError, TimeoutError) as error:
        logger.warning("OpenAI Responses API could not be reached: %s", error)
        raise HTTPException(503, "The AI assistant is temporarily unavailable.")
    except json.JSONDecodeError:
        logger.exception("OpenAI Responses API returned invalid JSON")
        raise HTTPException(502, "The AI assistant returned an invalid response.")

def openai_response_text(result: dict) -> str:
    output = result.get("output")
    if not isinstance(output, list):
        raise HTTPException(502, "The AI assistant returned an invalid response.")
    for item in output:
        if not isinstance(item, dict):
            continue
        content_items = item.get("content")
        if not isinstance(content_items, list):
            continue
        for content in content_items:
            if isinstance(content, dict) and content.get("type") == "output_text":
                text = content.get("text", "").strip()
                if text:
                    return text
    raise HTTPException(502, "The AI assistant returned an empty response.")

@app.post("/api/assistant/chat")
async def assistant_chat(data: AssistantChatInput, request: Request):
    if not data.messages or len(data.messages) > 12:
        raise HTTPException(422, "Send between 1 and 12 conversation messages.")
    if data.messages[-1].role != "user" or not data.messages[-1].content.strip():
        raise HTTPException(422, "The last conversation message must contain your question.")

    api_key = os.getenv("OPENAI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(503, "The AI assistant is not configured. Please contact V9 Properties.")

    client_key = request.client.host if request.client else "unknown"
    enforce_assistant_rate_limit(client_key)
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini").strip() or "gpt-4o-mini"
    instructions = (
        "You are V9 Properties' helpful, professional real-estate assistant for Mysuru, India. "
        "Be concise and friendly. You may explain that V9 Properties supports property buying, "
        "selling, approved listings, documentation coordination, and consultations in Mysuru and "
        "nearby areas. Do not invent live availability, prices, approvals, property details, or "
        "legal or financial guarantees. For current listings or a human response, direct the user "
        "to the website's Properties or Contact pages. Do not request passwords, payment details, "
        "identity documents, or other sensitive information."
    )
    payload = {
        "model": model,
        "store": False,
        "max_output_tokens": 350,
        "input": [
            {"role": "developer", "content": instructions},
            *[
                {"role": item.role, "content": item.content.strip()}
                for item in data.messages
            ],
        ],
    }
    result = await asyncio.to_thread(request_openai_response, payload, api_key)
    return {"reply": openai_response_text(result)}

@app.post("/api/contact")
def contact(data: ContactInput, session: Session = Depends(db)):
    message = ContactMessage(name=data.name, email=str(data.email), phone=data.phone, subject=data.subject, message=data.message)
    session.add(message); session.commit(); session.refresh(message)
    return {"id": message.id, "status": "received"}

@app.post("/api/admin/properties/{property_id}/approve")
def approve_property(property_id: int, admin: User = Depends(require_admin), session: Session = Depends(db)):
    prop = session.get(Property, property_id)
    if not prop: raise HTTPException(404, "Property not found")
    prop.approval_status = "approved"; prop.rejection_feedback = None
    session.commit(); return {"property_code": prop.property_code, "approval_status": "approved"}

@app.post("/api/admin/properties/{property_id}/reject")
def reject_property(property_id: int, data: RejectionInput, admin: User = Depends(require_admin), session: Session = Depends(db)):
    prop = session.get(Property, property_id)
    if not prop: raise HTTPException(404, "Property not found")
    prop.approval_status = "rejected"
    prop.rejection_feedback = data.feedback.strip()
    session.commit()
    return {"property_code": prop.property_code, "approval_status": "rejected"}

@app.delete("/api/admin/properties/{property_id}")
def delete_property(property_id: int, admin: User = Depends(require_admin), session: Session = Depends(db)):
    prop = session.get(Property, property_id)
    if not prop: raise HTTPException(404, "Property not found")
    property_code = prop.property_code
    images = session.scalars(select(PropertyImage).where(PropertyImage.property_id == property_id)).all()
    image_paths = []
    for image in images:
        filename = os.path.basename(image.url)
        if re.fullmatch(r"[a-f0-9]{32}\.(jpg|png|webp)", filename):
            image_paths.append(os.path.join(UPLOAD_DIR, filename))
    enquiries = session.scalars(
        select(PropertyEnquiry).where(PropertyEnquiry.property_id == property_id)
    ).all()
    for enquiry in enquiries:
        enquiry.property_id = None
    for image in images:
        session.delete(image)
    session.delete(prop)
    session.commit()
    for image_path in image_paths:
        if os.path.exists(image_path):
            os.remove(image_path)
    return {"deleted": True, "property_code": property_code}

@app.get("/api/admin/properties")
def admin_properties(admin: User = Depends(require_admin), session: Session = Depends(db)):
    rows = session.scalars(select(Property).order_by(Property.created_at.desc())).all()
    images = image_urls_by_property(session, [p.id for p in rows])
    return [{
        "id": p.id,
        "property_code": p.property_code,
        "title": p.title,
        "category": p.category,
        "property_type": p.property_type,
        "location": p.location,
        "area_sqft": p.area_sqft,
        "expected_price": p.expected_price,
        "description": p.description,
        "bedrooms": p.bedrooms,
        "bathrooms": p.bathrooms,
        "approval_status": p.approval_status,
        "availability_status": p.availability_status,
        "rejection_feedback": p.rejection_feedback,
        "image_urls": images[p.id],
        "seller": {
            "full_name": p.seller.full_name,
            "email": p.seller.email,
            "phone": p.seller.phone,
        },
    } for p in rows]

@app.get("/api/admin/dashboard")
def admin_dashboard(admin: User = Depends(require_admin), session: Session = Depends(db)):
    properties = session.scalars(select(Property)).all()
    users = session.scalars(select(User)).all()
    enquiries = session.scalars(select(PropertyEnquiry)).all()
    messages = session.scalars(select(ContactMessage)).all()
    return {
        "total_users": len(users),
        "total_properties": len(properties),
        "pending_properties": sum(p.approval_status == "pending" for p in properties),
        "approved_properties": sum(p.approval_status == "approved" for p in properties),
        "rejected_properties": sum(p.approval_status == "rejected" for p in properties),
        "total_enquiries": len(enquiries),
        "new_contact_messages": sum(m.status == "new" for m in messages),
    }

@app.get("/api/seller/properties")
def seller_properties(user: User = Depends(require_user), session: Session = Depends(db)):
    rows = session.scalars(select(Property).where(Property.seller_id == user.id).order_by(Property.created_at.desc())).all()
    return [{"id": p.id, "property_code": p.property_code, "title": p.title, "location": p.location, "approval_status": p.approval_status, "rejection_feedback": p.rejection_feedback} for p in rows]

@app.post("/api/property-enquiries")
def create_property_enquiry(data: PropertyEnquiryInput, session: Session = Depends(db)):
    enquiry = PropertyEnquiry(property_id=data.property_id, buyer_name=data.buyer_name, buyer_email=str(data.buyer_email), buyer_phone=data.buyer_phone, message=data.message)
    session.add(enquiry); session.commit(); session.refresh(enquiry)
    return {"id": enquiry.id, "status": "received"}
