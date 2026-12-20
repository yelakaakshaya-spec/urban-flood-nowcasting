const API_BASE_URL = "http://127.0.0.1:8000";

let rainfallChart = null;
let drainageCapacityChart = null;
let waterLevelChart = null;
let floodMap = null;
let mapMarkers = [];

const locationCoordinates = {
    Hyderabad: [17.3850, 78.4867],
    Bengaluru: [12.9716, 77.5946],
    Secunderabad: [17.4399, 78.4983],
    Kukatpally: [17.4849, 78.4138],
    Chennai: [13.0827, 80.2707],
    chennai: [13.0827, 80.2707]
};


// COMMON HELPERS

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

async function fetchAPI(endpoint, options = {}) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, options);

    if (!response.ok) {
        let message = `Request failed (${response.status})`;

        try {
            const errorData = await response.json();

            if (errorData.detail) {
                message = typeof errorData.detail === "string"
                    ? errorData.detail
                    : JSON.stringify(errorData.detail);
            }
        } catch {}

        throw new Error(message);
    }

    return await response.json();
}

function formatDate(dateValue) {
    if (!dateValue) return "Not available";

    const date = new Date(dateValue);

    return Number.isNaN(date.getTime())
        ? String(dateValue)
        : date.toLocaleString();
}

function setText(elementId, value) {
    const element = document.getElementById(elementId);

    if (element) element.textContent = value;
}

function showFormMessage(elementId, message, isError = false) {
    const element = document.getElementById(elementId);

    if (!element) return;

    element.textContent = message;
    element.style.color = isError ? "#dc2626" : "#15803d";
}


// 1. DASHBOARD

async function loadDashboard() {
    try {
        const summary = await fetchAPI("/api/monitoring/summary");
        const alerts = await fetchAPI("/api/alerts");

        setText("locations", summary.total_monitored_locations ?? 0);

        setText(
            "rainfall-value",
            `${Number(summary.average_rainfall ?? 0).toFixed(1)} mm`
        );

        setText("high-risk", summary.risk_summary?.high ?? 0);
        setText("alerts-count", alerts.total_alerts ?? 0);

    } catch (error) {
        console.error("Dashboard error:", error);
    }
}


// 2. RAINFALL CHART

async function loadRainfallChart() {
    try {
        const data = await fetchAPI("/api/rainfall/history?limit=50");
        const history = (data.history || []).slice().reverse();

        const labels = history.map(record => {
            const time = record.recorded_at
                ? new Date(record.recorded_at).toLocaleTimeString()
                : "";

            return `${record.location} - ${time}`;
        });

        const rainfallValues = history.map(record =>
            Number(record.rainfall)
        );

        const canvas = document.getElementById("rainChart");

        if (!canvas || typeof Chart === "undefined") return;

        if (rainfallChart) rainfallChart.destroy();

        rainfallChart = new Chart(canvas, {
            type: "line",

            data: {
                labels,

                datasets: [{
                    label: "Rainfall (mm)",
                    data: rainfallValues,
                    borderColor: "#2563eb",
                    backgroundColor: "rgba(37, 99, 235, 0.15)",
                    fill: true,
                    tension: 0.3
                }]
            },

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

    } catch (error) {
        console.error("Rainfall chart error:", error);
    }
}


// 3. DRAINAGE TABLE

async function loadDrainageData() {
    try {
        const data = await fetchAPI("/api/drainage/analysis");
        const table = document.getElementById("drainage-table");

        if (!table) return;

        table.innerHTML = "";

        (data.locations || []).forEach(location => {

            const condition = location.condition || "Unknown";
            const status = location.status || "Unclassified";

            let conditionClass = "condition-warning";

            if (status === "Adequate") {
                conditionClass = "condition-good";
            } else if (status === "Poor") {
                conditionClass = "condition-critical";
            }

            const blockage = /blocked|poor/i.test(condition)
                ? "Blocked / Poor"
                : /good|excellent/i.test(condition)
                    ? "Clear"
                    : "Not confirmed";

            const waterLevel =
                location.water_level === null ||
                location.water_level === undefined
                    ? "Not recorded"
                    : `${Number(location.water_level).toFixed(1)} cm`;

            const row = document.createElement("tr");

            row.innerHTML = `
                <td>${escapeHTML(location.location)}</td>
                <td>${Number(location.drainage_capacity).toFixed(1)}%</td>
                <td>${escapeHTML(waterLevel)}</td>
                <td>${escapeHTML(blockage)}</td>
                <td>
                    <span class="${conditionClass}">
                        ${escapeHTML(status)}
                    </span>
                </td>
            `;

            table.appendChild(row);
        });

        if (!data.locations?.length) {
            table.innerHTML =
                '<tr><td colspan="5">No drainage records available.</td></tr>';
        }

    } catch (error) {
        console.error("Drainage error:", error);
    }
}


// 4. FLOOD RISK MAP

function initializeMap() {
    const mapElement = document.getElementById("map");

    if (!mapElement || typeof L === "undefined") return;
    if (floodMap) return;

    floodMap = L.map("map").setView([17.3850, 78.4867], 6);

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "&copy; OpenStreetMap contributors"
        }
    ).addTo(floodMap);

    const legend = L.control({ position: "bottomright" });

    legend.onAdd = function () {
        const div = L.DomUtil.create("div", "flood-map-legend");

        div.innerHTML = `
            <strong>Flood Risk Level</strong>
            <div><span class="legend-dot high"></span> High Risk</div>
            <div><span class="legend-dot medium"></span> Medium Risk</div>
            <div><span class="legend-dot low"></span> Low Risk</div>
        `;

        return div;
    };

    legend.addTo(floodMap);
}

