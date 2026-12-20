
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy import desc

from database import engine, Base, get_db
from models import RainfallData, DrainageData, FloodAlert
from prediction import calculate_flood_risk


# Create database tables if they do not already exist
Base.metadata.create_all(bind=engine)


# Initialize FastAPI application
app = FastAPI(
    title="Urban Flood Nowcasting System API",
    description="Backend API for rainfall, drainage and urban flood-risk monitoring.",
    version="1.4.0"
)


# CORS configuration for local frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"]
)


# Request models
class RainfallInput(BaseModel):
    location: str = Field(min_length=1, max_length=100)
    rainfall: float = Field(ge=0, le=1000)


class DrainageInput(BaseModel):
    location: str = Field(min_length=1, max_length=100)
    drainage_capacity: float = Field(ge=0, le=100)
    water_level: float = Field(ge=0, le=1000)
    condition: str = Field(min_length=1, max_length=100)


# --------------------------------------------------
# LOCATION-BASED FLOOD-RISK PREDICTION
# --------------------------------------------------

def get_location_prediction(db: Session, location: str):

    rainfall_data = (
        db.query(RainfallData)
        .filter(RainfallData.location == location)
        .order_by(
            desc(RainfallData.recorded_at),
            desc(RainfallData.id)
        )
        .first()
    )

    drainage_data = (
        db.query(DrainageData)
        .filter(DrainageData.location == location)
        .order_by(
            desc(DrainageData.recorded_at),
            desc(DrainageData.id)
        )
        .first()
    )

    if not rainfall_data or not drainage_data:
        return None

    # Water level is stored for monitoring but is not
    # currently included in the flood-risk calculation.
    prediction = calculate_flood_risk(
        rainfall=rainfall_data.rainfall,
        drainage_capacity=drainage_data.drainage_capacity,
        condition=drainage_data.condition
    )

    return {
        "location": location,
        "rainfall": rainfall_data.rainfall,
        "rainfall_unit": "mm",
        "drainage_capacity": drainage_data.drainage_capacity,
        "water_level": drainage_data.water_level,
        "water_level_unit": "cm",
        "drainage_condition": drainage_data.condition,
        "risk_level": prediction["risk_level"],
        "score": prediction["score"],
        "reasons": prediction["reasons"],
        "data_type": "Rule-based sample estimate"
    }


def get_latest_prediction(db: Session):

    latest_rainfall = (
        db.query(RainfallData)
        .order_by(
            desc(RainfallData.recorded_at),
            desc(RainfallData.id)
        )
        .first()
    )

    if not latest_rainfall:
        raise HTTPException(
            status_code=404,
            detail="No rainfall data available."
        )

    prediction = get_location_prediction(
        db,
        latest_rainfall.location
    )

    if prediction is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Matching rainfall and drainage data not available "
                f"for {latest_rainfall.location}."
            )
        )

    return prediction


# --------------------------------------------------
# AUTOMATIC FLOOD ALERT GENERATION
# --------------------------------------------------

def create_flood_alert(db: Session, location: str):

    prediction = get_location_prediction(db, location)

    if prediction is None:
        return None

    message = (
        f"{prediction['risk_level']} flood risk detected. "
        f"Reasons: {', '.join(prediction['reasons'])}"
    )

    alert = FloodAlert(
        location=location,
        risk_level=prediction["risk_level"],
        message=message
    )

    db.add(alert)

    return prediction


# --------------------------------------------------
# HOME
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "Welcome to the Urban Flood Nowcasting System API",
        "status": "Running",
        "version": "1.4.0",
        "documentation": "/docs"
    }


# --------------------------------------------------
# DASHBOARD
# --------------------------------------------------

