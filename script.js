
/* SHARED SAMPLE LOCATION DATA */

const locations = [
    {
        name: "Hyderabad",
        lat: 17.3850,
        lng: 78.4867,
        rainfall: 85,
        waterLevel: 85,
        capacity: "100 mm/hr",
        blockage: "Blocked",
        condition: "Critical"
    },
    {
        name: "Secunderabad",
        lat: 17.4399,
        lng: 78.4983,
        rainfall: 55,
        waterLevel: 55,
        capacity: "120 mm/hr",
        blockage: "Clear",
        condition: "Warning"
    },
    {
        name: "Kukatpally",
        lat: 17.4948,
        lng: 78.3996,
        rainfall: 20,
        waterLevel: 30,
        capacity: "90 mm/hr",
        blockage: "Clear",
        condition: "Good"
    }
];


/* FLOOD RISK CALCULATION */

function calculateFloodRisk(data) {

    let score = 0;
    let reasons = [];

    if (data.rainfall >= 70) {
        score += 40;
        reasons.push("Heavy rainfall");
    } else if (data.rainfall >= 40) {
        score += 25;
        reasons.push("Moderate rainfall");
    } else {
        score += 10;
        reasons.push("Low rainfall");
    }

    if (data.waterLevel >= 80) {
        score += 35;
        reasons.push("High drainage water level");
    } else if (data.waterLevel >= 50) {
        score += 20;
        reasons.push("Moderate drainage water level");
    } else {
        score += 5;
        reasons.push("Low drainage water level");
    }

    if (data.blockage === "Blocked") {
        score += 25;
        reasons.push("Drainage blockage detected");
    } else {
        reasons.push("Drainage is clear");
    }

    let riskLevel;
    let riskClass;

    if (score >= 75) {
        riskLevel = "High";
        riskClass = "risk-high";
    } else if (score >= 45) {
        riskLevel = "Medium";
        riskClass = "risk-medium";
    } else {
        riskLevel = "Low";
        riskClass = "risk-low";
    }

    return {
        score,
        riskLevel,
        riskClass,
        reasons
    };
}


/* DASHBOARD METRICS */

function updateDashboardMetrics() {

    const totalLocations = locations.length;

    const totalRainfall = locations.reduce(
        (sum, location) => sum + location.rainfall,
        0
    );

    const averageRainfall =
        totalRainfall / totalLocations;

    const highRiskLocations = locations.filter(
        location =>
            calculateFloodRisk(location).riskLevel === "High"
    ).length;

    document.getElementById("locations").innerText =
        totalLocations;

    document.getElementById("rainfall-value").innerText =
        averageRainfall.toFixed(1) + " mm";

    document.getElementById("high-risk").innerText =
        highRiskLocations;
}


/* RAINFALL CHART */

const rainfallData = {
    labels: ["9 AM", "10 AM", "11 AM", "12 PM", "1 PM", "2 PM"],
    datasets: [{
        label: "Rainfall (mm)",
        data: [10, 25, 40, 85, 65, 30],
        borderColor: "#2563eb",
        backgroundColor: "rgba(37,99,235,0.15)",
        fill: true,
        tension: 0.4
    }]
};

new Chart(document.getElementById("rainChart"), {
    type: "line",
    data: rainfallData,
    options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
            y: {
                beginAtZero: true,
                title: {
                    display: true,
                    text: "Rainfall (mm)"
                }
            }
        }
    }
});


/* DRAINAGE TABLE */

const drainageTable =
    document.getElementById("drainage-table");

locations.forEach(item => {

    const row = document.createElement("tr");

    const conditionClass = {
        Good: "condition-good",
        Warning: "condition-warning",
        Critical: "condition-critical"
    }[item.condition];

    const blockageClass =
        item.blockage === "Clear"
        ? "status-clear"
        : "status-blocked";

    row.innerHTML = `
        <td>${item.name}</td>
        <td>${item.capacity}</td>
        <td>${item.waterLevel}%</td>
        <td>
            <span class="status-badge ${blockageClass}">
                ${item.blockage}
            </span>
        </td>
        <td class="${conditionClass}">
            ${item.condition}
        </td>
    `;

    drainageTable.appendChild(row);
});


/* FLOOD RISK MAP */

const map = L.map("map").setView(
    [17.3850, 78.4867],
    11
);

L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {
        attribution: "&copy; OpenStreetMap contributors"
    }
).addTo(map);

const riskColors = {
    High: "#dc2626",
    Medium: "#f59e0b",
    Low: "#16a34a"
};

const markerBounds = [];