async function loadFloodMap() {
    try {
        initializeMap();

        if (!floodMap) return;

        const data = await fetchAPI("/api/locations");

        mapMarkers.forEach(marker => floodMap.removeLayer(marker));
        mapMarkers = [];

        const bounds = [];

        (data.locations || []).forEach(location => {

            const coordinates = locationCoordinates[location.location];

            if (!coordinates) {
                console.warn("No coordinates for:", location.location);
                return;
            }

            let markerColor = "#16a34a";
            let riskClass = "Low";

            if (location.risk_level === "High") {
                markerColor = "#dc2626";
                riskClass = "High";
            } else if (location.risk_level === "Medium") {
                markerColor = "#f59e0b";
                riskClass = "Medium";
            }

            const marker = L.circleMarker(coordinates, {
                radius: 12,
                color: "#ffffff",
                weight: 3,
                fillColor: markerColor,
                fillOpacity: 1
            }).addTo(floodMap);

            const waterLevel =
                location.water_level === null ||
                location.water_level === undefined
                    ? "Not recorded"
                    : `${Number(location.water_level).toFixed(1)} cm`;

            marker.bindPopup(`
                <div style="min-width:180px;">
                    <h3 style="margin:0 0 10px;color:#1e293b;">
                        ${escapeHTML(location.location)}
                    </h3>

                    <p>
                        <strong>Rainfall:</strong>
                        ${Number(location.rainfall).toFixed(1)} mm
                    </p>

                    <p>
                        <strong>Drainage Capacity:</strong>
                        ${Number(location.drainage_capacity).toFixed(1)}%
                    </p>

                    <p>
                        <strong>Water Level:</strong>
                        ${escapeHTML(waterLevel)}
                    </p>

                    <p>
                        <strong>Risk Level:</strong>
                        <span style="color:${markerColor};font-weight:bold;">
                            ${riskClass} Risk
                        </span>
                    </p>

                    <p>
                        <strong>Risk Score:</strong>
                        ${Number(location.score)}/6
                    </p>
                </div>
            `);

            mapMarkers.push(marker);
            bounds.push(coordinates);
        });

        if (bounds.length > 0) {
            floodMap.fitBounds(bounds, { padding: [40, 40] });
        }

        setTimeout(() => floodMap.invalidateSize(), 200);

    } catch (error) {
        console.error("Flood map error:", error);
    }
}


// 5. ALERTS

async function acknowledgeAlert(alertId) {

    const confirmed = confirm(
        `Are you sure you want to acknowledge alert #${alertId}?`
    );

    if (!confirmed) return;

    try {
        await fetchAPI(`/api/alerts/${alertId}/acknowledge`, {
            method: "PUT"
        });

        alert(`Alert #${alertId} acknowledged successfully.`);

        await loadAllData();

    } catch (error) {
        alert(`Could not acknowledge alert: ${error.message}`);
    }
}