@app.get("/api/dashboard")
def get_dashboard(db: Session = Depends(get_db)):

    prediction = get_latest_prediction(db)

    alerts = (
        db.query(FloodAlert)
        .filter(FloodAlert.location == prediction["location"])
        .order_by(
            desc(FloodAlert.created_at),
            desc(FloodAlert.id)
        )
        .limit(5)
        .all()
    )

    recent_alerts = []

    for alert in alerts:
        recent_alerts.append({
            "location": alert.location,
            "message": alert.message,
            "severity": alert.risk_level,
            "created_at": alert.created_at.isoformat()
        })

    return {
        "location": prediction["location"],
        "rainfall": {
            "value": prediction["rainfall"],
            "unit": prediction["rainfall_unit"]
        },
        "drainage": {
            "capacity": prediction["drainage_capacity"],
            "water_level": prediction["water_level"],
            "water_level_unit": "cm",
            "condition": prediction["drainage_condition"]
        },
        "flood_risk": {
            "risk_level": prediction["risk_level"],
            "score": prediction["score"],
            "reasons": prediction["reasons"]
        },
        "recent_alerts": recent_alerts,
        "data_type": prediction["data_type"]
    }


# --------------------------------------------------
# RAINFALL ENDPOINTS
# --------------------------------------------------

@app.get("/api/rainfall")
def get_rainfall(db: Session = Depends(get_db)):

    rainfall = (
        db.query(RainfallData)
        .order_by(
            desc(RainfallData.recorded_at),
            desc(RainfallData.id)
        )
        .first()
    )

    if not rainfall:
        raise HTTPException(
            status_code=404,
            detail="No rainfall data available."
        )

    return {
        "location": rainfall.location,
        "rainfall": rainfall.rainfall,
        "unit": "mm",
        "recorded_at": rainfall.recorded_at.isoformat(),
        "data_type": "Sample data"
    }


@app.post("/api/rainfall")
def add_rainfall(
    data: RainfallInput,
    db: Session = Depends(get_db)
):

    location = data.location.strip()

    if not location:
        raise HTTPException(
            status_code=422,
            detail="Location cannot be empty."
        )

    rainfall = RainfallData(
        location=location,
        rainfall=data.rainfall
    )

    try:
        db.add(rainfall)
        db.flush()

        prediction = create_flood_alert(db, location)

        db.commit()

        if prediction:
            risk_level = prediction["risk_level"]
            alert_message = f"{risk_level} flood risk alert generated."
        else:
            risk_level = None
            alert_message = (
                "Rainfall saved. Add matching drainage data "
                "to calculate flood risk and generate an alert."
            )

        return {
            "message": "Rainfall data added successfully.",
            "location": location,
            "rainfall": data.rainfall,
            "risk_level": risk_level,
            "alert_message": alert_message
        }

    except Exception:
        db.rollback()
        raise


@app.get("/api/rainfall/history")
def get_rainfall_history(
    limit: int = 50,
    location: str = None,
    db: Session = Depends(get_db)
):

    if limit < 1 or limit > 500:
        raise HTTPException(
            status_code=422,
            detail="Limit must be between 1 and 500."
        )

    query = db.query(RainfallData)

    if location:
        query = query.filter(
            RainfallData.location == location.strip()
        )

    records = (
        query
        .order_by(
            desc(RainfallData.recorded_at),
            desc(RainfallData.id)
        )
        .limit(limit)
        .all()
    )

    history = []

    for record in records:
        history.append({
            "location": record.location,
            "rainfall": record.rainfall,
            "unit": "mm",
            "recorded_at": record.recorded_at.isoformat()
        })

    return {
        "total_records": len(history),
        "history": history
    }


# --------------------------------------------------
# DRAINAGE ENDPOINTS
# --------------------------------------------------

@app.get("/api/drainage")
def get_drainage(db: Session = Depends(get_db)):

    drainage = (
        db.query(DrainageData)
        .order_by(
            desc(DrainageData.recorded_at),
            desc(DrainageData.id)
        )
        .first()
    )

    if not drainage:
        raise HTTPException(
            status_code=404,
            detail="No drainage data available."
        )

    return {
        "location": drainage.location,
        "drainage_capacity": drainage.drainage_capacity,
        "water_level": drainage.water_level,
        "water_level_unit": "cm",
        "condition": drainage.condition,
        "recorded_at": drainage.recorded_at.isoformat(),
        "data_type": "Sample data"
    }


