// ==UserScript==
// @name         BQ-GUI Transfer Speed Chart
// @namespace    http://tampermonkey.net/
// @version      1.2
// @description  Adds a Transfer Speed chart to the Drives page of BQ-GUI (Dashboard Clone)
// @author       Antigravity
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function () {
    if (!window.location.pathname.startsWith('/drive')) return;

    function init() {
        const summaryBar = document.getElementById('summaryBar');
        if (!summaryBar) {
            setTimeout(init, 200);
            return;
        }

        // --- Inject CSS ---
        const style = document.createElement('style');
        style.textContent = `
        .speed-section {
            background: var(--surface);
            border: 1px solid var(--border);
            border-radius: 16px;
            padding: 1.5rem;
            margin-bottom: 1.5rem;
        }
        .speed-header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 1rem;
        }
        .speed-header h2 {
            font-size: 1rem;
            font-weight: 600;
            color: var(--text);
            margin: 0;
        }
        .speed-current {
            display: flex;
            gap: 2rem;
        }
        .speed-current .speed-item {
            text-align: right;
        }
        .speed-current .speed-label {
            font-size: 0.7rem;
            color: var(--muted);
            text-transform: uppercase;
        }
        .speed-current .speed-value {
            font-size: 1.5rem;
            font-weight: 700;
        }
        .speed-current .speed-value.read { color: #22d3ee; }
        .speed-current .speed-value.upload { color: var(--success); }
        .live-indicator {
            font-size: 0.8rem;
            color: var(--success);
            margin-left: 0.5rem;
            animation: blink 2s infinite;
        }
        .live-indicator.stale {
            color: var(--warning);
            animation: none;
        }
        @keyframes blink {
            0%, 50% { opacity: 1; }
            51%, 100% { opacity: 0.3; }
        }
        .chart-container {
            position: relative;
            height: 200px;
            display: flex;
        }
        .chart-y-axis {
            width: 70px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            padding-right: 8px;
            text-align: right;
            font-size: 0.7rem;
            color: var(--muted);
        }
        .chart-y-axis.left { color: #22d3ee; }
        .chart-y-axis.right {
            padding-left: 8px;
            padding-right: 0;
            text-align: left;
            color: var(--success);
        }
        .chart-area {
            flex: 1;
            position: relative;
            border-left: 1px solid #22d3ee;
            border-right: 1px solid var(--success);
            border-bottom: 1px solid var(--border);
        }
        .chart-x-axis-container {
            display: flex;
            margin-top: 4px;
        }
        .chart-x-axis-spacer { width: 70px; }
        .chart-x-axis {
            flex: 1;
            display: flex;
            justify-content: space-between;
            font-size: 0.7rem;
            color: var(--muted);
            padding: 0 2px;
        }
        .chart-grid {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
        }
        .chart-grid-line {
            position: absolute;
            left: 0;
            right: 0;
            border-top: 1px dashed var(--border);
        }
        .chart-canvas {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
        }
        .chart-legend {
            display: flex;
            gap: 2rem;
            justify-content: center;
            margin-top: 1rem;
            font-size: 0.75rem;
            color: var(--text);
        }
        .chart-legend-item {
            display: flex;
            align-items: center;
            gap: 0.5rem;
        }
        .chart-legend-dot {
            width: 12px;
            height: 12px;
            border-radius: 3px;
        }
        .chart-legend-dot.read { background: #22d3ee; }
        .chart-legend-dot.upload { background: var(--success); }
        .time-scale-buttons {
            display: flex;
            gap: 0.5rem;
            margin-bottom: 1rem;
            flex-wrap: wrap;
        }
        .time-btn {
            padding: 0.4rem 0.75rem;
            border: 1px solid var(--border);
            background: var(--surface-alt);
            color: var(--muted);
            border-radius: 6px;
            cursor: pointer;
            font-size: 0.75rem;
            font-family: inherit;
            transition: all 0.2s;
        }
        .time-btn:hover {
            background: var(--border);
            color: var(--text);
        }
        .time-btn.active {
            background: var(--primary);
            border-color: var(--primary);
            color: white;
        }
    `;
        document.head.appendChild(style);

        // --- Inject HTML ---
        const section = document.createElement('div');
        section.className = 'speed-section';
        section.innerHTML = `
        <div class="speed-header">
            <h2>Transfer Speed <span class="live-indicator" id="tmLiveIndicator">●</span></h2>
            <div class="speed-current">
                <div class="speed-item">
                    <div class="speed-label">Read</div>
                    <div class="speed-value read" id="tmReadSpeed">--</div>
                </div>
                <div class="speed-item">
                    <div class="speed-label">Upload</div>
                    <div class="speed-value upload" id="tmUploadSpeed">--</div>
                </div>
            </div>
        </div>
        <div class="time-scale-buttons">
            <button class="time-btn active" data-minutes="5">5m</button>
            <button class="time-btn" data-minutes="15">15m</button>
            <button class="time-btn" data-minutes="60">1h</button>
            <button class="time-btn" data-minutes="360">6h</button>
            <button class="time-btn" data-minutes="1440">24h</button>
        </div>
        <div class="chart-container">
            <div class="chart-y-axis left" id="tmChartYAxisLeft">
                <span>1.2G</span><span>894M</span><span>596M</span><span>298M</span><span>0</span>
            </div>
            <div class="chart-area">
                <div class="chart-grid" id="tmChartGrid"></div>
                <canvas class="chart-canvas" id="tmSpeedChart"></canvas>
            </div>
            <div class="chart-y-axis right" id="tmChartYAxisRight">
                <span>1.2G</span><span>894M</span><span>596M</span><span>298M</span><span>0</span>
            </div>
        </div>
        <div class="chart-x-axis-container">
            <div class="chart-x-axis-spacer"></div>
            <div class="chart-x-axis" id="tmChartXAxis"></div>
            <div class="chart-x-axis-spacer"></div>
        </div>
        <div class="chart-legend">
            <div class="chart-legend-item">
                <div class="chart-legend-dot read"></div>
                <span>Read Speed (left, dashed cyan)</span>
            </div>
            <div class="chart-legend-item">
                <div class="chart-legend-dot upload"></div>
                <span>Upload Speed (right, solid green)</span>
            </div>
        </div>
    `;
        summaryBar.parentNode.insertBefore(section, summaryBar.nextSibling);

        // --- Logic ---
        const MIN_SPEED_CHART_MAX_BPS = 1024 * 1024 * 1024; // 1 GiB/s
        const SPEED_CHART_HEADROOM = 1.15;
        let speedChartMaxBps = MIN_SPEED_CHART_MAX_BPS;

        let selectedTimeMinutes = 5;
        let daemonReadHistory = [];
        let daemonUploadHistory = [];

        // Time scale button handlers
        document.querySelectorAll('.time-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                document.querySelectorAll('.time-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                selectedTimeMinutes = parseInt(btn.dataset.minutes);
                renderChartWithTimeScale();
            });
        });

        function formatChartAxisSpeed(bps) {
            const value = Number(bps) || 0;
            if (value <= 0) return '0';
            if (value < 1024 * 1024 * 1024) return (value / 1024 / 1024).toFixed(0) + 'M';
            return (value / 1024 / 1024 / 1024).toFixed(1) + 'G';
        }

        function filterHistoryByTime(history, minutes) {
            if (!history || history.length === 0) return [];
            const now = Date.now() / 1000;
            const cutoff = now - (minutes * 60);
            return history.filter(p => {
                const ts = p.time || p.timestamp || now;
                return ts >= cutoff;
            });
        }

        function downsampleHistory(history, targetPoints) {
            if (!history || history.length <= targetPoints) return history;
            const bucketSize = Math.ceil(history.length / targetPoints);
            const result = [];
            for (let i = 0; i < history.length; i += bucketSize) {
                const bucket = history.slice(i, i + bucketSize);
                const avgSpeed = bucket.reduce((sum, p) => sum + (p.speed || 0), 0) / bucket.length;
                const avgTime = bucket.reduce((sum, p) => sum + (p.time || 0), 0) / bucket.length;
                result.push({ speed: avgSpeed, time: avgTime });
            }
            return result;
        }

        function niceSpeedCeil(bps) {
            const target = Math.max(Number(bps) * SPEED_CHART_HEADROOM || 0, MIN_SPEED_CHART_MAX_BPS);
            const unit = target >= 1024 * 1024 * 1024 ? 1024 * 1024 * 1024 : 1024 * 1024;
            const value = target / unit;
            const magnitude = Math.pow(10, Math.floor(Math.log10(value)));
            const normalized = value / magnitude;
            const steps = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
            const step = steps.find(s => normalized <= s) || 10;
            return step * magnitude * unit;
        }

        function updateChartScale(uploadData) {
            const uploadMax = (uploadData || []).reduce((max, point) => Math.max(max, Number(point.speed) || 0), 0);
            speedChartMaxBps = niceSpeedCeil(uploadMax);
            initChartAxes();
        }

        function updateXAxisLabels() {
            const xAxis = document.getElementById('tmChartXAxis');
            const now = new Date();
            let labels = [];

            if (selectedTimeMinutes <= 5) {
                for (let i = 5; i >= 0; i--) {
                    const t = new Date(now.getTime() - i * 60 * 1000);
                    labels.push(t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }));
                }
            } else if (selectedTimeMinutes <= 15) {
                for (let i = 5; i >= 0; i--) {
                    const t = new Date(now.getTime() - i * 3 * 60 * 1000);
                    labels.push(t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }));
                }
            } else if (selectedTimeMinutes <= 60) {
                for (let i = 6; i >= 0; i--) {
                    const t = new Date(now.getTime() - i * 10 * 60 * 1000);
                    labels.push(t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }));
                }
            } else if (selectedTimeMinutes <= 360) {
                for (let i = 6; i >= 0; i--) {
                    const t = new Date(now.getTime() - i * 60 * 60 * 1000);
                    labels.push(t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }));
                }
            } else {
                for (let i = 6; i >= 0; i--) {
                    const t = new Date(now.getTime() - i * 4 * 60 * 60 * 1000);
                    labels.push(t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }));
                }
            }

            xAxis.innerHTML = labels.map(l => `<span>${l}</span>`).join('');
    }

    function renderChartWithTimeScale() {
        let readData = filterHistoryByTime(daemonReadHistory, selectedTimeMinutes);
        let uploadData = filterHistoryByTime(daemonUploadHistory, selectedTimeMinutes);
        
        const targetPoints = 60;
        readData = downsampleHistory(readData, targetPoints);
        uploadData = downsampleHistory(uploadData, targetPoints);
        
        updateXAxisLabels();
        updateChartScale(uploadData);
        renderChart(readData, uploadData);
    }

    function initChartAxes() {
        const axisLabels = [1, 0.75, 0.5, 0.25, 0]
            .map(f => `<span>${formatChartAxisSpeed(speedChartMaxBps * f)}</span>`)
            .join('');
        document.getElementById('tmChartYAxisLeft').innerHTML = axisLabels;
        document.getElementById('tmChartYAxisRight').innerHTML = axisLabels;

        document.getElementById('tmChartGrid').innerHTML = `
            <div class="chart-grid-line" style="top: 25%"></div>
            <div class="chart-grid-line" style="top: 50%"></div>
            <div class="chart-grid-line" style="top: 75%"></div>
        `;
    }

    function renderChart(readHistory, uploadHistory) {
        const canvas = document.getElementById('tmSpeedChart');
        const ctx = canvas.getContext('2d');
        
        const rect = canvas.parentElement.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
        
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        if ((!readHistory || readHistory.length === 0) && (!uploadHistory || uploadHistory.length === 0)) {
            ctx.fillStyle = '#888899';
            ctx.font = '12px monospace';
            ctx.textAlign = 'center';
            ctx.fillText('Waiting for data...', canvas.width / 2, canvas.height / 2);
            return;
        }

        const readData = readHistory || [];
        const uploadData = uploadHistory || [];

        const padding = 5;
        const chartWidth = canvas.width - padding * 2;
        const chartHeight = canvas.height - padding * 2;
        
        const spanSeconds = selectedTimeMinutes * 60;
        const nowSeconds = Date.now() / 1000;
        const getX = (time) => padding + Math.max(0, 1 - (nowSeconds - time) / spanSeconds) * chartWidth;
        
        if (readData.length > 1) {
            ctx.beginPath();
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let i = 0; i < readData.length; i++) {
                const x = getX(readData[i].time);
                const y = chartHeight + padding - ((readData[i].speed || 0) / speedChartMaxBps) * chartHeight;
                if (i === 0) ctx.moveTo(x, Math.max(padding, Math.min(y, chartHeight + padding)));
                else ctx.lineTo(x, Math.max(padding, Math.min(y, chartHeight + padding)));
            }
            ctx.stroke();
            const lastX = getX(readData[readData.length - 1].time);
            const firstX = getX(readData[0].time);
            ctx.lineTo(lastX, chartHeight + padding);
            ctx.lineTo(firstX, chartHeight + padding);
            ctx.closePath();
            ctx.fillStyle = 'rgba(34, 211, 238, 0.15)';
            ctx.fill();
        }
        
        if (uploadData.length > 1) {
            ctx.beginPath();
            ctx.strokeStyle = '#22c55e';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (let i = 0; i < uploadData.length; i++) {
                const x = getX(uploadData[i].time);
                const y = chartHeight + padding - ((uploadData[i].speed || 0) / speedChartMaxBps) * chartHeight;
                if (i === 0) ctx.moveTo(x, Math.max(padding, Math.min(y, chartHeight + padding)));
                else ctx.lineTo(x, Math.max(padding, Math.min(y, chartHeight + padding)));
            }
            ctx.stroke();
            const lastX = getX(uploadData[uploadData.length - 1].time);
            const firstX = getX(uploadData[0].time);
            ctx.lineTo(lastX, chartHeight + padding);
            ctx.lineTo(firstX, chartHeight + padding);
            ctx.closePath();
            ctx.fillStyle = 'rgba(34, 197, 94, 0.15)';
            ctx.fill();
        }
        
        if (readData.length > 0) {
            const lastRead = readData[readData.length - 1];
            const x = getX(lastRead.time);
            const y = chartHeight + padding - ((lastRead.speed || 0) / speedChartMaxBps) * chartHeight;
            ctx.beginPath();
            ctx.arc(x, Math.max(padding, Math.min(y, chartHeight + padding)), 5, 0, Math.PI * 2);
            ctx.fillStyle = '#22d3ee';
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
        
        if (uploadData.length > 0) {
            const lastUpload = uploadData[uploadData.length - 1];
            const x = getX(lastUpload.time);
            const y = chartHeight + padding - ((lastUpload.speed || 0) / speedChartMaxBps) * chartHeight;
            ctx.beginPath();
            ctx.arc(x, Math.max(padding, Math.min(y, chartHeight + padding)), 5, 0, Math.PI * 2);
            ctx.fillStyle = '#22c55e';
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }    async function initHistory() {
        try {
            const histRes = await fetch('/api/speed-history');
            const data = await histRes.json();
            
            daemonReadHistory = data.read_history || [];
            daemonUploadHistory = data.upload_history || [];
            
            fetchAndUpdate();
            setInterval(fetchAndUpdate, 2000);
        } catch (err) {
            console.error('Speed chart init error:', err);
        }
    }

    async function fetchAndUpdate() {
        try {
            const statRes = await fetch('/api/status');
            const stats = await statRes.json();
            
            // Append instant speed to history to ensure the chart reaches the very present edge
            const nowSeconds = Math.floor(Date.now() / 1000);
            daemonReadHistory.push({ time: nowSeconds, speed: stats.speed.read_mbps * 1024 * 1024 });
            daemonUploadHistory.push({ time: nowSeconds, speed: stats.speed.upload_mbps * 1024 * 1024 });

            // Prevent infinite growth
            if (daemonReadHistory.length > 3000) daemonReadHistory.shift();
            if (daemonUploadHistory.length > 3000) daemonUploadHistory.shift();

            document.getElementById('tmReadSpeed').textContent = stats.speed.read_mbps.toFixed(1) + ' MB/s';
            document.getElementById('tmUploadSpeed').textContent = stats.speed.upload_mbps.toFixed(1) + ' MB/s';

            renderChartWithTimeScale();

        } catch (err) {
            console.error('Speed chart error:', err);
        }
    }

    initHistory();

    // Handle window resize
    window.addEventListener('resize', () => {
        renderChartWithTimeScale();
    });
    }

    init();
})();