locations.forEach(location => {

    const result = calculateFloodRisk(location);

    const marker = L.circleMarker(
        [location.lat, location.lng],
        {
            radius: 11,
            color: riskColors[result.riskLevel],
            fillColor: riskColors[result.riskLevel],
            fillOpacity: 0.8,
            weight: 3
        }
    );

    marker.addTo(map);

    marker.bindPopup(`
        <b>${location.name}</b><hr>
        Rainfall: ${location.rainfall} mm<br>
        Water Level: ${location.waterLevel}%<br>
        Blockage: ${location.blockage}<br>
        Risk Score: ${result.score}/100<br>
        Flood Risk: ${result.riskLevel}
    `);

    markerBounds.push([
        location.lat,
        location.lng
    ]);
});

map.fitBounds(markerBounds, {
    padding: [40, 40]
});


/* MAP LEGEND */

const legend = L.control({
    position: "bottomright"
});

legend.onAdd = function() {

    const div = L.DomUtil.create(
        "div",
        "map-legend"
    );

    div.innerHTML = `
        <h4>Flood Risk Levels</h4>
        <div>
            <span class="legend-dot red"></span>
            High Risk
        </div>
        <div>
            <span class="legend-dot orange"></span>
            Medium Risk
        </div>
        <div>
            <span class="legend-dot green"></span>
            Low Risk
        </div>
    `;

    return div;
};

legend.addTo(map);


/* ALERT MANAGEMENT */

const alertsData = [
    {
        id: "ALT001",
        location: "Hyderabad",
        message: "High flood risk detected",
        severity: "High",
        time: "10:30 AM",
        status: "Pending"
    },
    {
        id: "ALT002",
        location: "Secunderabad",
        message: "Moderate rainfall detected",
        severity: "Medium",
        time: "11:00 AM",
        status: "Pending"
    },
    {
        id: "ALT003",
        location: "Kukatpally",
        message: "Low flood risk detected",
        severity: "Low",
        time: "11:30 AM",
        status: "Pending"
    }
];


/* DISPLAY ALERTS */

function displayAlerts() {

    const table =
        document.getElementById("alerts-table");

    table.innerHTML = "";

    alertsData.forEach((alert, index) => {

        const row = document.createElement("tr");

        const severityClass = {
            High: "severity-high",
            Medium: "severity-medium",
            Low: "severity-low"
        }[alert.severity];

        const actionHTML =
            alert.status === "Pending"
            ? `<button class="acknowledge-btn"
                data-index="${index}">
                Acknowledge
               </button>`
            : `<span class="acknowledged">
                Acknowledged
               </span>`;

        row.innerHTML = `
            <td>${alert.id}</td>
            <td>${alert.location}</td>
            <td>${alert.message}</td>
            <td>
                <span class="severity ${severityClass}">
                    ${alert.severity}
                </span>
            </td>
            <td>${alert.time}</td>
            <td>${alert.status}</td>
            <td>${actionHTML}</td>
        `;

        table.appendChild(row);
    });

    updateAlertCounts();
}


/* ACKNOWLEDGE ALERT */

document.getElementById("alerts-table")
    .addEventListener("click", function(event) {

        if (event.target.classList.contains(
            "acknowledge-btn"
        )) {

            const index =
                Number(event.target.dataset.index);

            alertsData[index].status =
                "Acknowledged";

            displayAlerts();
        }
    });


/* UPDATE ALERT COUNTS */

function updateAlertCounts() {

    const pending = alertsData.filter(
        alert => alert.status === "Pending"
    );

    document.getElementById("pending-count")
        .innerText = `${pending.length} Pending`;

    document.getElementById("alerts-count")
        .innerText = pending.length;

    document.getElementById("high-alert-count")
        .innerText = pending.filter(
            alert => alert.severity === "High"
        ).length;

    document.getElementById("medium-alert-count")
        .innerText = pending.filter(
            alert => alert.severity === "Medium"
        ).length;

    document.getElementById("low-alert-count")
        .innerText = pending.filter(
            alert => alert.severity === "Low"
        ).length;
}


/* FLOOD RISK PREDICTION RESULTS */

function displayPredictions() {

    const container =
        document.getElementById("prediction-results");

    container.innerHTML = "";

    locations.forEach(data => {

        const result = calculateFloodRisk(data);

        const card = document.createElement("div");

        card.className = "prediction-card";

        card.innerHTML = `
            <h3>${data.name}</h3>

            <p>Rainfall: ${data.rainfall} mm</p>

            <p>Drainage Water Level:
                ${data.waterLevel}%
            </p>

            <p>Blockage: ${data.blockage}</p>

            <div class="risk-score ${result.riskClass}">
                ${result.score}/100
            </div>

            <h4 class="${result.riskClass}">
                ${result.riskLevel} Risk
            </h4>

            <div class="risk-reason">
                <strong>Reasons:</strong>

                <ul>
                    ${result.reasons.map(reason =>
                        `<li>${reason}</li>`
                    ).join("")}
                </ul>
            </div>
        `;

        container.appendChild(card);
    });
}


/* INITIALIZE DASHBOARD */

updateDashboardMetrics();
displayAlerts();
displayPredictions();