@app.post("/api/drainage")
def add_drainage(
    data: DrainageInput,
    db: Session = Depends(get_db)
):

    location = data.location.strip()

    if not location:
        raise HTTPException(
            status_code=422,
            detail="Location cannot be empty."
        )

    drainage = DrainageData(
        location=location,
        drainage_capacity=data.drainage_capacity,
        water_level=data.water_level,
        condition=data.condition
    )

    try:
        db.add(drainage)
        db.flush()

        prediction = create_flood_alert(db, location)

        db.commit()

        if prediction:
            risk_level = prediction["risk_level"]
            alert_message = f"{risk_level} flood risk alert generated."
        else:
            risk_level = None
            alert_message = (
                "Drainage data saved. Add matching rainfall data "
                "to calculate flood risk and generate an alert."
            )

        return {
            "message": "Drainage data added successfully.",
            "location": location,
            "drainage_capacity": data.drainage_capacity,
            "water_level": data.water_level,
            "water_level_unit": "cm",
            "condition": data.condition,
            "risk_level": risk_level,
            "alert_message": alert_message
        }

    except Exception:
        db.rollback()
        raise


@app.get("/api/drainage/history")
def get_drainage_history(
    limit: int = 50,
    location: str = None,
    db: Session = Depends(get_db)
):

    if limit < 1 or limit > 500:
        raise HTTPException(
            status_code=422,
            detail="Limit must be between 1 and 500."
        )

    query = db.query(DrainageData)

    if location:
        query = query.filter(
            DrainageData.location == location.strip()
        )

    records = (
        query
        .order_by(
            desc(DrainageData.recorded_at),
            desc(DrainageData.id)
        )
        .limit(limit)
        .all()
    )

    history = []

    for record in records:
        history.append({
            "location": record.location,
            "drainage_capacity": record.drainage_capacity,
            "water_level": record.water_level,
            "water_level_unit": "cm",
            "condition": record.condition,
            "recorded_at": record.recorded_at.isoformat()
        })

    return {
        "total_records": len(history),
        "history": history
    }


# --------------------------------------------------
# FLOOD-RISK ENDPOINTS
# --------------------------------------------------

@app.get("/api/flood-risk")
def get_flood_risk(db: Session = Depends(get_db)):
    return get_latest_prediction(db)


@app.get("/api/flood-risk/{location}")
def get_flood_risk_by_location(
    location: str,
    db: Session = Depends(get_db)
):

    location = location.strip()

    if not location:
        raise HTTPException(
            status_code=422,
            detail="Location cannot be empty."
        )

    prediction = get_location_prediction(db, location)

    if prediction is None:
        raise HTTPException(
            status_code=404,
            detail=(
                f"Rainfall and drainage data are required "
                f"for {location} before flood risk can be calculated."
            )
        )

    return prediction


# --------------------------------------------------
# ALERTS
# --------------------------------------------------

@app.get("/api/alerts")
def get_alerts(db: Session = Depends(get_db)):

    alerts = (
        db.query(FloodAlert)
        .order_by(
            desc(FloodAlert.created_at),
            desc(FloodAlert.id)
        )
        .limit(50)
        .all()
    )

    result = []

    for alert in alerts:
        result.append({
            "id": alert.id,
            "location": alert.location,
            "message": alert.message,
            "severity": alert.risk_level,
            "status": alert.status,
            "created_at": alert.created_at.isoformat()
        })

    return {
        "total_alerts": len(result),
        "alerts": result
    }


