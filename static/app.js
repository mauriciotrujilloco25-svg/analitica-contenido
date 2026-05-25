// ==========================================================================
// APLICACIÓN DE ANALÍTICA DE CONTENIDO - JAVASCRIPT PRINCIPAL
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
    // ---------------------------------------------------------
    // ESTADO GLOBAL DE LA APLICACIÓN (FRONTEND)
    // ---------------------------------------------------------
    let appState = {
        facebook: null,
        instagram: null,
        linkedin: null,
        tiktok: null,
        kpi_targets: null,
        custom_insights: []
    };

    // Referencias a Charts de Apex para actualización dinámica
    let chartInteractions = null;
    let chartImpressions = null;

    // ---------------------------------------------------------
    // ENRUTADOR DE PESTAÑAS (SPA ROUTING)
    // ---------------------------------------------------------
    const menuButtons = document.querySelectorAll(".menu-btn");
    const tabPanes = document.querySelectorAll(".tab-pane");
    const pageTitle = document.getElementById("page-title");
    const pageSubtitle = document.getElementById("page-subtitle");

    const tabHeaderDetails = {
        "upload": { title: "Carga de Datos de Redes Sociales", subtitle: "Sube los reportes analíticos CSV/XLS para estandarizar la información." },
        "consolidated": { title: "Consolidado General de Redes", subtitle: "Rendimiento acumulado e interacciones generales de todos los canales." },
        "facebook": { title: "Rendimiento de Facebook", subtitle: "Análisis de engagement, tipos de post y rankings de contenidos." },
        "instagram": { title: "Rendimiento de Instagram", subtitle: "Métricas avanzadas de posts tradicionales, carruseles y Reels." },
        "linkedin": { title: "Rendimiento de LinkedIn", subtitle: "KPIs corporativos estandarizados por día y por publicación específica." },
        "tiktok": { title: "Rendimiento de TikTok", subtitle: "Visualizaciones generales y tasas de engagement distribuidas por día." },
        "kpis": { title: "Semáforo y Desempeño mensual", subtitle: "Correlación automática entre tus metas de KPIs anuales/mensuales y resultados reales." },
        "insights": { title: "Insights Estratégicos y Accionables", subtitle: "Patrones de éxito/bajo desempeño y recomendaciones ejecutivas editables para clientes." },
        "integrations": { title: "Integración de Sistemas y APIs", subtitle: "Conecta la API de Sprout Social y sincroniza tus reportes analíticos con BigQuery." }
    };

    menuButtons.forEach(btn => {
        btn.addEventListener("click", () => {
            const targetTab = btn.getAttribute("data-tab");
            
            // Cambiar clase active en menú
            menuButtons.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            
            // Cambiar clase active en paneles
            tabPanes.forEach(pane => pane.classList.remove("active"));
            document.getElementById(`tab-${targetTab}`).classList.add("active");
            
            // Actualizar textos de cabecera
            const details = tabHeaderDetails[targetTab] || { title: "Dashboard", subtitle: "" };
            pageTitle.textContent = details.title;
            pageSubtitle.textContent = details.subtitle;

            // Renderizar gráficos si se abre el Consolidado
            if (targetTab === "consolidated") {
                setTimeout(renderConsolidatedCharts, 100);
            }
        });
    });

    // ---------------------------------------------------------
    // CARGAR ESTADO INICIAL DESDE API
    // ---------------------------------------------------------
    async function loadInitialState() {
        try {
            const response = await fetch("/api/state");
            const data = await response.json();
            appState.kpi_targets = data.kpi_targets;
            appState.custom_insights = data.custom_insights || [];
            
            // Intentar cargar datos de redes si ya existen
            appState.facebook = data.facebook;
            appState.instagram = data.instagram;
            appState.linkedin = data.linkedin;
            appState.tiktok = data.tiktok;
            
            updateDashboardUI();
        } catch (e) {
            console.error("Error al cargar estado inicial:", e);
        }
    }

    loadInitialState();

    // ---------------------------------------------------------
    // COMPONENTE: DRAG AND DROP FILE UPLOAD
    // ---------------------------------------------------------
    const networks = ["facebook", "instagram", "linkedin", "tiktok"];
    
    networks.forEach(net => {
        const dropzone = document.getElementById(`dropzone-${net}`);
        const fileInput = document.getElementById(`file-${net}`);
        const statusDiv = document.getElementById(`status-${net}`);
        
        if (!dropzone || !fileInput) return;
        
        // Clic abre diálogo
        dropzone.addEventListener("click", () => fileInput.click());
        
        // Efecto visual hover
        dropzone.addEventListener("dragover", (e) => {
            e.preventDefault();
            dropzone.classList.add("dragover");
        });
        
        dropzone.addEventListener("dragleave", () => {
            dropzone.classList.remove("dragover");
        });
        
        dropzone.addEventListener("drop", (e) => {
            e.preventDefault();
            dropzone.classList.remove("dragover");
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                handleFileUpload(net, files[0], statusDiv);
            }
        });
        
        fileInput.addEventListener("change", (e) => {
            if (e.target.files.length > 0) {
                handleFileUpload(net, e.target.files[0], statusDiv);
            }
        });
    });

    async function handleFileUpload(network, file, statusDiv) {
        statusDiv.className = "upload-status";
        statusDiv.textContent = `Procesando: ${file.name}...`;
        
        const formData = new FormData();
        formData.append("file", file);
        
        try {
            const response = await fetch(`/api/upload/${network}`, {
                method: "POST",
                body: formData
            });
            
            if (!response.ok) {
                const err = await response.json();
                throw new Error(err.detail || "Error del servidor.");
            }
            
            const result = await response.json();
            
            // Actualizar estado local
            appState[network] = result.data;
            
            // Fusionar insights automáticos detectados
            result.insights.forEach(ai => {
                ai.network = network;
                if (!appState.custom_insights.some(x => x.title === ai.title)) {
                    appState.custom_insights.push(ai);
                }
            });
            
            // UI visual feedback
            statusDiv.className = "upload-status success";
            statusDiv.textContent = `✓ Cargado correctamente: ${file.name}`;
            
            // Actualizar paneles e interfaces
            updateDashboardUI();
            
            // Alerta amigable
            showNotification(`¡Datos de ${network.toUpperCase()} estandarizados exitosamente!`);
            
        } catch (error) {
            statusDiv.className = "upload-status";
            statusDiv.style.color = "var(--red-danger)";
            statusDiv.textContent = `⚠ Error: ${error.message}`;
            showNotification(`Error al procesar: ${error.message}`, "error");
        }
    }

    // ---------------------------------------------------------
    // ACCIÓN: GENERAR DATOS MUESTRA (SIMULACIÓN RÁPIDA)
    // ---------------------------------------------------------
    const btnGenerateMock = document.getElementById("btn-generate-mock");
    btnGenerateMock.addEventListener("click", async () => {
        btnGenerateMock.disabled = true;
        btnGenerateMock.textContent = "Cargando simulación...";
        
        try {
            const response = await fetch("/api/generate-mock", { method: "POST" });
            const result = await response.json();
            
            if (result.success) {
                appState.facebook = result.data.facebook;
                appState.instagram = result.data.instagram;
                appState.linkedin = result.data.linkedin;
                appState.tiktok = result.data.tiktok;
                appState.custom_insights = result.data.insights || [];
                
                // Actualizar todas las etiquetas de subida
                networks.forEach(net => {
                    const status = document.getElementById(`status-${net}`);
                    if (status) {
                        status.className = "upload-status success";
                        status.textContent = "✓ Datos de simulación estandarizados";
                    }
                });
                
                updateDashboardUI();
                showNotification("¡Datos simulados cargados exitosamente!");
                
                // Cambiar al panel consolidado automáticamente para impactar visualmente
                document.getElementById("btn-consolidated").click();
            }
        } catch (e) {
            showNotification("Fallo al generar simulación.", "error");
        } finally {
            btnGenerateMock.disabled = false;
            btnGenerateMock.innerHTML = `
                <svg viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" stroke-width="2.5" fill="none" style="margin-right: 8px;"><path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/></svg>
                Generar Datos Muestra
            `;
        }
    });

    // ---------------------------------------------------------
    // ACTUALIZACIÓN DE TODO EL DASHBOARD (UI SYNC)
    // ---------------------------------------------------------
    function updateDashboardUI() {
        if (!appState) return;
        
        syncConsolidatedPanel();
        syncNetworkPanel("facebook", appState.facebook);
        syncNetworkPanel("instagram", appState.instagram);
        syncNetworkPanel("linkedin", appState.linkedin);
        syncNetworkPanel("tiktok", appState.tiktok);
        calculateAndSyncKpis();
        syncInsightsPanel();
    }

    // 1. Sincronizar panel Consolidado
    function syncConsolidatedPanel() {
        let totalImpressions = 0;
        let totalReachAvgSum = 0;
        let activeReachNetworks = 0;
        let totalInteractions = 0;
        let erWeightedSum = 0;
        let activeErNetworks = 0;
        
        const tbody = document.getElementById("tbody-consolidated");
        tbody.innerHTML = "";
        
        let hasData = false;
        
        networks.forEach(net => {
            const data = appState[net];
            if (!data || !data.summary) return;
            
            hasData = true;
            const sum = data.summary;
            
            totalImpressions += sum.impressions || 0;
            totalInteractions += sum.interactions || 0;
            
            if (sum.avg_reach > 0) {
                totalReachAvgSum += sum.avg_reach;
                activeReachNetworks++;
            }
            
            if (sum.engagement_rate > 0) {
                erWeightedSum += sum.engagement_rate;
                activeErNetworks++;
            }
            
            // Agregar fila a tabla resumen
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><strong style="color: var(--${net === 'facebook' ? 'fb' : net === 'instagram' ? 'ig' : net === 'linkedin' ? 'li' : 'tt'}-color);">${net.toUpperCase()}</strong></td>
                <td>${formatNumber(sum.impressions)}</td>
                <td>${sum.avg_reach > 0 ? formatNumber(Math.round(sum.avg_reach)) : "N/A"}</td>
                <td>${formatNumber(sum.interactions)}</td>
                <td><span style="font-weight: 700; color: white;">${sum.engagement_rate.toFixed(2)}%</span></td>
                <td>
                    <div style="background: rgba(255,255,255,0.05); width: 100%; height: 8px; border-radius: 4px; overflow:hidden;">
                        <div style="background: var(--primary-gradient); width: ${Math.min(sum.engagement_rate * (net === 'tiktok' ? 6 : 20), 100)}%; height: 100%;"></div>
                    </div>
                </td>
            `;
            tbody.appendChild(tr);
        });
        
        if (!hasData) {
            tbody.innerHTML = `<tr><td colspan="6" class="text-center">Sube archivos o haz clic en "Generar Datos Muestra" para ver la información.</td></tr>`;
            return;
        }
        
        const globalReachAvg = activeReachNetworks > 0 ? Math.round(totalReachAvgSum / activeReachNetworks) : 0;
        const globalErAvg = activeErNetworks > 0 ? (erWeightedSum / activeErNetworks) : 0;
        
        // Escribir en KPIs
        document.getElementById("stat-total-impressions").textContent = formatNumber(totalImpressions);
        document.getElementById("stat-avg-reach").textContent = globalReachAvg > 0 ? formatNumber(globalReachAvg) : "N/A";
        document.getElementById("stat-total-interactions").textContent = formatNumber(totalInteractions);
        document.getElementById("stat-avg-er").textContent = `${globalErAvg.toFixed(2)}%`;
        
        // Re-renderizar gráficos
        renderConsolidatedCharts();
    }

    // 2. Sincronizar un canal social específico (Facebook, Instagram, LinkedIn, TikTok)
    function syncNetworkPanel(network, data) {
        if (!data) return;
        
        const summary = data.summary;
        
        // Cabeceras
        const statInteractions = document.getElementById(`${network}-summary-interactions`);
        const statEr = document.getElementById(`${network}-summary-er`);
        if (statInteractions) statInteractions.textContent = formatNumber(summary.interactions);
        if (statEr) statEr.textContent = `${summary.engagement_rate.toFixed(2)}%`;
        
        // Top 2 y Bottom 2 (Tarea 2)
        const topContainer = document.getElementById(`${network}-top-container`);
        const bottomContainer = document.getElementById(`${network}-bottom-container`);
        
        if (topContainer) topContainer.innerHTML = "";
        if (bottomContainer) bottomContainer.innerHTML = "";
        
        // Crear tarjetas Top
        (data.top || []).forEach((post, i) => {
            if (topContainer) topContainer.appendChild(createPostRankCard(post, i + 1, "top"));
        });
        
        // Crear tarjetas Bottom
        (data.bottom || []).forEach((post, i) => {
            if (bottomContainer) bottomContainer.appendChild(createPostRankCard(post, i + 1, "bottom"));
        });
        
        // Escribir tabla principal de posts
        const tbody = document.getElementById(`${network}-posts-tbody`);
        if (tbody) {
            tbody.innerHTML = "";
            (data.posts || []).forEach((post, i) => {
                const tr = document.createElement("tr");
                const metricCol = network === "tiktok" 
                    ? `<td>${formatNumber(post.likes)}</td><td>${formatNumber(post.comments)}</td><td>${formatNumber(post.shares)}</td><td>${formatNumber(post.saves)}</td>`
                    : `<td>${post.impressions > 0 ? formatNumber(post.impressions) : "N/A"}</td><td>${post.reach > 0 ? formatNumber(post.reach) : "N/A"}</td><td>${formatNumber(post.interactions)}</td><td><strong>${post.engagement_rate.toFixed(2)}%</strong></td>`;
                
                tr.innerHTML = network === "tiktok" ? `
                    <td>${i + 1}</td>
                    <td>${post.date}</td>
                    <td>${formatNumber(post.impressions)}</td>
                    ${metricCol}
                    <td><strong>${post.engagement_rate.toFixed(2)}%</strong></td>
                ` : `
                    <td>${i + 1}</td>
                    <td class="post-table-copy" title="${post.copy}">${post.copy}</td>
                    <td><span class="badge badge-inactive">${post.format}</span></td>
                    <td>${post.theme}</td>
                    ${metricCol}
                `;
                tbody.appendChild(tr);
            });
        }
        
        // Agregar filtro de búsqueda
        const searchInput = document.getElementById(`${network}-search`);
        if (searchInput) {
            // Eliminar listeners previos
            const newSearch = searchInput.cloneNode(true);
            searchInput.parentNode.replaceChild(newSearch, searchInput);
            
            newSearch.addEventListener("input", (e) => {
                const query = e.target.value.toLowerCase();
                const rows = tbody.querySelectorAll("tr");
                
                rows.forEach(row => {
                    const text = row.textContent.toLowerCase();
                    if (text.includes(query)) {
                        row.style.display = "";
                    } else {
                        row.style.display = "none";
                    }
                });
            });
        }
    }

    function createPostRankCard(post, index, type) {
        const div = document.createElement("div");
        div.className = "post-card";
        
        const rankClass = type === "top" ? "top-badge" : "bottom-badge";
        const label = type === "top" ? `🥇 Puesto #${index}` : `⚠️ Alerta #${index}`;
        
        div.innerHTML = `
            <div class="post-card-header">
                <span class="post-rank-badge ${rankClass}">${label}</span>
                <span class="post-format-label">${post.format || 'Post'}</span>
            </div>
            <p class="post-copy">${post.copy}</p>
            <div class="post-metrics-row">
                <div class="post-metric-item">
                    <span>Impresiones</span>
                    <strong>${post.impressions > 0 ? formatNumber(post.impressions) : "N/A"}</strong>
                </div>
                <div class="post-metric-item">
                    <span>Alcance</span>
                    <strong>${post.reach > 0 ? formatNumber(post.reach) : "N/A"}</strong>
                </div>
                <div class="post-metric-item">
                    <span>Interacciones</span>
                    <strong>${formatNumber(post.interactions)}</strong>
                </div>
                <div class="post-metric-item">
                    <span>ER %</span>
                    <strong style="color: var(--primary);">${post.engagement_rate.toFixed(2)}%</strong>
                </div>
            </div>
        `;
        return div;
    }

    // 3. Sincronizar panel KPIs y Semáforos (Tarea 3)
    async function calculateAndSyncKpis() {
        const tbody = document.getElementById("kpi-fulfillment-tbody");
        const strongList = document.getElementById("kpi-strong-list");
        const criticalList = document.getElementById("kpi-critical-list");
        
        try {
            const response = await fetch("/api/kpis/calculate");
            if (!response.ok) return;
            const report = await response.json();
            
            tbody.innerHTML = "";
            strongList.innerHTML = "";
            criticalList.innerHTML = "";
            
            let hasRows = false;
            
            const metricLabels = {
                "impressions": "Impresiones / Impresiones Orgánicas",
                "avg_reach": "Alcance Promedio",
                "engagement_rate": "Tasa de Engagement Ponderada (ER %)",
                "interactions": "Interacciones Totales",
                "ctr": "Tasa de Clics (CTR %)",
                "full_view_pct": "Reproducciones Completas %"
            };
            
            networks.forEach(net => {
                const netReport = report[net];
                if (!netReport || !netReport.results || netReport.results.length === 0) return;
                
                hasRows = true;
                
                netReport.results.forEach(row => {
                    const tr = document.createElement("tr");
                    
                    const isPercentage = ["engagement_rate", "ctr", "full_view_pct"].includes(row.metric);
                    const formattedTarget = isPercentage ? `${row.target.toFixed(2)}%` : formatNumber(row.target);
                    const formattedActual = isPercentage ? `${row.actual.toFixed(2)}%` : formatNumber(Math.round(row.actual));
                    
                    const semaphoreText = row.status === "cumple" ? "🟢 Cumple / Supera" : row.status === "rango" ? "🟡 En Rango" : "🔴 No Cumple";
                    const semaphoreClass = row.status === "cumple" ? "status-green" : row.status === "rango" ? "status-yellow" : "status-red";
                    
                    tr.innerHTML = `
                        <td><strong style="color: var(--${net === 'facebook' ? 'fb' : net === 'instagram' ? 'ig' : net === 'linkedin' ? 'li' : 'tt'}-color);">${net.toUpperCase()}</strong></td>
                        <td>${row.category}</td>
                        <td>${metricLabels[row.metric] || row.metric}</td>
                        <td>${formattedTarget}</td>
                        <td>${formattedActual}</td>
                        <td><span style="font-weight: 700;">${row.fulfillment.toFixed(1)}%</span></td>
                        <td><span class="badge-status ${semaphoreClass}">${semaphoreText}</span></td>
                    `;
                    tbody.appendChild(tr);
                });
                
                // Agregar a destacados fuertes (Cumple)
                (netReport.strongest || []).forEach(strong => {
                    const div = document.createElement("div");
                    div.className = "highlight-item success-item";
                    div.innerHTML = `
                        <span>${net.toUpperCase()} - ${metricLabels[strong.metric] || strong.metric}</span>
                        <strong>${strong.fulfillment.toFixed(1)}%</strong>
                    `;
                    strongList.appendChild(div);
                });
                
                // Agregar a críticos (Bajos)
                (netReport.critical || []).forEach(crit => {
                    const div = document.createElement("div");
                    div.className = "highlight-item danger-item";
                    div.innerHTML = `
                        <span>${net.toUpperCase()} - ${metricLabels[crit.metric] || crit.metric}</span>
                        <strong>${crit.fulfillment.toFixed(1)}%</strong>
                    `;
                    criticalList.appendChild(div);
                });
            });
            
            if (!hasRows) {
                tbody.innerHTML = `<tr><td colspan="7" class="text-center">Sube archivos o haz clic en "Generar Datos Muestra" para evaluar los KPIs.</td></tr>`;
                strongList.innerHTML = `<p class="placeholder-text">Suba datos para ver sus fortalezas del mes.</p>`;
                criticalList.innerHTML = `<p class="placeholder-text">Suba datos para ver sus vulnerabilidades.</p>`;
            } else {
                if (strongList.children.length === 0) strongList.innerHTML = `<p class="placeholder-text">Ningún KPI superó el 100% de cumplimiento este mes.</p>`;
                if (criticalList.children.length === 0) criticalList.innerHTML = `<p class="placeholder-text">¡Buen trabajo! No tienes KPIs críticos bajo el 85%.</p>`;
            }
            
        } catch (e) {
            console.error("Error al calcular KPIs:", e);
        }
    }

    // 4. Sincronizar panel Insights e Strategias (Tarea 4)
    function syncInsightsPanel() {
        const container = document.getElementById("auto-insights-container");
        container.innerHTML = "";
        
        if (!appState.custom_insights || appState.custom_insights.length === 0) {
            container.innerHTML = `<p class="placeholder-text">No hay insights cargados. Sube archivos de analítica para activar el motor automático.</p>`;
            return;
        }
        
        appState.custom_insights.forEach(insight => {
            const card = document.createElement("div");
            card.className = `insight-item-card ${insight.network}-insight`;
            
            card.innerHTML = `
                <div class="insight-item-title">
                    <span>${insight.title}</span>
                    <span class="badge badge-${insight.network}">${insight.network.toUpperCase()}</span>
                </div>
                <p class="insight-item-text">${insight.insight}</p>
                <div class="insight-item-act">
                    <strong>Accionable Directo:</strong> ${insight.actionable}
                </div>
            `;
            container.appendChild(card);
        });
        
        // Sincronizar las recomendaciones personalizables estratégicas
        syncStrategicRecommendations();
    }

    // Estrategias manuales editables (Tarea 4)
    let strategicRecommendations = [
        { title: "Priorización de Contenido Educativo Corto", description: "Los datos de Instagram demuestran que los Reels de formato Educativo superaron las interacciones promedio de imagen estática en un 43%. Se recomienda enfocar el 60% de la grilla de diseño en piezas multimedia rápidas explicando hacks del sector." },
        { title: "Optimización de Tasa de Retención en Video", description: "Se detectó que el 85% de los usuarios de TikTok abandona la visualización antes de los 4 segundos. Debemos estructurar ganchos interactivos visuales con subtítulos gigantes de colores en el hook inicial para revertir este patrón." },
        { title: "Llamados a la Acción explícitos en Facebook", description: "El alcance promedio por post es alto, pero la tasa de clics y la de comentarios es inferior al 1.2%. Recomendamos incluir CTAs muy directas de preguntas o dinámicas de guardar recursos útiles." }
    ];

    function syncStrategicRecommendations() {
        const recContainer = document.getElementById("custom-rec-container");
        recContainer.innerHTML = "";
        
        strategicRecommendations.forEach((rec, idx) => {
            const card = document.createElement("div");
            card.className = "custom-rec-item";
            card.innerHTML = `
                <div class="custom-rec-header">
                    <input type="text" class="rec-title-input" value="${rec.title}" data-index="${idx}">
                    <button class="rec-btn-delete" data-index="${idx}">Eliminar</button>
                </div>
                <textarea class="rec-desc-textarea" data-index="${idx}">${rec.description}</textarea>
            `;
            
            // Listeners para sincronizar inputs en caliente
            card.querySelector(".rec-title-input").addEventListener("input", (e) => {
                const i = parseInt(e.target.getAttribute("data-index"));
                strategicRecommendations[i].title = e.target.value;
            });
            
            card.querySelector(".rec-desc-textarea").addEventListener("input", (e) => {
                const i = parseInt(e.target.getAttribute("data-index"));
                strategicRecommendations[i].description = e.target.value;
            });
            
            card.querySelector(".rec-btn-delete").addEventListener("click", (e) => {
                const i = parseInt(e.target.getAttribute("data-index"));
                strategicRecommendations.splice(i, 1);
                syncStrategicRecommendations();
            });
            
            recContainer.appendChild(card);
        });
    }

    document.getElementById("btn-add-rec").addEventListener("click", () => {
        strategicRecommendations.push({
            title: "Nueva Recomendación Estratégica",
            description: "Escribe aquí la conclusión analítica y la acción que tu equipo de community managers implementará."
        });
        syncStrategicRecommendations();
    });

    // ---------------------------------------------------------
    // RENDERIZADOR DE GRÁFICOS (APEXCHARTS)
    // ---------------------------------------------------------
    function renderConsolidatedCharts() {
        const fbData = appState.facebook ? appState.facebook.summary : null;
        const igData = appState.instagram ? appState.instagram.summary : null;
        const liData = appState.linkedin ? appState.linkedin.summary : null;
        const ttData = appState.tiktok ? appState.tiktok.summary : null;
        
        // Data arrays
        const networksList = [];
        const interactionsSeries = [];
        const impressionsSeries = [];
        const reachSeries = [];
        
        if (fbData) {
            networksList.push("Facebook");
            interactionsSeries.push(fbData.interactions);
            impressionsSeries.push(fbData.impressions);
            reachSeries.push(Math.round(fbData.avg_reach));
        }
        if (igData) {
            networksList.push("Instagram");
            interactionsSeries.push(igData.interactions);
            impressionsSeries.push(igData.impressions);
            reachSeries.push(Math.round(igData.avg_reach));
        }
        if (liData) {
            networksList.push("LinkedIn");
            interactionsSeries.push(liData.interactions);
            impressionsSeries.push(liData.impressions);
            reachSeries.push(Math.round(liData.avg_reach));
        }
        if (ttData) {
            networksList.push("TikTok");
            interactionsSeries.push(ttData.interactions);
            impressionsSeries.push(ttData.impressions);
            reachSeries.push(Math.round(ttData.avg_reach));
        }
        
        if (networksList.length === 0) return;
        
        // 1. Gráfico Circular (Donut) de Interacciones
        const donutOptions = {
            chart: {
                type: 'donut',
                height: 320,
                foreColor: '#a1a1aa'
            },
            series: interactionsSeries,
            labels: networksList,
            colors: ['#ffffff', '#a1a1aa', '#71717a', '#27272a'],
            plotOptions: {
                pie: {
                    donut: {
                        size: '70%',
                        background: 'transparent',
                        labels: {
                            show: true,
                            total: {
                                show: true,
                                label: 'Interacciones',
                                color: '#ffffff',
                                formatter: function (w) {
                                    return formatNumber(w.globals.seriesTotals.reduce((a, b) => a + b, 0));
                                }
                            }
                        }
                    }
                }
            },
            stroke: {
                show: true,
                colors: ['#0f0f11'],
                width: 2
            },
            legend: {
                position: 'bottom'
            },
            dataLabels: {
                enabled: false
            }
        };

        if (chartInteractions) chartInteractions.destroy();
        chartInteractions = new ApexCharts(document.querySelector("#chart-interactions-distribution"), donutOptions);
        chartInteractions.render();
        
        // 2. Gráfico de Barras Impresiones vs Alcance
        const barOptions = {
            chart: {
                type: 'bar',
                height: 320,
                toolbar: { show: false },
                foreColor: '#a1a1aa'
            },
            series: [
                { name: 'Impresiones / Views', data: impressionsSeries },
                { name: 'Alcance Promedio', data: reachSeries }
            ],
            xaxis: {
                categories: networksList
            },
            colors: ['#ffffff', '#3f3f46'],
            plotOptions: {
                bar: {
                    horizontal: false,
                    columnWidth: '55%',
                    borderRadius: 4
                }
            },
            dataLabels: {
                enabled: false
            },
            grid: {
                borderColor: '#222222'
            },
            legend: {
                position: 'top'
            }
        };

        if (chartImpressions) chartImpressions.destroy();
        chartImpressions = new ApexCharts(document.querySelector("#chart-impressions-comparison"), barOptions);
        chartImpressions.render();
    }

    // ---------------------------------------------------------
    // COMPONENTE: MODAL DE EDICIÓN DE METAS DE KPIS
    // ---------------------------------------------------------
    const modal = document.getElementById("modal-edit-kpis");
    const btnOpenModal = document.getElementById("btn-edit-kpi-targets");
    const btnCloseModal = document.getElementById("modal-close-btn");
    const btnCancelModal = document.getElementById("btn-cancel-kpis");
    const btnSaveModal = document.getElementById("btn-save-kpis");
    const modalBody = document.getElementById("modal-body-kpis");

    btnOpenModal.addEventListener("click", () => {
        if (!appState.kpi_targets) return;
        
        modalBody.innerHTML = "";
        
        const metricLabels = {
            "impressions": "Meta Impresiones",
            "avg_reach": "Meta Alcance Promedio",
            "engagement_rate": "Meta Engagement Rate (ER %)",
            "interactions": "Meta Interacciones Totales",
            "ctr": "Meta Click-Through-Rate (CTR %)",
            "full_view_pct": "Meta Retención Video al 100%"
        };
        
        // Crear secciones editables por red
        networks.forEach(net => {
            const netUpper = net.toUpperCase();
            const targets = appState.kpi_targets[netUpper] || {};
            
            const section = document.createElement("div");
            section.className = "kpi-edit-section";
            
            let inputsHtml = "";
            
            for (let category in targets) {
                for (let metric in targets[category]) {
                    const val = targets[category][metric];
                    inputsHtml += `
                        <div class="kpi-input-group">
                            <label>${metricLabels[metric] || metric} (${category})</label>
                            <input type="number" step="any" class="kpi-field" data-net="${netUpper}" data-cat="${category}" data-metric="${metric}" value="${val}">
                        </div>
                    `;
                }
            }
            
            section.innerHTML = `
                <h4 style="color: var(--${net}-color);">${netUpper}</h4>
                <div class="kpi-edit-grid">
                    ${inputsHtml}
                </div>
            `;
            modalBody.appendChild(section);
        });
        
        modal.classList.add("active");
    });

    const closeModal = () => modal.classList.remove("active");
    btnCloseModal.addEventListener("click", closeModal);
    btnCancelModal.addEventListener("click", closeModal);

    btnSaveModal.addEventListener("click", async () => {
        const fields = modalBody.querySelectorAll(".kpi-field");
        const newTargets = JSON.parse(JSON.stringify(appState.kpi_targets));
        
        fields.forEach(field => {
            const net = field.getAttribute("data-net");
            const cat = field.getAttribute("data-cat");
            const metric = field.getAttribute("data-metric");
            const val = parseFloat(field.value);
            
            newTargets[net][cat][metric] = isNaN(val) ? 0.0 : val;
        });
        
        try {
            const response = await fetch("/api/kpis/update", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ targets: newTargets })
            });
            
            if (response.ok) {
                appState.kpi_targets = newTargets;
                calculateAndSyncKpis();
                closeModal();
                showNotification("¡Metas de KPIs guardadas exitosamente!");
            }
        } catch (e) {
            showNotification("Fallo al guardar KPIs.", "error");
        }
    });

    // ---------------------------------------------------------
    // INTEGRACIONES (CONEXIONES MOCK A BIGQUERY Y SPROUT)
    // ---------------------------------------------------------
    const btnTestBq = document.getElementById("btn-test-bq");
    const btnSyncBq = document.getElementById("btn-sync-bq");
    const bqStatus = document.getElementById("bq-status");
    const bqCred = document.getElementById("bq-credentials");
    const bqDataset = document.getElementById("bq-dataset");

    btnTestBq.addEventListener("click", async () => {
        const val = bqCred.value.strip ? bqCred.value.strip() : bqCred.value.trim();
        if (val === "") {
            showNotification("Por favor ingresa las credenciales JSON.", "warning");
            return;
        }
        
        btnTestBq.disabled = true;
        btnTestBq.textContent = "Probando...";
        
        const fd = new FormData();
        fd.append("json_key", val);
        
        try {
            const r = await fetch("/api/bigquery/test", { method: "POST", body: fd });
            const data = await r.json();
            
            if (data.success) {
                bqStatus.className = "badge badge-active";
                bqStatus.textContent = "Conectado";
                btnSyncBq.disabled = false;
                showNotification(data.message);
            } else {
                bqStatus.className = "badge badge-inactive";
                bqStatus.textContent = "Error de Conexión";
                btnSyncBq.disabled = true;
                showNotification(data.message, "error");
            }
        } catch (e) {
            showNotification("Error de conexión con el backend.", "error");
        } finally {
            btnTestBq.disabled = false;
            btnTestBq.textContent = "Probar Conexión";
        }
    });

    const btnTestSprout = document.getElementById("btn-test-sprout");
    const btnFetchSprout = document.getElementById("btn-fetch-sprout");
    const sproutStatus = document.getElementById("sprout-status");
    const sproutToken = document.getElementById("sprout-token");

    btnTestSprout.addEventListener("click", async () => {
        const val = sproutToken.value.trim();
        if (val === "") {
            showNotification("Por favor ingresa tu API token de Sprout Social.", "warning");
            return;
        }
        
        btnTestSprout.disabled = true;
        btnTestSprout.textContent = "Probando...";
        
        const fd = new FormData();
        fd.append("token", val);
        
        try {
            const r = await fetch("/api/sprout/test", { method: "POST", body: fd });
            const data = await r.json();
            
            if (data.success) {
                sproutStatus.className = "badge badge-active";
                sproutStatus.textContent = "Conectado";
                btnFetchSprout.disabled = false;
                showNotification(data.message);
            } else {
                sproutStatus.className = "badge badge-inactive";
                sproutStatus.textContent = "Token Inválido";
                btnFetchSprout.disabled = true;
                showNotification(data.message, "error");
            }
        } catch (e) {
            showNotification("Error de comunicación de red.", "error");
        } finally {
            btnTestSprout.disabled = false;
            btnTestSprout.textContent = "Probar Conexión";
        }
    });

    // ---------------------------------------------------------
    // EXPORTACIÓN A PDF Y RENDERIZADO IMPRESIÓN (TAREA 2 & 3)
    // ---------------------------------------------------------
    const btnExportPdf = document.getElementById("btn-export-pdf");
    
    btnExportPdf.addEventListener("click", async () => {
        // Guardrail: Asegurarse de que existan datos antes de imprimir
        if (!appState.facebook && !appState.instagram && !appState.linkedin && !appState.tiktok) {
            showNotification("Debe cargar datos antes de exportar el reporte para su cliente.", "warning");
            return;
        }
        
        // Inyectar dinámicamente el reporte de impresión en #print-report-container
        const printContainer = document.getElementById("print-report-container");
        printContainer.innerHTML = "";
        
        // Generar HTML del Reporte de Presentación
        let html = `
            <div class="print-report">
                <div class="print-header">
                    <div>
                        <h1>INFORME MENSUAL DE CONTENIDOS</h1>
                        <p>Cliente: FGS Brand Consulting • Periodo: Mayo 2026</p>
                    </div>
                    <div>
                        <p style="text-align: right; font-weight: 700;">ContentIA Premium</p>
                        <p style="text-align: right;">Generado: ${new Date().toLocaleDateString()}</p>
                    </div>
                </div>
                
                <!-- Sección 1: Rendimiento Estandarizado Consolidado (Tarea 2) -->
                <div class="print-section">
                    <h2>1. Tabla de Rendimiento General de Canales</h2>
                    <table class="print-table">
                        <thead>
                            <tr>
                                <th>Red Social</th>
                                <th>Impresiones / Vistas</th>
                                <th>Alcance Promedio</th>
                                <th>Interacciones Totales</th>
                                <th>Engagement Rate Promedio (ER %)</th>
                            </tr>
                        </thead>
                        <tbody>
        `;
        
        networks.forEach(net => {
            const data = appState[net];
            if (!data) return;
            const sum = data.summary;
            html += `
                <tr>
                    <td><strong>${net.toUpperCase()}</strong></td>
                    <td>${formatNumber(sum.impressions)}</td>
                    <td>${sum.avg_reach > 0 ? formatNumber(Math.round(sum.avg_reach)) : "N/A"}</td>
                    <td>${formatNumber(sum.interactions)}</td>
                    <td><strong>${sum.engagement_rate.toFixed(2)}%</strong></td>
                </tr>
            `;
        });
        
        html += `
                        </tbody>
                    </table>
                </div>
                
                <!-- Sección 2: KPIs & Semáforo de Desempeño (Tarea 3) -->
                <div class="print-section" style="page-break-before: always;">
                    <h2>2. Comparación y Cumplimiento de Metas (Semáforo KPIs)</h2>
                    <table class="print-table">
                        <thead>
                            <tr>
                                <th>Red Social</th>
                                <th>Categoría</th>
                                <th>Métrica Evaluada</th>
                                <th>Meta Mensual</th>
                                <th>Resultado Real</th>
                                <th>Cumplimiento %</th>
                                <th>Semáforo</th>
                            </tr>
                        </thead>
                        <tbody>
        `;
        
        // Obtener cálculo en caliente de KPIs para impresión
        const calculateResponse = await fetch("/api/kpis/calculate");
        const kpiReport = await calculateResponse.json();
        
        const metricLabels = {
            "impressions": "Impresiones / Views",
            "avg_reach": "Alcance Promedio",
            "engagement_rate": "Engagement Rate %",
            "interactions": "Interacciones Totales",
            "ctr": "Tasa de Clics (CTR %)",
            "full_view_pct": "Visualización Completa %"
        };
        
        networks.forEach(net => {
            const netReport = kpiReport[net];
            if (!netReport || !netReport.results) return;
            
            netReport.results.forEach(row => {
                const isPercentage = ["engagement_rate", "ctr", "full_view_pct"].includes(row.metric);
                const formattedTarget = isPercentage ? `${row.target.toFixed(2)}%` : formatNumber(row.target);
                const formattedActual = isPercentage ? `${row.actual.toFixed(2)}%` : formatNumber(Math.round(row.actual));
                
                const semaphoreClass = row.status === "cumple" ? "print-green" : row.status === "rango" ? "print-yellow" : "print-red";
                const semaphoreText = row.status === "cumple" ? "Cumple / Supera" : row.status === "rango" ? "En Rango" : "No Cumple";
                
                html += `
                    <tr>
                        <td><strong>${net.toUpperCase()}</strong></td>
                        <td>${row.category}</td>
                        <td>${metricLabels[row.metric] || row.metric}</td>
                        <td>${formattedTarget}</td>
                        <td>${formattedActual}</td>
                        <td><strong>${row.fulfillment.toFixed(1)}%</strong></td>
                        <td><span class="print-semaphore ${semaphoreClass}">${semaphoreText}</span></td>
                    </tr>
                `;
            });
        });
        
        html += `
                        </tbody>
                    </table>
                </div>
                
                <!-- Sección 3: Top Contenidos Destacados (Tarea 2) -->
                <div class="print-section" style="page-break-before: always;">
                    <h2>3. Análisis de Contenidos Más y Menos Relevantes</h2>
        `;
        
        networks.forEach(net => {
            const data = appState[net];
            if (!data || (!data.top.length && !data.bottom.length)) return;
            
            html += `
                <div style="margin-bottom: 25px; page-break-inside: avoid;">
                    <h3 style="font-family: 'Outfit', sans-serif; font-size: 13pt; margin-bottom: 10px; color: var(--primary);">${net.toUpperCase()}</h3>
                    <div class="print-rank-grid">
                        <div class="print-rank-column">
                            <h3 class="top-title">🥇 CONTENIDOS CON MAYOR RENDIMIENTO</h3>
            `;
            
            data.top.forEach((post, i) => {
                html += `
                    <div class="print-post-card">
                        <p class="print-post-copy">[Rank #${i+1}] ${post.copy.substring(0, 100)}...</p>
                        <div class="print-post-metrics">
                            <span>Alcance: ${formatNumber(post.reach)}</span>
                            <span>Interacciones: ${formatNumber(post.interactions)}</span>
                            <span>ER: ${post.engagement_rate.toFixed(2)}%</span>
                        </div>
                    </div>
                `;
            });
            
            html += `
                        </div>
                        <div class="print-rank-column">
                            <h3 class="bottom-title">⚠️ CONTENIDOS CON MENOR RENDIMIENTO</h3>
            `;
            
            data.bottom.forEach((post, i) => {
                html += `
                    <div class="print-post-card">
                        <p class="print-post-copy">[Alerta #${i+1}] ${post.copy.substring(0, 100)}...</p>
                        <div class="print-post-metrics">
                            <span>Alcance: ${formatNumber(post.reach)}</span>
                            <span>Interacciones: ${formatNumber(post.interactions)}</span>
                            <span>ER: ${post.engagement_rate.toFixed(2)}%</span>
                        </div>
                    </div>
                `;
            });
            
            html += `
                        </div>
                    </div>
                </div>
            `;
        });
        
        html += `
                </div>
                
                <!-- Sección 4: Recomendaciones e Insights Estratégicos (Tarea 4) -->
                <div class="print-section" style="page-break-before: always;">
                    <h2>4. Conclusiones y Accionables Estratégicos</h2>
                    <div class="print-rec-list">
        `;
        
        strategicRecommendations.forEach(rec => {
            html += `
                <div class="print-rec-item">
                    <h4>${rec.title}</h4>
                    <p>${rec.description}</p>
                </div>
            `;
        });
        
        html += `
                    </div>
                </div>
            </div>
        `;
        
        printContainer.innerHTML = html;
        
        // Ejecutar trigger de impresión nativo del navegador
        window.print();
    });

    // ---------------------------------------------------------
    // AYUDANTES: FORMATO DE NÚMEROS Y NOTIFICACIONES
    // ---------------------------------------------------------
    function formatNumber(num) {
        if (num === null || num === undefined) return "0";
        return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    }

    function showNotification(message, type = "success") {
        const toast = document.createElement("div");
        toast.className = `toast-notification ${type}`;
        toast.style.position = "fixed";
        toast.style.bottom = "24px";
        toast.style.right = "24px";
        toast.style.padding = "14px 20px";
        toast.style.borderRadius = "8px";
        toast.style.fontSize = "13px";
        toast.style.fontWeight = "600";
        toast.style.zIndex = "2000";
        toast.style.boxShadow = "0 4px 15px rgba(0,0,0,0.3)";
        toast.style.transition = "all 0.3s ease";
        toast.style.transform = "translateY(50px)";
        toast.style.opacity = "0";
        
        if (type === "success") {
            toast.style.background = "#059669";
            toast.style.color = "white";
        } else if (type === "warning") {
            toast.style.background = "#d97706";
            toast.style.color = "white";
        } else {
            toast.style.background = "#dc2626";
            toast.style.color = "white";
        }
        
        toast.textContent = message;
        document.body.appendChild(toast);
        
        // Trigger reflow
        toast.offsetHeight;
        
        toast.style.transform = "translateY(0)";
        toast.style.opacity = "1";
        
        setTimeout(() => {
            toast.style.transform = "translateY(30px)";
            toast.style.opacity = "0";
            setTimeout(() => toast.remove(), 300);
        }, 4000);
    }
});