async function loadAlerts() {
    try {
        const data = await fetchAPI("/api/alerts");
        const alerts = data.alerts || [];

        const table = document.getElementById("alerts-table");

        if (!table) return;

        table.innerHTML = "";

        let highCount = 0;
        let mediumCount = 0;
        let lowCount = 0;
        let pendingCount = 0;

        alerts.forEach(alert => {

            const severity = alert.severity || "Unknown";
            const status = alert.status || "Recorded";

            if (severity === "High") highCount++;
            else if (severity === "Medium") mediumCount++;
            else if (severity === "Low") lowCount++;

            if (status !== "Acknowledged") pendingCount++;

            const severityClass =
                severity === "High" ? "severity-high" :
                severity === "Medium" ? "severity-medium" :
                severity === "Low" ? "severity-low" : "";

            const row = document.createElement("tr");

            const cells = [
                alert.id ?? "—",
                alert.location || "Unknown",
                alert.message || "No message"
            ];

            cells.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });

            const severityCell = document.createElement("td");
            const severityBadge = document.createElement("span");

            severityBadge.className = `severity ${severityClass}`;
            severityBadge.textContent = severity;

            severityCell.appendChild(severityBadge);
            row.appendChild(severityCell);

            const timeCell = document.createElement("td");

            timeCell.textContent = formatDate(alert.created_at);
            row.appendChild(timeCell);

            const statusCell = document.createElement("td");
            const statusBadge = document.createElement("span");

            statusBadge.className = status === "Acknowledged"
                ? "alert-status alert-status-acknowledged"
                : "alert-status alert-status-recorded";

            statusBadge.textContent = status;

            statusCell.appendChild(statusBadge);
            row.appendChild(statusCell);

            const actionCell = document.createElement("td");

            if (status === "Acknowledged") {

                const completed = document.createElement("span");

                completed.className = "acknowledged";
                completed.textContent = "Completed";

                actionCell.appendChild(completed);

            } else {

                const button = document.createElement("button");

                button.textContent = "Acknowledge";
                button.className = "acknowledge-btn";

                button.addEventListener("click", () => {
                    acknowledgeAlert(alert.id);
                });

                actionCell.appendChild(button);
            }

            row.appendChild(actionCell);
            table.appendChild(row);
        });

        if (!alerts.length) {
            table.innerHTML =
                '<tr><td colspan="7">No alerts available.</td></tr>';
        }

        setText("pending-count", pendingCount);
        setText("high-alert-count", highCount);
        setText("medium-alert-count", mediumCount);
        setText("low-alert-count", lowCount);

    } catch (error) {
        console.error("Alert loading error:", error);
    }
}


// 6. FLOOD RISK PREDICTIONS

async function loadFloodPredictions() {
    try {
        const data = await fetchAPI("/api/locations");

        const container = document.getElementById("prediction-results");

        if (!container) return;

        container.innerHTML = "";

        (data.locations || []).forEach(location => {

            const riskClass =
                location.risk_level === "High" ? "risk-high" :
                location.risk_level === "Medium" ? "risk-medium" :
                "risk-low";

            const reasons = (location.reasons || [])
                .map(reason => `<li>${escapeHTML(reason)}</li>`)
                .join("");

            const waterLevel =
                location.water_level === null ||
                location.water_level === undefined
                    ? "Not recorded"
                    : `${Number(location.water_level).toFixed(1)} cm`;

            const card = document.createElement("div");

            card.className = "prediction-card";

            card.innerHTML = `
                <h3>${escapeHTML(location.location)}</h3>

                <p>
                    <strong>Rainfall:</strong>
                    ${Number(location.rainfall).toFixed(1)} mm
                </p>

                <p>
                    <strong>Drainage capacity:</strong>
                    ${Number(location.drainage_capacity).toFixed(1)}%
                </p>

                <p>
                    <strong>Water level:</strong>
                    ${escapeHTML(waterLevel)}
                </p>

                <p>
                    <strong>Drainage condition:</strong>
                    ${escapeHTML(location.drainage_condition)}
                </p>

                <p>
                    <strong>Risk score:</strong>
                    ${location.score}/6
                </p>

                <p>
                    <strong>Flood risk:</strong>
                    <span class="${riskClass}">
                        ${escapeHTML(location.risk_level)}
                    </span>
                </p>

                <p><strong>Reasons:</strong></p>

                <ul>${reasons}</ul>
            `;

            container.appendChild(card);
        });

        if (!data.locations?.length) {
            container.textContent =
                "No locations have matching rainfall and drainage records.";
        }

    } catch (error) {
        console.error("Prediction loading error:", error);
    }
}


