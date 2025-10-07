let modrinthData = {};
let curseforgeData = {};
let charts = [];
let availableVersions = [];

// Fetch and populate available Minecraft versions
async function loadAvailableVersions() {
    try {
        const versionsResponse = await fetch('https://api.modrinth.com/v2/tag/game_version');
        const versionsData = await versionsResponse.json();

        // Filter and sort release versions
        availableVersions = versionsData
            .filter(v => v.version_type === 'release' && isNumericVersion(v.version))
            .map(v => v.version)
            .sort((a, b) => compareVersions(b, a)); // Sort descending (newest first)

        // Populate dropdowns
        const minVersionSelect = document.getElementById('minVersion');
        const maxVersionSelect = document.getElementById('maxVersion');

        // Clear loading state
        minVersionSelect.innerHTML = '';
        maxVersionSelect.innerHTML = '';

        // Populate options
        availableVersions.forEach(version => {
            const minOption = document.createElement('option');
            minOption.value = version;
            minOption.textContent = version;
            minVersionSelect.appendChild(minOption);

            const maxOption = document.createElement('option');
            maxOption.value = version;
            maxOption.textContent = version;
            maxVersionSelect.appendChild(maxOption);
        });

    } catch (error) {
        console.error('Error loading versions:', error);
        alert('Error loading available versions. Please refresh the page.');
    }
}

// Utility function to compare versions
function compareVersions(v1, v2) {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);

    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
        const part1 = parts1[i] || 0;
        const part2 = parts2[i] || 0;

        if (part1 > part2) return 1;
        if (part1 < part2) return -1;
    }
    return 0;
}

// Utility function to check if version is within range
function isValidVersion(versionString, minVersion, maxVersion) {
    if (compareVersions(versionString, minVersion) < 0) return false;
    if (maxVersion && compareVersions(versionString, maxVersion) > 0) return false;
    return true;
}

// Utility: accept only plain numeric versions like '1.20.2' or '1.21'
function isNumericVersion(v) {
    return typeof v === 'string' && /^\d+(?:\.\d+)*$/.test(v);
}

// Fetch Modrinth data
async function getModrinthData(progressCallback, minVersion, maxVersion) {
    console.log('Fetching Modrinth data...');

    try {
        // Get Minecraft versions
        const versionsResponse = await fetch('https://api.modrinth.com/v2/tag/game_version');
        const versionsData = await versionsResponse.json();

        // Filter versions based on range
        const validVersions = versionsData
            .filter(v => v.version_type === 'release' && isNumericVersion(v.version) && isValidVersion(v.version, minVersion, maxVersion))
            .map(v => v.version);

        const results = {};
        const totalVersions = validVersions.length;
        let processedVersions = 0;

        // Fetch data for each version
        for (const mcVersion of validVersions) {
            console.log(`Processing Modrinth version ${mcVersion}...`);
            results[mcVersion] = {
                fabric: { mods: 0, modpacks: 0 },
                forge: { mods: 0, modpacks: 0 },
                neoforge: { mods: 0, modpacks: 0 }
            };

            for (const projectType of ['mod', 'modpack']) {
                for (const loader of ['fabric', 'forge', 'neoforge']) {
                    const facets = JSON.stringify([
                        [`versions:${mcVersion}`],
                        [`categories:${loader}`],
                        [`project_type:${projectType}`]
                    ]);

                    const searchUrl = `https://api.modrinth.com/v2/search?facets=${encodeURIComponent(facets)}&limit=0`;

                    try {
                        const response = await fetch(searchUrl);
                        const data = await response.json();
                        const count = data.total_hits || 0;

                        if (projectType === 'mod') {
                            results[mcVersion][loader].mods = count;
                        } else {
                            results[mcVersion][loader].modpacks = count;
                        }
                    } catch (error) {
                        console.error(`Error fetching ${projectType} for ${loader}:`, error);
                    }
                }
            }

            processedVersions++;
            if (progressCallback) {
                progressCallback(Math.round((processedVersions / totalVersions) * 50)); // 0-50% for Modrinth
            }
        }

        return results;
    } catch (error) {
        console.error('Error fetching Modrinth data:', error);
        throw error;
    }
}

