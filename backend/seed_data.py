
from database import SessionLocal
from models import RainfallData, DrainageData, FloodAlert

db = SessionLocal()

try:
    rainfall = RainfallData(
        location="Hyderabad",
        rainfall=85
    )

    drainage = DrainageData(
        location="Hyderabad",
        drainage_capacity=40,
        condition="Needs monitoring"
    )

    alert = FloodAlert(
        location="Hyderabad",
        risk_level="High",
        message="High flood risk detected"
    )

    db.add_all([rainfall, drainage, alert])
    db.commit()

    print("Sample data inserted successfully!")

except Exception as e:
    db.rollback()
    print("Error:", e)

finally:
    db.close()
