# Urban Flood Nowcasting System

A web-based application designed to estimate urban flood risks by analyzing rainfall intensity and drainage conditions.

## Project Overview

Urban Flood Nowcasting System is designed to identify potentially vulnerable urban areas by analyzing rainfall levels, drainage capacity, water levels, and blockage conditions.

The system combines rainfall and drainage information to estimate flood risk and presents the results through an interactive dashboard. It helps users monitor environmental conditions, visualize risk-prone locations, and understand potential flooding situations.

## Key Features

- **Interactive Dashboard:** Displays an overview of monitoring locations, rainfall levels, and high-risk areas.
- **Rainfall Monitoring:** Visualizes rainfall information through interactive charts.
- **Drainage Monitoring:** Displays drainage capacity, water levels, and blockage conditions.
- **Flood Risk Map:** Shows monitoring locations with their estimated flood risk levels.
- **Alerts Management:** Displays flood-related alerts and allows users to acknowledge them.
- **Flood Risk Prediction:** Estimates flood risk using rainfall and drainage conditions.

## Technology Stack

### Frontend
- HTML5
- CSS3
- JavaScript
- Chart.js
- Leaflet.js
- OpenStreetMap

### Backend
- Python
- FastAPI
- MySQL
- REST APIs

## Project Structure

```text
urban-flood-nowcasting/
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── backend/
│   ├── main.py
│   ├── database.py
│   ├── models.py
│   └── requirements.txt
│
├── .gitignore
└── README.md
```

## How It Works

1. Collect rainfall and drainage-related information.
2. Analyze rainfall intensity and drainage conditions.
3. Calculate a flood risk score for each monitored location.
4. Categorize locations into Low, Medium, and High risk levels.
5. Display risk information through dashboard cards, charts, maps, and alerts.

## Flood Risk Estimation

The current frontend prototype uses a rule-based scoring approach based on:

- Rainfall intensity
- Drainage water level
- Drainage blockage condition

The estimated risk is categorized into:

| Risk Level | Description |
|---|---|
| Low | Lower estimated flood risk |
| Medium | Moderate estimated flood risk |
| High | Higher estimated flood risk |

The scoring thresholds are illustrative and intended for prototype demonstration.

## API Endpoints

The backend is planned to provide the following REST API endpoints:

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/dashboard` | Dashboard summary |
| GET | `/api/rainfall` | Rainfall information |
| GET | `/api/drainage` | Drainage information |
| GET | `/api/flood-risk` | Flood risk results |
| GET | `/api/alerts` | Flood alerts |

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/yelakaakshaya-spec/urban-flood-nowcasting.git
```

### 2. Navigate to the Project Folder

```bash
cd urban-flood-nowcasting
```

### 3. Run the Frontend

Open the `frontend` folder and launch `index.html` in your web browser.

The current frontend prototype uses sample data.

### 4. Backend Setup

Backend development and frontend integration are in progress. Setup instructions will be updated once the backend implementation is ready.

## Team Contributions

This project is being developed collaboratively.

- **Frontend Development:** Dashboard design, rainfall charts, drainage monitoring, interactive flood risk map, alerts management, and risk visualization.
- **Backend Development:** REST API development, database integration, and flood risk processing.

## Future Enhancements

- Integrate frontend with backend REST APIs.
- Store rainfall and drainage information in MySQL.
- Incorporate real-world rainfall and drainage datasets.
- Improve risk estimation using historical flood data.
- Implement location-specific flood warnings.
- Enhance flood risk visualization and monitoring.

## Disclaimer

This project is a prototype developed for educational and demonstration purposes. Current dashboard values and risk estimates use sample data and should not be considered real-time flood warnings.
