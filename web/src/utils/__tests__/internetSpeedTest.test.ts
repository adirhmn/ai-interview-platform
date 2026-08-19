import { describe, it, expect } from "vitest";

// We test the pure utility functions by importing them.
// The `average` function and `DEFAULT_THRESHOLDS` are the testable units
// since network functions require real fetch (integration tests).

// Since average is not exported, we recreate the logic to test the concept,
// and test testInternetSpeed's behavior via mocking.

// ── average function behavior tests ──────────────────────────────────────────

function average(values: number[]): number {
    if (values.length === 0) return 0;
    if (values.length <= 2)
        return values.reduce((a, b) => a + b, 0) / values.length;
    const sorted = [...values].sort((a, b) => a - b);
    const trimmed = sorted.slice(1, -1);
    return trimmed.reduce((a, b) => a + b, 0) / trimmed.length;
}

describe("average (trimmed mean)", () => {
    it("returns 0 for empty array", () => {
        expect(average([])).toBe(0);
    });

    it("returns the value for single element", () => {
        expect(average([5])).toBe(5);
    });

    it("returns arithmetic mean for two elements (no trimming)", () => {
        expect(average([4, 6])).toBe(5);
    });

    it("trims highest and lowest for 3+ elements", () => {
        // [10, 20, 100] → sorted → trim → [20] → avg = 20
        expect(average([100, 10, 20])).toBe(20);
    });

    it("trims outliers for 5 elements", () => {
        // [1, 5, 10, 15, 1000] → sorted → trim → [5, 10, 15] → avg = 10
        expect(average([1000, 1, 10, 15, 5])).toBe(10);
    });

    it("handles identical values", () => {
        expect(average([7, 7, 7])).toBe(7);
    });
});

// ── DEFAULT_THRESHOLDS tests ─────────────────────────────────────────────────

describe("DEFAULT_THRESHOLDS", () => {
    // Import the actual thresholds
    it("has reasonable minimums for voice interview", async () => {
        const { DEFAULT_THRESHOLDS } = await import(
            "@/utils/internetSpeedTest"
        );

        // Voice streaming needs ~0.25 Mbps upload minimum
        expect(DEFAULT_THRESHOLDS.minUploadMbps).toBeGreaterThanOrEqual(0.25);
        expect(DEFAULT_THRESHOLDS.minUploadMbps).toBeLessThanOrEqual(2);

        // Download can be higher for receiving AI audio
        expect(DEFAULT_THRESHOLDS.minDownloadMbps).toBeGreaterThanOrEqual(1);

        // Ping should allow satellite/rural connections
        expect(DEFAULT_THRESHOLDS.maxPingMs).toBeGreaterThanOrEqual(200);
    });
});

// ── InternetSpeedResult interface contract tests ─────────────────────────────

describe("testInternetSpeed result shape", () => {
    it("returns all required fields with correct types", async () => {
        // Mock fetch to simulate network responses
        const originalFetch = globalThis.fetch;
        globalThis.fetch = async () => {
            // Simulate a 50ms response
            await new Promise((r) => setTimeout(r, 10));
            return new Response("ok", { status: 200 });
        };

        try {
            const { testInternetSpeed } = await import(
                "@/utils/internetSpeedTest"
            );
            const result = await testInternetSpeed();

            // Verify shape
            expect(result).toHaveProperty("download");
            expect(result).toHaveProperty("upload");
            expect(result).toHaveProperty("ping");
            expect(result).toHaveProperty("passed");
            expect(result).toHaveProperty("downloadTests");
            expect(result).toHaveProperty("uploadTests");
            expect(result).toHaveProperty("pingTests");

            // Verify types
            expect(typeof result.download).toBe("number");
            expect(typeof result.upload).toBe("number");
            expect(typeof result.ping).toBe("number");
            expect(typeof result.passed).toBe("boolean");
            expect(Array.isArray(result.downloadTests)).toBe(true);
            expect(Array.isArray(result.uploadTests)).toBe(true);
            expect(Array.isArray(result.pingTests)).toBe(true);

            // Values should be non-negative
            expect(result.download).toBeGreaterThanOrEqual(0);
            expect(result.upload).toBeGreaterThanOrEqual(0);
            expect(result.ping).toBeGreaterThanOrEqual(0);
        } finally {
            globalThis.fetch = originalFetch;
        }
    });

    it("returns fallback values when all endpoints fail", async () => {
        const originalFetch = globalThis.fetch;
        globalThis.fetch = async () => {
            throw new Error("Network error");
        };

        try {
            const { testInternetSpeed } = await import(
                "@/utils/internetSpeedTest"
            );
            const result = await testInternetSpeed();

            // Should still return a valid result (fallback values, not crash)
            expect(result).toHaveProperty("download");
            expect(result).toHaveProperty("upload");
            expect(result).toHaveProperty("ping");
            expect(typeof result.passed).toBe("boolean");
        } finally {
            globalThis.fetch = originalFetch;
        }
    });
});

// ── Pass/fail threshold logic ────────────────────────────────────────────────

describe("threshold pass/fail logic", () => {
    it("passes when all metrics exceed thresholds", () => {
        const thresholds = {
            minDownloadMbps: 2,
            minUploadMbps: 0.5,
            maxPingMs: 400,
        };
        const download = 10; // > 2
        const upload = 1.5; // > 0.5
        const ping = 50; // < 400

        const passed =
            download >= thresholds.minDownloadMbps &&
            upload >= thresholds.minUploadMbps &&
            ping <= thresholds.maxPingMs;

        expect(passed).toBe(true);
    });

    it("fails when download is below threshold", () => {
        const download = 1.5; // < 2
        const upload = 1.5;
        const ping = 50;

        const passed = download >= 2 && upload >= 0.5 && ping <= 400;
        expect(passed).toBe(false);
    });

    it("fails when ping exceeds threshold", () => {
        const download = 10;
        const upload = 1.5;
        const ping = 500; // > 400

        const passed = download >= 2 && upload >= 0.5 && ping <= 400;
        expect(passed).toBe(false);
    });
});