// Fetch CurseForge data
async function getCurseforgeData(progressCallback, minVersion, maxVersion) {
    console.log('Fetching CurseForge data...');

    const headers = {
        'x-api-key': '$2a$10$wuAJuNZuted3NORVmpgUC.m8sI.pv1tOPKZyBgLFGjxFp/br0lZCC',
        'Accept': 'application/json'
    };

    try {
        // Get Minecraft versions
        const versionsResponse = await fetch('https://api.curseforge.com/v1/minecraft/version', { headers });
        const versionsData = await versionsResponse.json();

        // Filter versions based on range
        const validVersions = versionsData.data
            .map(v => v.versionString)
            .filter(vs => isNumericVersion(vs) && isValidVersion(vs, minVersion, maxVersion));

        const results = {};
        const totalVersions = validVersions.length;
        let processedVersions = 0;

        // Class IDs: 6 = Mods, 4471 = Modpacks
        for (const mcVersion of validVersions) {
            console.log(`Processing CurseForge version ${mcVersion}...`);
            results[mcVersion] = {
                fabric: { mods: 0, modpacks: 0 },
                forge: { mods: 0, modpacks: 0 },
                neoforge: { mods: 0, modpacks: 0 }
            };

            for (const [classId, projectType] of [[6, 'mods'], [4471, 'modpacks']]) {
                for (const loader of ['Fabric', 'Forge', 'NeoForge']) {
                    const params = new URLSearchParams({
                        gameId: '432',
                        classId: classId.toString(),
                        gameVersion: mcVersion,
                        modLoaderType: loader,
                        pageSize: '1'
                    });

                    const searchUrl = `https://api.curseforge.com/v1/mods/search?${params}`;

                    try {
                        const response = await fetch(searchUrl, { headers });
                        const data = await response.json();
                        const count = data.pagination?.totalCount || 0;

                        results[mcVersion][loader.toLowerCase()][projectType] = count;
                    } catch (error) {
                        console.error(`Error fetching ${projectType} for ${loader}:`, error);
                    }
                }
            }

            processedVersions++;
            if (progressCallback) {
                progressCallback(50 + Math.round((processedVersions / totalVersions) * 50)); // 50-100% for CurseForge
            }
        }

        return results;
    } catch (error) {
        console.error('Error fetching CurseForge data:', error);
        throw error;
    }
}

// Helper function to calculate grand total across all loaders
function calculateGrandTotal(modrinthData, curseforgeData) {
    let grandTotal = 0;
    const loaders = ['fabric', 'forge', 'neoforge'];

    loaders.forEach(loader => {
        Object.keys(modrinthData).forEach(version => {
            const data = modrinthData[version][loader] || { mods: 0, modpacks: 0 };
            grandTotal += data.mods + data.modpacks;
        });
        Object.keys(curseforgeData).forEach(version => {
            const data = curseforgeData[version][loader] || { mods: 0, modpacks: 0 };
            grandTotal += data.mods + data.modpacks;
        });
    });

    return grandTotal;
}

// Helper function to get combined loader data for a version
function getLoaderData(modrinthVersionData, curseforgeVersionData, loader) {
    const mrData = modrinthVersionData[loader] || { mods: 0, modpacks: 0 };
    const cfData = curseforgeVersionData[loader] || { mods: 0, modpacks: 0 };
    return { mrData, cfData };
}

