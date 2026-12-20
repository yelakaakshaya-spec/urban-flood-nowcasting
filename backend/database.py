
import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, declarative_base

# Load database settings from the .env file
load_dotenv()

# Check that required settings are available
required_vars = ["DB_USERNAME", "DB_PASSWORD", "DB_NAME"]

missing = [
    name for name in required_vars
    if not os.getenv(name)
]

if missing:
    raise RuntimeError(
        "Missing required database settings in .env: "
        + ", ".join(missing)
    )

# Build the database connection URL safely
DATABASE_URL = URL.create(
    drivername="mysql+pymysql",
    username=os.getenv("DB_USERNAME"),
    password=os.getenv("DB_PASSWORD"),
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", "3306")),
    database=os.getenv("DB_NAME")
)

# Create database engine
engine = create_engine(DATABASE_URL, echo=False)

# Create database session
SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine
)

# Base class for database models
Base = declarative_base()


# Database connection dependency for FastAPI
def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()