@app.put("/api/alerts/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: int,
    db: Session = Depends(get_db)
):

    alert = (
        db.query(FloodAlert)
        .filter(FloodAlert.id == alert_id)
        .first()
    )

    if alert is None:
        raise HTTPException(
            status_code=404,
            detail="Alert not found."
        )

    if alert.status == "Acknowledged":
        return {
            "message": "Alert has already been acknowledged.",
            "id": alert.id,
            "status": alert.status
        }

    alert.status = "Acknowledged"

    try:
        db.commit()
        db.refresh(alert)

        return {
            "message": "Alert acknowledged successfully.",
            "id": alert.id,
            "status": alert.status
        }

    except Exception:
        db.rollback()
        raise


# --------------------------------------------------
# LOCATION-WISE FLOOD RISK MONITORING
# --------------------------------------------------

@app.get("/api/locations")
def get_all_locations(db: Session = Depends(get_db)):

    rainfall_locations = (
        db.query(RainfallData.location)
        .distinct()
        .all()
    )

    locations = []

    for item in rainfall_locations:
        location = item[0]
        prediction = get_location_prediction(db, location)

        if prediction is not None:
            locations.append({
                "location": prediction["location"],
                "rainfall": prediction["rainfall"],
                "rainfall_unit": prediction["rainfall_unit"],
                "drainage_capacity": prediction["drainage_capacity"],
                "water_level": prediction["water_level"],
                "water_level_unit": "cm",
                "drainage_condition": prediction["drainage_condition"],
                "risk_level": prediction["risk_level"],
                "score": prediction["score"],
                "reasons": prediction["reasons"]
            })

    return {
        "total_locations": len(locations),
        "locations": locations,
        "data_type": "Rule-based sample estimate"
    }


# --------------------------------------------------
# RAINFALL TREND ANALYSIS
# --------------------------------------------------

@app.get("/api/rainfall/trend/{location}")
def get_rainfall_trend(
    location: str,
    limit: int = 10,
    db: Session = Depends(get_db)
):

    location = location.strip()

    if not location:
        raise HTTPException(
            status_code=422,
            detail="Location cannot be empty."
        )

    if limit < 2 or limit > 500:
        raise HTTPException(
            status_code=422,
            detail="Limit must be between 2 and 500."
        )

    records = (
        db.query(RainfallData)
        .filter(RainfallData.location == location)
        .order_by(
            desc(RainfallData.recorded_at),
            desc(RainfallData.id)
        )
        .limit(limit)
        .all()
    )

    if len(records) < 2:
        raise HTTPException(
            status_code=404,
            detail="At least two rainfall records are required to analyse the trend."
        )

    records.reverse()

    rainfall_values = [record.rainfall for record in records]

    first_rainfall = rainfall_values[0]
    latest_rainfall = rainfall_values[-1]

    average_rainfall = sum(rainfall_values) / len(rainfall_values)
    change = latest_rainfall - first_rainfall

    percentage_change = (
        (change / first_rainfall) * 100
        if first_rainfall != 0
        else None
    )

    if change > 0:
        trend = "Increasing"
    elif change < 0:
        trend = "Decreasing"
    else:
        trend = "Stable"

    history = []

    for record in records:
        history.append({
            "rainfall": record.rainfall,
            "unit": "mm",
            "recorded_at": record.recorded_at.isoformat()
        })

    return {
        "location": location,
        "total_records": len(records),
        "first_rainfall": first_rainfall,
        "latest_rainfall": latest_rainfall,
        "average_rainfall": round(average_rainfall, 2),
        "change": round(change, 2),
        "percentage_change": (
            round(percentage_change, 2)
            if percentage_change is not None
            else None
        ),
        "trend": trend,
        "history": history,
        "data_type": "Historical sample data analysis"
    }


# --------------------------------------------------
# DRAINAGE CONDITION ANALYSIS
# --------------------------------------------------