// 7. RAINFALL INPUT

async function submitRainfall(event) {
    event.preventDefault();

    const location = document
        .getElementById("rainfall-location")
        .value.trim();

    const rainfall = Number(
        document.getElementById("rainfall-amount").value
    );

    const button = document.getElementById("rainfall-submit");

    if (!location || !Number.isFinite(rainfall) ||
        rainfall < 0 || rainfall > 1000) {

        showFormMessage(
            "rainfall-message",
            "Enter a valid location and rainfall between 0 and 1000 mm.",
            true
        );

        return;
    }

    button.disabled = true;
    button.textContent = "Submitting...";

    try {
        const result = await fetchAPI("/api/rainfall", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                location,
                rainfall
            })
        });

        document.getElementById("rainfall-form").reset();

        showFormMessage(
            "rainfall-message",

            result.risk_level
                ? `Rainfall saved for ${location}. Current risk: ${result.risk_level}.`
                : `Rainfall saved for ${location}. Submit matching drainage data to calculate combined risk.`
        );

        await loadAllData();

    } catch (error) {

        showFormMessage(
            "rainfall-message",
            `Could not save rainfall: ${error.message}`,
            true
        );

    } finally {
        button.disabled = false;
        button.textContent = "Submit Rainfall Data";
    }
}


// 8. DRAINAGE INPUT

async function submitDrainage(event) {
    event.preventDefault();

    const location = document
        .getElementById("drainage-location")
        .value.trim();

    const drainageCapacity = Number(
        document.getElementById("drainage-capacity").value
    );

    const waterLevel = Number(
        document.getElementById("drainage-water-level").value
    );

    const condition = document
        .getElementById("drainage-condition")
        .value;

    const button = document.getElementById("drainage-submit");

    if (!location ||
        !Number.isFinite(drainageCapacity) ||
        drainageCapacity < 0 ||
        drainageCapacity > 100 ||
        !Number.isFinite(waterLevel) ||
        waterLevel < 0 ||
        waterLevel > 1000 ||
        !condition) {

        showFormMessage(
            "drainage-message",
            "Enter a valid location, capacity (0–100%), water level (0–1000 cm), and condition.",
            true
        );

        return;
    }

    button.disabled = true;
    button.textContent = "Submitting...";

    try {
        const result = await fetchAPI("/api/drainage", {
            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                location,
                drainage_capacity: drainageCapacity,
                water_level: waterLevel,
                condition
            })
        });

        document.getElementById("drainage-form").reset();

        showFormMessage(
            "drainage-message",

            result.risk_level
                ? `Drainage and water-level data saved for ${location}. Water level: ${waterLevel} cm. Current risk: ${result.risk_level}.`
                : `Drainage and water-level data saved for ${location}. Water level: ${waterLevel} cm. Submit matching rainfall data to calculate combined risk.`
        );

        await loadAllData();

    } catch (error) {

        showFormMessage(
            "drainage-message",
            `Could not save drainage: ${error.message}`,
            true
        );

    } finally {
        button.disabled = false;
        button.textContent = "Submit Drainage Data";
    }
}


// 9. INPUT FORMS

function setupInputForms() {

    document.getElementById("rainfall-form")
        ?.addEventListener("submit", submitRainfall);

    document.getElementById("drainage-form")
        ?.addEventListener("submit", submitDrainage);
}


// 10. NAVIGATION

function setupNavigation() {

    const links = document.querySelectorAll(
        ".sidebar a, .sidebar li"
    );

    links.forEach(link => {

        link.addEventListener("click", () => {

            setTimeout(() => {

                if (floodMap) {
                    floodMap.invalidateSize();
                }

            }, 300);

        });

    });
}


// 11. DRAINAGE TREND ANALYSIS

async function loadTrendLocations() {
    const selector = document.getElementById("trend-location");
    if (!selector) return;

    try {
        const data = await fetchAPI("/api/locations");
        const locations = [...new Set(
            (data.locations || [])
                .map(item => item.location)
                .filter(Boolean)
        )];

        const previousValue = selector.value;
        selector.innerHTML = "";

        if (!locations.length) {
            selector.innerHTML = '<option value="">No locations available</option>';
            setText("trend-summary", "No monitoring locations are available yet.");
            return;
        }

        locations.forEach(location => {
            const option = document.createElement("option");
            option.value = location;
            option.textContent = location;
            selector.appendChild(option);
        });

        if (locations.includes(previousValue)) {
            selector.value = previousValue;
        }

        await loadDrainageTrend();

    } catch (error) {
        console.error("Trend location loading error:", error);
        setText("trend-summary", `Could not load monitoring locations: ${error.message}`);
    }
}


