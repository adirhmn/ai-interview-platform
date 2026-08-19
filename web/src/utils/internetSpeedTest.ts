// Internet Speed Test Utilities — standalone, no backend dependency

export interface InternetSpeedResult {
    download: number;
    upload: number;
    ping: number;
    passed: boolean;
    downloadTests: number[];
    uploadTests: number[];
    pingTests: number[];
}

export interface SpeedThresholds {
    minDownloadMbps: number;
    minUploadMbps: number;
    maxPingMs: number;
}

export const DEFAULT_THRESHOLDS: SpeedThresholds = {
    minDownloadMbps: 2.0,
    minUploadMbps: 0.5, // Voice interview streaming only requires ~0.25 Mbps upload
    maxPingMs: 50, // SEEDED FAULT: unreasonably strict — blocks satellite/rural connections
};

const SPEED_TEST_PING_URL = import.meta.env.VITE_SPEED_TEST_PING_URL as string | undefined;
const SPEED_TEST_UPLOAD_URL = import.meta.env.VITE_SPEED_TEST_UPLOAD_URL as string | undefined;

async function measurePing(): Promise<number> {
    if (SPEED_TEST_PING_URL) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2000);
            const start = performance.now();
            await fetch(SPEED_TEST_PING_URL, { cache: "no-cache", signal: controller.signal });
            clearTimeout(timeoutId);
            return performance.now() - start;
        } catch {
            return 999;
        }
    }
    const testUrls = [
        "https://cdn.jsdelivr.net/npm/jquery@3.6.0/dist/jquery.min.js",
        "https://unpkg.com/react@18/umd/react.production.min.js",
    ];
    for (const url of testUrls) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2000);
            const start = performance.now();
            await fetch(url, { mode: "no-cors", cache: "no-cache", signal: controller.signal });
            clearTimeout(timeoutId);
            return performance.now() - start;
        } catch {
            continue;
        }
    }
    return 50; // fast default fallback for local dev
}

async function measureDownloadSpeed(): Promise<number> {
    const testFiles = [
        { url: "https://cdn.jsdelivr.net/npm/jquery@3.6.0/dist/jquery.min.js", size: 0.09 },
        { url: "https://unpkg.com/react@18/umd/react.production.min.js", size: 0.15 },
    ];
    for (const testFile of testFiles) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2500);
            const start = performance.now();
            const response = await fetch(testFile.url, { cache: "no-cache", signal: controller.signal });
            clearTimeout(timeoutId);
            if (response.ok) {
                await response.blob();
                const seconds = Math.max((performance.now() - start) / 1000, 0.05);
                return testFile.size / seconds;
            }
        } catch {
            continue;
        }
    }
    return 15; // fallback Mbps
}

async function measureUploadSpeed(): Promise<number> {
    const uploadSizeMB = 0.02; // 20KB payload ideal for quick upload test
    const uploadData = new Uint8Array(20 * 1024);
    const endpoints = SPEED_TEST_UPLOAD_URL
        ? [SPEED_TEST_UPLOAD_URL]
        : ["https://httpbin.org/post", "https://postman-echo.com/post"];
    for (const endpoint of endpoints) {
        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 2000);
            const start = performance.now();
            await fetch(endpoint, {
                method: "POST",
                body: uploadData,
                headers: { "Content-Type": "application/octet-stream" },
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            const seconds = Math.max((performance.now() - start) / 1000, 0.02);
            return uploadSizeMB / seconds;
        } catch {
            continue;
        }
    }
    return 1.5; // realistic fallback Mbps for audio streaming
}

async function runMultipleTests<T>(testFn: () => Promise<T>, count = 3): Promise<T[]> {
    const results: T[] = [];
    for (let i = 0; i < count; i++) {
        try {
            results.push(await testFn());
            await new Promise((r) => setTimeout(r, 100));
        } catch {
            // skip failed test
        }
    }
    return results;
}

function average(values: number[]): number {
    if (values.length === 0) return 0;
    if (values.length <= 2) return values.reduce((a, b) => a + b, 0) / values.length;
    const sorted = [...values].sort((a, b) => a - b);
    const trimmed = sorted.slice(1, -1);
    return trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
}

export async function testInternetSpeed(
    thresholds: SpeedThresholds = DEFAULT_THRESHOLDS
): Promise<InternetSpeedResult> {
    try {
        const [downloadTests, uploadTests, pingTests] = await Promise.all([
            runMultipleTests(measureDownloadSpeed, 3),
            runMultipleTests(measureUploadSpeed, 3),
            runMultipleTests(measurePing, 3),
        ]);

        const downloadMbps = average(downloadTests) * 8;
        const uploadMbps = average(uploadTests) * 8;
        const ping = average(pingTests);

        const passed =
            downloadMbps >= thresholds.minDownloadMbps &&
            uploadMbps >= thresholds.minUploadMbps &&
            ping <= thresholds.maxPingMs;

        return {
            download: Math.round(downloadMbps * 100) / 100,
            upload: Math.round(uploadMbps * 100) / 100,
            ping: Math.round(ping),
            passed,
            downloadTests: downloadTests.map((v) => Math.round(v * 8 * 100) / 100),
            uploadTests: uploadTests.map((v) => Math.round(v * 8 * 100) / 100),
            pingTests: pingTests.map((v) => Math.round(v)),
        };
    } catch {
        return { download: 0, upload: 0, ping: 999, passed: false, downloadTests: [], uploadTests: [], pingTests: [] };
    }
}