@app.get("/api/drainage/analysis")
def get_drainage_analysis(db: Session = Depends(get_db)):

    drainage_locations = (
        db.query(DrainageData.location)
        .distinct()
        .all()
    )

    analysis = []

    blocked_count = 0
    monitoring_count = 0
    adequate_count = 0
    total_capacity = 0

    for item in drainage_locations:

        location = item[0]

        drainage = (
            db.query(DrainageData)
            .filter(DrainageData.location == location)
            .order_by(
                desc(DrainageData.recorded_at),
                desc(DrainageData.id)
            )
            .first()
        )

        if not drainage:
            continue

        condition = (drainage.condition or "").strip().lower()
        capacity = drainage.drainage_capacity

        if condition in ["blocked", "poor"]:
            status = "Poor"
            blocked_count += 1

        elif condition in ["needs monitoring", "moderate"]:
            status = "Needs Monitoring"
            monitoring_count += 1

        elif condition in ["good", "excellent"]:
            status = "Adequate"
            adequate_count += 1

        else:
            status = "Unclassified"

        total_capacity += capacity

        analysis.append({
            "location": location,
            "drainage_capacity": capacity,
            "water_level": drainage.water_level,
            "water_level_unit": "cm",
            "condition": drainage.condition,
            "status": status
        })

    total_locations = len(analysis)

    average_capacity = (
        total_capacity / total_locations
        if total_locations > 0
        else 0
    )

    return {
        "total_locations": total_locations,
        "blocked_or_poor": blocked_count,
        "needs_monitoring": monitoring_count,
        "adequate": adequate_count,
        "unclassified": (
            total_locations
            - blocked_count
            - monitoring_count
            - adequate_count
        ),
        "average_drainage_capacity": round(average_capacity, 2),
        "locations": analysis,
        "data_type": "Sample drainage data analysis"
    }


# --------------------------------------------------
# COMBINED MONITORING SUMMARY
# --------------------------------------------------

@app.get("/api/monitoring/summary")
def get_monitoring_summary(db: Session = Depends(get_db)):

    rainfall_locations = (
        db.query(RainfallData.location)
        .distinct()
        .all()
    )

    locations_summary = []

    total_rainfall = 0
    total_drainage_capacity = 0

    high_risk_count = 0
    medium_risk_count = 0
    low_risk_count = 0
    poor_drainage_count = 0

    for item in rainfall_locations:

        location = item[0]
        prediction = get_location_prediction(db, location)

        if prediction is None:
            continue

        rainfall = prediction["rainfall"]
        drainage_capacity = prediction["drainage_capacity"]
        risk_level = prediction["risk_level"]

        total_rainfall += rainfall
        total_drainage_capacity += drainage_capacity

        if risk_level == "High":
            high_risk_count += 1
        elif risk_level == "Medium":
            medium_risk_count += 1
        elif risk_level == "Low":
            low_risk_count += 1

        condition = (
            prediction["drainage_condition"] or ""
        ).strip().lower()

        if condition in ["blocked", "poor"]:
            poor_drainage_count += 1

        locations_summary.append({
            "location": location,
            "rainfall": rainfall,
            "drainage_capacity": drainage_capacity,
            "water_level": prediction["water_level"],
            "water_level_unit": "cm",
            "drainage_condition": prediction["drainage_condition"],
            "risk_level": risk_level,
            "risk_score": prediction["score"]
        })

    total_locations = len(locations_summary)

    if total_locations > 0:
        average_rainfall = total_rainfall / total_locations
        average_drainage_capacity = (
            total_drainage_capacity / total_locations
        )
    else:
        average_rainfall = 0
        average_drainage_capacity = 0

    recent_alerts = (
        db.query(FloodAlert)
        .order_by(
            desc(FloodAlert.created_at),
            desc(FloodAlert.id)
        )
        .limit(5)
        .all()
    )

    alerts_summary = []

    for alert in recent_alerts:
        alerts_summary.append({
            "location": alert.location,
            "risk_level": alert.risk_level,
            "message": alert.message,
            "created_at": alert.created_at.isoformat()
        })

    return {
        "total_monitored_locations": total_locations,
        "average_rainfall": round(average_rainfall, 2),
        "rainfall_unit": "mm",
        "average_drainage_capacity": round(
            average_drainage_capacity, 2
        ),
        "risk_summary": {
            "high": high_risk_count,
            "medium": medium_risk_count,
            "low": low_risk_count
        },
        "poor_drainage_locations": poor_drainage_count,
        "locations": locations_summary,
        "recent_alerts": alerts_summary,
        "data_type": "Rule-based sample monitoring summary"
    }