async function loadDrainageTrend() {
    const selector = document.getElementById("trend-location");
    if (!selector) return;

    const location = selector.value;
    if (!location) return;

    try {
        const data = await fetchAPI(
            `/api/drainage/trend/${encodeURIComponent(location)}?limit=50`
        );

        const history = data.history || [];

        const labels = history.map(record => {
            if (!record.recorded_at) return "Unknown time";
            return new Date(record.recorded_at).toLocaleString();
        });

        const capacityValues = history.map(record =>
            record.drainage_capacity === null || record.drainage_capacity === undefined
                ? null
                : Number(record.drainage_capacity)
        );

        const waterLevelValues = history.map(record =>
            record.water_level === null || record.water_level === undefined
                ? null
                : Number(record.water_level)
        );

        const capacity = data.drainage_capacity_analysis || {};
        const water = data.water_level_analysis || {};

        setText(
            "trend-summary",
            `Location: ${data.location} | Capacity: ${capacity.trend || "Unavailable"} ` +
            `(${capacity.change ?? "N/A"} percentage points) | Water level: ` +
            `${water.trend || "Unavailable"} (${water.change ?? "N/A"} cm) | ` +
            `Records analysed: ${data.total_records}`
        );

        const capacityCanvas = document.getElementById("drainageCapacityChart");
        const waterCanvas = document.getElementById("waterLevelChart");

        if (typeof Chart === "undefined" || !capacityCanvas || !waterCanvas) return;

        if (drainageCapacityChart) drainageCapacityChart.destroy();

        drainageCapacityChart = new Chart(capacityCanvas, {
            type: "line",

            data: {
                labels,

                datasets: [{
                    label: "Drainage Capacity (%)",
                    data: capacityValues,
                    borderColor: "#0f766e",
                    backgroundColor: "rgba(15, 118, 110, 0.14)",
                    fill: true,
                    tension: 0.25,
                    spanGaps: false
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                scales: {
                    y: {
                        min: 0,
                        max: 100,
                        title: {
                            display: true,
                            text: "Capacity (%)"
                        }
                    },

                    x: {
                        title: {
                            display: true,
                            text: "Recorded time"
                        }
                    }
                }
            }
        });

        if (waterLevelChart) waterLevelChart.destroy();

        waterLevelChart = new Chart(waterCanvas, {
            type: "line",

            data: {
                labels,

                datasets: [{
                    label: "Water Level (cm)",
                    data: waterLevelValues,
                    borderColor: "#2563eb",
                    backgroundColor: "rgba(37, 99, 235, 0.14)",
                    fill: true,
                    tension: 0.25,
                    spanGaps: false
                }]
            },

            options: {
                responsive: true,
                maintainAspectRatio: false,

                scales: {
                    y: {
                        beginAtZero: true,
                        title: {
                            display: true,
                            text: "Water Level (cm)"
                        }
                    },

                    x: {
                        title: {
                            display: true,
                            text: "Recorded time"
                        }
                    }
                }
            }
        });

    } catch (error) {
        console.error("Drainage trend loading error:", error);

        setText(
            "trend-summary",
            `Could not load trend for ${location}: ${error.message}. ` +
            "At least two drainage records are required."
        );
    }
}


// 12. LOAD ALL DATA

async function loadAllData() {

    await Promise.allSettled([
        loadDashboard(),
        loadRainfallChart(),
        loadDrainageData(),
        loadFloodMap(),
        loadDrainageTrend(),
        loadAlerts(),
        loadFloodPredictions()
    ]);

}


// 13. START APPLICATION

document.addEventListener("DOMContentLoaded", () => {

    setupNavigation();
    setupInputForms();

    const trendLocationSelector =
        document.getElementById("trend-location");

    trendLocationSelector?.addEventListener(
        "change",
        loadDrainageTrend
    );

    loadTrendLocations();
    loadAllData();

    setInterval(loadAllData, 30000);

});