// Create version distribution chart for a specific loader
function createLoaderVersionChart(canvasId, loader, modrinthData, curseforgeData, percentageElementId) {
    const ctx = document.getElementById(canvasId);
    if (!ctx) return;

    const context = ctx.getContext('2d');

    // Get all versions and calculate total projects per version for this loader
    const versionTotals = {};

    // Combine data from both platforms
    Object.keys(modrinthData).forEach(version => {
        const mrData = modrinthData[version][loader] || { mods: 0, modpacks: 0 };
        versionTotals[version] = (versionTotals[version] || 0) + mrData.mods + mrData.modpacks;
    });

    Object.keys(curseforgeData).forEach(version => {
        const cfData = curseforgeData[version][loader] || { mods: 0, modpacks: 0 };
        versionTotals[version] = (versionTotals[version] || 0) + cfData.mods + cfData.modpacks;
    });

    // Sort versions by total count (descending) so slices get progressively smaller
    const sortedEntries = Object.entries(versionTotals).sort((a, b) => b[1] - a[1]);
    const sortedVersions = sortedEntries.map(e => e[0]);
    const values = sortedEntries.map(e => e[1]);
    const total = values.reduce((a, b) => a + b, 0);

    // Update paragraph with total projects and percentage
    const percentageElement = document.getElementById(percentageElementId);
    if (percentageElement && total > 0) {
        const grandTotal = calculateGrandTotal(modrinthData, curseforgeData);
        const percentage = Math.round((total / grandTotal) * 100);
        percentageElement.textContent = `${total.toLocaleString()} projects (${percentage}%)`;
    }

    if (total > 0) {
        // Generate colors for each version
        const colors = sortedVersions.map((_, i) => {
            const hue = i * 360 / sortedVersions.length;
            return `hsl(${hue}, 70%, 60%)`;
        });

        const chart = new Chart(context, {
            type: 'pie',
            data: {
                labels: sortedVersions,
                datasets: [{
                    data: values,
                    backgroundColor: colors
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: true,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: {
                            font: { size: 12 },
                            padding: 10
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function (ctx) {
                                const percentage = ((ctx.parsed / total) * 100).toFixed(1);
                                return ctx.label + ': ' + ctx.parsed.toLocaleString() + ' projects (' + percentage + '%)';
                            }
                        }
                    }
                }
            }
        });
        charts.push(chart);
    } else {
        context.font = '16px Arial';
        context.textAlign = 'center';
        context.fillStyle = '#6b7280';
        context.fillText('No data available', context.canvas.width / 2, context.canvas.height / 2);
    }
}

// Create overall distribution charts
function createOverallCharts() {
    // Destroy existing charts
    charts.forEach(chart => chart.destroy());
    charts = [];

    if (Object.keys(modrinthData).length > 0 || Object.keys(curseforgeData).length > 0) {
        createLoaderVersionChart('fabricChart', 'fabric', modrinthData, curseforgeData, 'fabricPercentage');
        createLoaderVersionChart('forgeChart', 'forge', modrinthData, curseforgeData, 'forgePercentage');
        createLoaderVersionChart('neoforgeChart', 'neoforge', modrinthData, curseforgeData, 'neoforgePercentage');
    }
}