# --------------------------------------------------
# DRAINAGE TREND ANALYSIS
# --------------------------------------------------

@app.get("/api/drainage/trend/{location}")
def get_drainage_trend(
    location: str,
    limit: int = 10,
    db: Session = Depends(get_db)
):

    location = location.strip()

    if not location:
        raise HTTPException(
            status_code=422,
            detail="Location cannot be empty."
        )

    if limit < 2 or limit > 500:
        raise HTTPException(
            status_code=422,
            detail="Limit must be between 2 and 500."
        )

    records = (
        db.query(DrainageData)
        .filter(DrainageData.location == location)
        .order_by(
            desc(DrainageData.recorded_at),
            desc(DrainageData.id)
        )
        .limit(limit)
        .all()
    )

    if len(records) < 2:
        raise HTTPException(
            status_code=404,
            detail="At least two drainage records are required."
        )

    # Reverse records to get oldest-to-newest order.
    records.reverse()

    capacity_values = [
        record.drainage_capacity for record in records
    ]

    water_level_values = [
        record.water_level for record in records
        if record.water_level is not None
    ]

    first_capacity = capacity_values[0]
    latest_capacity = capacity_values[-1]

    capacity_change = latest_capacity - first_capacity

    if capacity_change > 0:
        capacity_trend = "Increasing"
    elif capacity_change < 0:
        capacity_trend = "Decreasing"
    else:
        capacity_trend = "Stable"

    average_capacity = (
        sum(capacity_values) / len(capacity_values)
    )

    # Analyse water level only when at least two
    # readings have actually been recorded.
    if len(water_level_values) >= 2:

        first_water_level = water_level_values[0]
        latest_water_level = water_level_values[-1]

        water_level_change = (
            latest_water_level - first_water_level
        )

        if water_level_change > 0:
            water_level_trend = "Rising"
        elif water_level_change < 0:
            water_level_trend = "Falling"
        else:
            water_level_trend = "Stable"

        average_water_level = (
            sum(water_level_values) /
            len(water_level_values)
        )

    else:
        first_water_level = (
            water_level_values[0]
            if water_level_values else None
        )

        latest_water_level = (
            water_level_values[-1]
            if water_level_values else None
        )

        water_level_change = None
        water_level_trend = "Insufficient data"
        average_water_level = None

    history = []

    for record in records:
        history.append({
            "drainage_capacity": record.drainage_capacity,
            "water_level": record.water_level,
            "condition": record.condition,
            "recorded_at": record.recorded_at.isoformat()
        })

    return {
        "location": location,
        "total_records": len(records),

        "drainage_capacity_analysis": {
            "first_reading": first_capacity,
            "latest_reading": latest_capacity,
            "change": round(capacity_change, 2),
            "average": round(average_capacity, 2),
            "trend": capacity_trend,
            "unit": "%"
        },

        "water_level_analysis": {
            "first_reading": first_water_level,
            "latest_reading": latest_water_level,
            "change": (
                round(water_level_change, 2)
                if water_level_change is not None
                else None
            ),
            "average": (
                round(average_water_level, 2)
                if average_water_level is not None
                else None
            ),
            "trend": water_level_trend,
            "unit": "cm"
        },

        "history": history,
        "data_type": "Historical sample data analysis"
    }
