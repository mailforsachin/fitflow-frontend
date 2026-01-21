async function loadVolumeChart() {
    const canvas = document.getElementById("quick-progress-chart");
    if (!canvas) return;
    
    const ctx = canvas.getContext("2d");
    
    try {
        const res = await apiFetch("/api/progress/volume");
        if (!res.ok) {
            if (canvas.parentElement) {
                canvas.parentElement.innerHTML = "<p class='empty-state'>No progress data available</p>";
            }
            return;
        }
        
        const data = await res.json();
        console.log("Chart data:", data);
        
        // Handle non-array responses
        if (!data || typeof data !== 'object') {
            if (canvas.parentElement) {
                canvas.parentElement.innerHTML = "<p class='empty-state'>Invalid data format</p>";
            }
            return;
        }
        
        // Handle error response
        if (data.detail) {
            if (canvas.parentElement) {
                canvas.parentElement.innerHTML = `<p class='empty-state'>${data.detail}</p>`;
            }
            return;
        }
        
        // Check if data is array
        if (!Array.isArray(data)) {
            if (canvas.parentElement) {
                canvas.parentElement.innerHTML = "<p class='empty-state'>No workout data yet. Log your first workout!</p>";
            }
            return;
        }
        
        if (data.length === 0) {
            if (canvas.parentElement) {
                canvas.parentElement.innerHTML = "<p class='empty-state'>No workout data yet. Log your first workout!</p>";
            }
            return;
        }
        
        // Destroy existing chart if any
        if (canvas.chart) {
            canvas.chart.destroy();
        }
        
        // Prepare data (last 7 days or all if less)
        const recentData = data.slice(-7);
        const labels = recentData.map(d => {
            try {
                const date = new Date(d.date);
                return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            } catch (e) {
                return d.date;
            }
        });
        const volumes = recentData.map(d => d.volume || 0);
        
        canvas.chart = new Chart(ctx, {
            type: "line",
            data: {
                labels: labels,
                datasets: [{
                    label: "Training Volume",
                    data: volumes,
                    borderColor: "#4CAF50",
                    backgroundColor: "rgba(76, 175, 80, 0.1)",
                    fill: true,
                    tension: 0.4,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: false
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return `Volume: ${Math.round(context.raw)} kg`;
                            }
                        }
                    }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        grid: {
                            color: "rgba(255, 255, 255, 0.1)"
                        },
                        ticks: {
                            color: "#888"
                        }
                    },
                    x: {
                        grid: {
                            color: "rgba(255, 255, 255, 0.1)"
                        },
                        ticks: {
                            color: "#888"
                        }
                    }
                }
            }
        });
        
    } catch (error) {
        console.error("Failed to load chart:", error);
        if (canvas.parentElement) {
            canvas.parentElement.innerHTML = "<p class='empty-state'>Error loading progress chart</p>";
        }
    }
}

window.loadVolumeChart = loadVolumeChart;