// Display results
function displayResults() {
    const container = document.getElementById('versionsContainer');
    container.innerHTML = '';

    // Show overall charts
    const overallChartsContainer = document.getElementById('overallChartsContainer');
    overallChartsContainer.style.display = 'block';
    createOverallCharts();

    // Get all unique versions and sort them
    const allVersions = [...new Set([...Object.keys(modrinthData), ...Object.keys(curseforgeData)])];
    allVersions.sort((a, b) => compareVersions(b, a));

    allVersions.forEach((mcVersion) => {
        const section = document.createElement('article');
        section.className = 'version-section';

        const modrinthVersionData = modrinthData[mcVersion] || {};
        const curseforgeVersionData = curseforgeData[mcVersion] || {};

        // Calculate total projects for this version (across all loaders)
        let versionTotalProjects = 0;
        let versionTotalMods = 0;
        let versionTotalModpacks = 0;
        ['fabric', 'forge', 'neoforge'].forEach(loader => {
            const { mrData, cfData } = getLoaderData(modrinthVersionData, curseforgeVersionData, loader);
            const loaderMods = mrData.mods + cfData.mods;
            const loaderModpacks = mrData.modpacks + cfData.modpacks;
            versionTotalMods += loaderMods;
            versionTotalModpacks += loaderModpacks;
            versionTotalProjects += loaderMods + loaderModpacks;
        });
        const versionTotalRatio = versionTotalModpacks > 0 ? Math.round(versionTotalMods / versionTotalModpacks) : versionTotalMods > 0 ? '∞' : '-';

        // Build stats table HTML
        let statsTableHTML = '<figure><table><thead><tr><th scope="col">Loader</th>';
        statsTableHTML += '<th scope="col">Modrinth Mods</th><th scope="col">Modrinth Modpacks</th>';
        statsTableHTML += '<th scope="col">CurseForge Mods</th><th scope="col">CurseForge Modpacks</th>';
        statsTableHTML += '<th scope="col">Total Ratio</th><th scope="col">Total Projects</th>';
        statsTableHTML += '</tr></thead><tbody>';

        ['fabric', 'forge', 'neoforge'].forEach(loader => {
            const { mrData, cfData } = getLoaderData(modrinthVersionData, curseforgeVersionData, loader);

            if (mrData.mods > 0 || mrData.modpacks > 0 || cfData.mods > 0 || cfData.modpacks > 0) {
                const loaderName = loader.charAt(0).toUpperCase() + loader.slice(1);

                // Calculate total ratio (combined mods / combined modpacks)
                const totalMods = mrData.mods + cfData.mods;
                const totalModpacks = mrData.modpacks + cfData.modpacks;
                const totalProjects = totalMods + totalModpacks;
                const totalRatio = totalModpacks > 0 ? Math.round(totalMods / totalModpacks) : totalMods > 0 ? '∞' : '-';

                statsTableHTML += `<tr><td class="loader-${loader}">${loaderName}</td>`;
                statsTableHTML += `<td>${mrData.mods.toLocaleString()}</td><td>${mrData.modpacks.toLocaleString()}</td>`;
                statsTableHTML += `<td>${cfData.mods.toLocaleString()}</td><td>${cfData.modpacks.toLocaleString()}</td>`;
                statsTableHTML += `<td>${totalRatio}:1</td>`;
                statsTableHTML += `<td>${totalProjects.toLocaleString()}</td>`;
                statsTableHTML += '</tr>';
            }
        });

        statsTableHTML += '</tbody></table></figure>';

        section.innerHTML = `
            <header>
                <h3 style="display: inline;">Minecraft ${mcVersion}</h3>
                &nbsp;
                <span>${versionTotalProjects.toLocaleString()} projects, ${versionTotalRatio}:1 ratio</span>
            </header>
            ${statsTableHTML}
        `;

        container.appendChild(section);
    });

    if (allVersions.length === 0) {
        container.innerHTML = '<div class="no-data">No data available. Click "Fetch Data" to load statistics.</div>';
    }
}

// Fetch all data
async function fetchAllData() {
    const fetchBtn = document.getElementById('fetchBtn');
    const progressBar = document.getElementById('progressBar');
    const minVersionInput = document.getElementById('minVersion');
    const maxVersionInput = document.getElementById('maxVersion');
    const originalText = fetchBtn.value;

    const minVersion = minVersionInput.value;
    const maxVersion = maxVersionInput.value;

    // Validate that a min version is selected
    if (!minVersion) {
        alert('Please select a minimum version.');
        return;
    }

    // Validate that max version is strictly greater than min version
    if (maxVersion && compareVersions(maxVersion, minVersion) <= 0) {
        alert('Maximum version must be higher than minimum version.');
        return;
    }

    fetchBtn.setAttribute('aria-busy', 'true');
    fetchBtn.disabled = true;
    progressBar.value = 0;

    const updateProgress = (percent) => {
        fetchBtn.value = `Fetching... ${percent}%`;
        progressBar.value = percent;
    };

    try {
        modrinthData = await getModrinthData(updateProgress, minVersion, maxVersion);
        curseforgeData = await getCurseforgeData(updateProgress, minVersion, maxVersion);

        displayResults();
    } catch (error) {
        console.error('Error fetching data:', error);
        alert('Error fetching data. Please check the console for details.');
    } finally {
        fetchBtn.setAttribute('aria-busy', 'false');
        fetchBtn.disabled = false;
        fetchBtn.value = originalText;
    }
}

// Event listeners
document.getElementById('versionForm').addEventListener('submit', (e) => {
    e.preventDefault();
    fetchAllData();
});

// Load available versions on page load
loadAvailableVersions();
